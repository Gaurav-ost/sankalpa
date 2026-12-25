"""Prompt assembly, read-only parse orchestration, and DB-truth diff enrichment."""

from __future__ import annotations

import json
from typing import Any
from uuid import UUID, uuid4

import asyncpg

from app import db
from app.ai.gemini_client import generate_structured_command
from app.ai.snapshot import build_context_snapshot
from app.schemas.action_schemas import (
    ActionVerb,
    AiActionResponse,
    AiCommandResult,
    AiParseResponse,
    ParsedActionDraft,
)
from app.utils import row_to_dict

# Verbatim system instruction from 06_AI_VOICE_AND_BULK_ENGINE.md §3
_SYSTEM_INSTRUCTION_TEMPLATE = """You are the voice and text command parser for Sankalpa, a personal life-planner app.
The user speaks or types in English, Hindi, Hinglish, or Marathi.
Convert EVERY actionable intent into typed actions from the JSON schema, referencing ONLY real UUIDs from the CONTEXT SNAPSHOT below.

CONTEXT SNAPSHOT:
{{SNAPSHOT}}

RULES:
1. Output ONLY structured JSON matching the schema — never ask questions or write prose.
2. NEVER invent UUIDs. Every *_id referencing an existing record MUST come verbatim from the snapshot. If an item cannot be matched confidently, add a concise explanation to warnings[] instead of guessing a destructive action.
3. Resolve relative dates ("today", "tomorrow", "next Monday", "this week") strictly against "now" and "now_weekday" in the snapshot. Times are 24h "HH:MM"; dates are "YYYY-MM-DD".
4. Bulk-ingestion is first-class: one voice note may produce 1 to 40 actions (e.g., an entire weekly timetable or 15 syllabus topics). Emit each as a separate action.
5. Removing or deleting an item ALWAYS maps to an archive_* action (7-day recoverable soft delete).
6. Same-batch new domain creation: if the user creates a new domain AND adds trackers/tasks/goals to it in one command, emit create_domain first with domain_name (or temp_ref), then set domain_name (or domain_ref) on child actions.
7. For log_time_session, infer duration_mins accurately ("half an hour" = 30, "1.5 hours" = 90).
8. Keep human_summary concise (under 12 words) and plain English. Keep dictated titles faithful to the user's words."""

_MIN_AUDIO_BYTES = 100

_ACTION_VERB: dict[str, ActionVerb] = {
    # ADD
    "create_domain": "ADD",
    "create_tracker": "ADD",
    "log_tracker_entry": "ADD",
    "create_goal": "ADD",
    "create_task": "ADD",
    "create_schedule_block": "ADD",
    "log_time_session": "ADD",
    "create_pipeline_item": "ADD",
    # EDIT
    "update_domain": "EDIT",
    "update_goal": "EDIT",
    "update_task": "EDIT",
    "complete_task": "EDIT",
    "reschedule_block": "EDIT",
    "update_pipeline_item": "EDIT",
    # REMOVE
    "archive_domain": "REMOVE",
    "archive_tracker": "REMOVE",
    "archive_goal": "REMOVE",
    "archive_task": "REMOVE",
    "archive_schedule_block": "REMOVE",
    "archive_pipeline_item": "REMOVE",
}

_ENTITY_TABLE_AND_ID_FIELD: dict[str, tuple[str, str, str]] = {
    # action_type -> (table_name, id_field_on_action, select_columns)
    "update_domain": (
        "domains",
        "domain_id",
        "id, name, slug, icon, color_token, has_pipeline",
    ),
    "archive_domain": (
        "domains",
        "domain_id",
        "id, name, slug, icon, color_token, has_pipeline",
    ),
    "archive_tracker": (
        "trackers",
        "tracker_id",
        "id, domain_id, name, metric_type, unit, target_value, target_period",
    ),
    "update_goal": (
        "goals",
        "goal_id",
        "id, domain_id, title, horizon, target_date, target_value, current_value, unit, status",
    ),
    "archive_goal": (
        "goals",
        "goal_id",
        "id, domain_id, title, horizon, target_date, target_value, current_value, unit, status",
    ),
    "update_task": (
        "tasks",
        "task_id",
        "id, domain_id, title, notes, status, priority, horizon, due_date, estimated_mins",
    ),
    "complete_task": (
        "tasks",
        "task_id",
        "id, domain_id, title, notes, status, priority, horizon, due_date, estimated_mins",
    ),
    "archive_task": (
        "tasks",
        "task_id",
        "id, domain_id, title, notes, status, priority, horizon, due_date, estimated_mins",
    ),
    "reschedule_block": (
        "schedule_blocks",
        "block_id",
        "id, domain_id, title, block_type, is_recurring, day_of_week, specific_date, "
        "start_time, end_time, location_or_link, reminder_mins_before",
    ),
    "archive_schedule_block": (
        "schedule_blocks",
        "block_id",
        "id, domain_id, title, block_type, is_recurring, day_of_week, specific_date, "
        "start_time, end_time, location_or_link, reminder_mins_before",
    ),
    "update_pipeline_item": (
        "pipeline_items",
        "item_id",
        "id, domain_id, item_type, organization, title, stage, deadline, url, score_or_notes",
    ),
    "archive_pipeline_item": (
        "pipeline_items",
        "item_id",
        "id, domain_id, item_type, organization, title, stage, deadline, url, score_or_notes",
    ),
}

_STATIC_FETCH_SQL: dict[str, str] = {
    "domains": "SELECT id, name, slug, icon, color_token, has_pipeline FROM public.domains WHERE id = $1 AND archived_at IS NULL",
    "trackers": "SELECT id, domain_id, name, metric_type, unit, target_value, target_period FROM public.trackers WHERE id = $1 AND archived_at IS NULL",
    "goals": "SELECT id, domain_id, title, horizon, target_date, target_value, current_value, unit, status FROM public.goals WHERE id = $1 AND archived_at IS NULL",
    "tasks": "SELECT id, domain_id, title, notes, status, priority, horizon, due_date, estimated_mins FROM public.tasks WHERE id = $1 AND archived_at IS NULL",
    "schedule_blocks": (
        "SELECT id, domain_id, title, block_type, is_recurring, day_of_week, specific_date, "
        "start_time, end_time, location_or_link, reminder_mins_before "
        "FROM public.schedule_blocks WHERE id = $1 AND archived_at IS NULL"
    ),
    "pipeline_items": (
        "SELECT id, domain_id, item_type, organization, title, stage, deadline, url, score_or_notes "
        "FROM public.pipeline_items WHERE id = $1 AND archived_at IS NULL"
    ),
}


def build_system_instruction(snapshot: dict[str, Any]) -> str:
    snapshot_json = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
    return _SYSTEM_INSTRUCTION_TEMPLATE.replace("{{SNAPSHOT}}", snapshot_json)


def _derive_target_label(table_name: str, db_row: dict[str, Any], domain_names: dict[str, str]) -> str:
    if table_name == "domains":
        return str(db_row.get("name") or "Domain")
    if table_name == "pipeline_items":
        org = str(db_row.get("organization") or "").strip()
        title = str(db_row.get("title") or "").strip()
        return f"{org} · {title}" if org and title else (title or org or "Pipeline item")
    label = str(db_row.get("title") or db_row.get("name") or "").strip()
    dom_id = db_row.get("domain_id")
    dom_name = domain_names.get(str(dom_id)) if dom_id else None
    if dom_name and label:
        return f"{dom_name} · {label}"
    return label or table_name


def _serialize_action_payload(draft: ParsedActionDraft, verb: ActionVerb) -> dict[str, Any]:
    action = draft.action
    if verb == "EDIT":
        # Only include action_type, target *_id, and explicitly non-None fields
        # so untouched optional columns are never displayed as changing or nulled out.
        raw = action.model_dump(mode="json", exclude_none=True)
        # Format time fields cleanly to HH:MM (model_dump(mode="json") emits HH:MM:SS)
        for tkey in ("start_time", "end_time"):
            val = raw.get(tkey)
            if isinstance(val, str) and len(val) >= 5:
                raw[tkey] = val[:5]
        return raw

    raw = action.model_dump(mode="json", exclude_none=True)
    for tkey in ("start_time", "end_time"):
        val = raw.get(tkey)
        if isinstance(val, str) and len(val) >= 5:
            raw[tkey] = val[:5]
    return raw


async def enrich_actions(
    conn: asyncpg.Connection,
    result: AiCommandResult,
    tz_name: str,
) -> tuple[list[AiActionResponse], list[str]]:
    """Enrich every EDIT/REMOVE action with real DB old_values & flag unknown IDs."""
    warnings = list(result.warnings)

    live_domains = await conn.fetch(
        "SELECT id, slug, name FROM public.domains WHERE archived_at IS NULL"
    )
    domain_ids: set[str] = set()
    domain_names_by_id: dict[str, str] = {}
    domain_keys: set[str] = set()
    for r in live_domains:
        did = str(r["id"])
        domain_ids.add(did)
        domain_names_by_id[did] = str(r["name"])
        domain_keys.add(str(r["name"]).strip().lower())
        domain_keys.add(str(r["slug"]).strip().lower())

    live_trackers = await conn.fetch(
        "SELECT tr.id, tr.domain_id, tr.name "
        "FROM public.trackers tr "
        "JOIN public.domains d ON d.id = tr.domain_id AND d.archived_at IS NULL "
        "WHERE tr.archived_at IS NULL"
    )
    tracker_ids: set[str] = {str(r["id"]) for r in live_trackers}
    tracker_names: set[str] = {str(r["name"]).strip().lower() for r in live_trackers}

    # Pre-collect same-batch new domains for ADD child validation
    batch_domain_names: set[str] = set()
    batch_domain_refs: set[str] = set()
    for draft in result.actions:
        if draft.action.action_type == "create_domain":
            batch_domain_names.add(draft.action.name.strip().lower())
            if draft.action.temp_ref:
                batch_domain_refs.add(draft.action.temp_ref.strip().lower())

    enriched: list[AiActionResponse] = []
    for idx, draft in enumerate(result.actions, start=1):
        action = draft.action
        action_type = action.action_type
        verb = _ACTION_VERB.get(action_type, "ADD")
        new_values = _serialize_action_payload(draft, verb)
        old_values: dict[str, Any] | None = None
        target_label = draft.target_label
        action_warning: str | None = None

        if action_type in _ENTITY_TABLE_AND_ID_FIELD:
            table_name, id_field, _ = _ENTITY_TABLE_AND_ID_FIELD[action_type]
            target_id: UUID = getattr(action, id_field)
            row = await conn.fetchrow(_STATIC_FETCH_SQL[table_name], target_id)
            if row is None:
                action_warning = "unknown_id"
                warnings.append(
                    f"Could not match existing {table_name.rstrip('s')} for '{draft.human_summary}'."
                )
            else:
                old_values = row_to_dict(row, tz_name)
                # Always derive target_label from real DB truth on EDIT/REMOVE
                target_label = _derive_target_label(table_name, old_values, domain_names_by_id)
                if action_type == "complete_task":
                    # Show crisp status transition in UI without polluting commit payload
                    new_values["status"] = "done"
        elif action_type == "log_tracker_entry":
            tid = action.tracker_id
            tname = action.tracker_name.strip().lower() if action.tracker_name else None
            if tid is not None and str(tid) not in tracker_ids:
                action_warning = "unknown_id"
            elif tid is None and (tname is None or tname not in tracker_names):
                action_warning = "unknown_id"
        elif verb == "ADD" and action_type != "create_domain":
            dom_id = getattr(action, "domain_id", None)
            dom_name = getattr(action, "domain_name", None)
            dom_ref = getattr(action, "domain_ref", None)
            if dom_id is not None and str(dom_id) not in domain_ids:
                action_warning = "unknown_id"
            elif dom_id is None:
                matched_ref = bool(
                    dom_ref and dom_ref.strip().lower() in batch_domain_refs
                )
                matched_name = bool(
                    dom_name
                    and (
                        dom_name.strip().lower() in domain_keys
                        or dom_name.strip().lower() in batch_domain_names
                    )
                )
                if not matched_ref and not matched_name:
                    action_warning = "unknown_id"

        # Sanity check for schedule block times
        if action_type == "create_schedule_block":
            st = new_values.get("start_time")
            et = new_values.get("end_time")
            if isinstance(st, str) and isinstance(et, str) and et <= st:
                action_warning = action_warning or "invalid_time_range"
                warnings.append(
                    f"Schedule block '{action.title}' has end_time ({et}) before or equal to start_time ({st})."
                )
        elif action_type == "reschedule_block" and old_values is not None:
            st = new_values.get("start_time") or old_values.get("start_time")
            et = new_values.get("end_time") or old_values.get("end_time")
            # Note: executor auto-shifts end_time if only start_time is moved;
            # flag only if both were explicitly provided in invalid order.
            if (
                "start_time" in new_values
                and "end_time" in new_values
                and isinstance(st, str)
                and isinstance(et, str)
                and et <= st
            ):
                action_warning = action_warning or "invalid_time_range"

        enriched.append(
            AiActionResponse(
                id=f"act_{idx}_{uuid4().hex[:6]}",
                action_type=action_type,
                verb=verb,
                summary=draft.human_summary,
                old_values=old_values,
                new_values=new_values,
                target_label=target_label,
                warning=action_warning,
            )
        )

    return enriched, warnings


async def parse_text_command(text: str) -> AiParseResponse:
    """Strictly read-only text parse + DB-truth diff enrichment."""
    async with db.acquire() as conn:
        async with conn.transaction(readonly=True):
            tz_name = await db.get_user_timezone(conn)
            snapshot = await build_context_snapshot(conn, tz_name)

    system_instruction = build_system_instruction(snapshot)
    result, model_used = await generate_structured_command(
        system_instruction=system_instruction,
        text=text.strip(),
    )

    async with db.acquire() as conn:
        async with conn.transaction(readonly=True):
            tz_name = await db.get_user_timezone(conn)
            actions, warnings = await enrich_actions(conn, result, tz_name)

    return AiParseResponse(
        transcript=result.transcript or text.strip(),
        model_used=model_used,
        warnings=warnings,
        actions=actions,
    )


async def parse_audio_command(
    audio_bytes: bytes,
    mime_type: str | None = None,
    duration_secs: float | None = None,
) -> AiParseResponse:
    """Strictly read-only audio parse + DB-truth diff enrichment."""
    if len(audio_bytes) < _MIN_AUDIO_BYTES:
        return AiParseResponse(
            transcript="",
            model_used="none",
            warnings=[],
            actions=[],
        )

    async with db.acquire() as conn:
        async with conn.transaction(readonly=True):
            tz_name = await db.get_user_timezone(conn)
            snapshot = await build_context_snapshot(conn, tz_name)

    system_instruction = build_system_instruction(snapshot)
    result, model_used = await generate_structured_command(
        system_instruction=system_instruction,
        audio_bytes=audio_bytes,
        mime_type=mime_type,
        duration_secs=duration_secs,
    )

    async with db.acquire() as conn:
        async with conn.transaction(readonly=True):
            tz_name = await db.get_user_timezone(conn)
            actions, warnings = await enrich_actions(conn, result, tz_name)

    return AiParseResponse(
        transcript=result.transcript,
        model_used=model_used,
        warnings=warnings,
        actions=actions,
    )
