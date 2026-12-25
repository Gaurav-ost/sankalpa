"""Single-transaction per-action SAVEPOINT commit executor for all 20 actions."""

from __future__ import annotations

import logging
from datetime import datetime, time, timedelta, timezone
from typing import Any
from uuid import UUID

import asyncpg

from app import db
from app.schemas.action_schemas import (
    ActionCommitItem,
    ActionCommitRequest,
    ActionCommitResponse,
    ActionCommitResult,
    ActionPayload,
    ArchiveDomainAction,
    ArchiveGoalAction,
    ArchivePipelineItemAction,
    ArchiveScheduleBlockAction,
    ArchiveTaskAction,
    ArchiveTrackerAction,
    CompleteTaskAction,
    CreateDomainAction,
    CreateGoalAction,
    CreatePipelineItemAction,
    CreateScheduleBlockAction,
    CreateTaskAction,
    CreateTrackerAction,
    LogTimeSessionAction,
    LogTrackerEntryAction,
    RescheduleBlockAction,
    UpdateDomainAction,
    UpdateGoalAction,
    UpdatePipelineItemAction,
    UpdateTaskAction,
)
from app.utils import get_zoneinfo, pick_next_domain_color, slugify

logger = logging.getLogger("sankalpa.ai.executor")

_SCHEDULE_ACTION_TYPES = frozenset(
    {"create_schedule_block", "reschedule_block", "archive_schedule_block"}
)


class _ActionError(Exception):
    """Expected per-action failure that rolls back only its SAVEPOINT."""


def _normalize_time(t: time) -> time:
    return time(t.hour, t.minute, 0)


def _time_to_minutes(t: time) -> int:
    return t.hour * 60 + t.minute


def _minutes_to_time(total_mins: int) -> time:
    clamped = max(0, min(23 * 60 + 59, total_mins))
    return time(clamped // 60, clamped % 60, 0)


class _BatchContext:
    def __init__(self, tz_name: str) -> None:
        self.tz_name = tz_name
        self.domain_ids: set[UUID] = set()
        self.domain_by_name: dict[str, UUID] = {}
        self.domain_by_slug: dict[str, UUID] = {}
        self.domain_by_ref: dict[str, UUID] = {}
        self.existing_slugs: set[str] = set()
        self.existing_colors: set[str] = set()
        self.max_sort_order: int = 0
        self.tracker_ids: set[UUID] = set()
        self.tracker_by_domain_and_name: dict[tuple[UUID, str], UUID] = {}
        self.tracker_by_name: dict[str, list[UUID]] = {}

    async def load(self, conn: asyncpg.Connection) -> None:
        domain_rows = await conn.fetch(
            "SELECT id, slug, name, color_token, sort_order, archived_at "
            "FROM public.domains"
        )
        for r in domain_rows:
            slug = str(r["slug"])
            self.existing_slugs.add(slug)
            if r["color_token"]:
                self.existing_colors.add(str(r["color_token"]))
            so = int(r["sort_order"])
            if so > self.max_sort_order:
                self.max_sort_order = so
            if r["archived_at"] is None:
                did: UUID = r["id"]
                self.domain_ids.add(did)
                self.domain_by_name[str(r["name"]).strip().lower()] = did
                self.domain_by_slug[slug.strip().lower()] = did

        tracker_rows = await conn.fetch(
            "SELECT tr.id, tr.domain_id, tr.name "
            "FROM public.trackers tr "
            "JOIN public.domains d ON d.id = tr.domain_id AND d.archived_at IS NULL "
            "WHERE tr.archived_at IS NULL"
        )
        for r in tracker_rows:
            tid: UUID = r["id"]
            did = r["domain_id"]
            tname = str(r["name"]).strip().lower()
            self.tracker_ids.add(tid)
            self.tracker_by_domain_and_name[(did, tname)] = tid
            self.tracker_by_name.setdefault(tname, []).append(tid)

    def resolve_domain_id(
        self,
        *,
        domain_id: UUID | None,
        domain_name: str | None,
        domain_ref: str | None,
    ) -> UUID:
        if domain_id is not None:
            if domain_id not in self.domain_ids:
                raise _ActionError("not_found: domain not found or archived")
            return domain_id
        if domain_ref:
            found = self.domain_by_ref.get(domain_ref.strip().lower())
            if found is not None:
                return found
        if domain_name:
            key = domain_name.strip().lower()
            found = self.domain_by_name.get(key) or self.domain_by_slug.get(key)
            if found is not None:
                return found
        raise _ActionError("not_found: target domain could not be resolved")

    def resolve_tracker_id(
        self,
        *,
        tracker_id: UUID | None,
        tracker_name: str | None,
        domain_name: str | None,
    ) -> UUID:
        if tracker_id is not None:
            if tracker_id not in self.tracker_ids:
                raise _ActionError("not_found: tracker not found or archived")
            return tracker_id
        if tracker_name:
            tkey = tracker_name.strip().lower()
            if domain_name:
                dkey = domain_name.strip().lower()
                did = self.domain_by_name.get(dkey) or self.domain_by_slug.get(dkey)
                if did is not None:
                    found = self.tracker_by_domain_and_name.get((did, tkey))
                    if found is not None:
                        return found
            matches = self.tracker_by_name.get(tkey, [])
            if len(matches) >= 1:
                return matches[0]
        raise _ActionError("not_found: target tracker could not be resolved")

    def register_domain(
        self,
        *,
        domain_id: UUID,
        name: str,
        slug: str,
        color_token: str,
        sort_order: int,
        temp_ref: str | None,
    ) -> None:
        self.domain_ids.add(domain_id)
        self.domain_by_name[name.strip().lower()] = domain_id
        self.domain_by_slug[slug.strip().lower()] = domain_id
        self.existing_slugs.add(slug)
        self.existing_colors.add(color_token)
        if sort_order > self.max_sort_order:
            self.max_sort_order = sort_order
        if temp_ref:
            self.domain_by_ref[temp_ref.strip().lower()] = domain_id

    def register_tracker(self, *, tracker_id: UUID, domain_id: UUID, name: str) -> None:
        tkey = name.strip().lower()
        self.tracker_ids.add(tracker_id)
        self.tracker_by_domain_and_name[(domain_id, tkey)] = tracker_id
        self.tracker_by_name.setdefault(tkey, []).append(tracker_id)


async def _execute_single(
    conn: asyncpg.Connection,
    ctx: _BatchContext,
    action: ActionPayload,
) -> str:
    if isinstance(action, CreateDomainAction):
        base_slug = slugify(action.name)
        slug = base_slug
        suffix = 2
        while slug in ctx.existing_slugs:
            slug = f"{base_slug}-{suffix}"
            suffix += 1
        color = action.color_token or pick_next_domain_color(ctx.existing_colors)
        sort_order = ctx.max_sort_order + 1
        row = await conn.fetchrow(
            "INSERT INTO public.domains "
            "(slug, name, icon, color_token, has_pipeline, sort_order, is_default) "
            "VALUES ($1, $2, $3, $4, $5, $6, FALSE) RETURNING id",
            slug,
            action.name.strip(),
            action.icon.strip() or "layers",
            color,
            action.has_pipeline,
            sort_order,
        )
        new_id: UUID = row["id"]
        ctx.register_domain(
            domain_id=new_id,
            name=action.name,
            slug=slug,
            color_token=color,
            sort_order=sort_order,
            temp_ref=action.temp_ref,
        )
        return str(new_id)

    if isinstance(action, UpdateDomainAction):
        exists = await conn.fetchval(
            "SELECT 1 FROM public.domains WHERE id = $1 AND archived_at IS NULL",
            action.domain_id,
        )
        if exists is None:
            raise _ActionError("not_found: domain not found")
        updates: dict[str, Any] = {}
        if action.name is not None:
            updates["name"] = action.name.strip()
        if action.icon is not None:
            updates["icon"] = action.icon.strip()
        if action.color_token is not None:
            updates["color_token"] = action.color_token
        if action.has_pipeline is not None:
            updates["has_pipeline"] = action.has_pipeline
        if updates:
            assignments = [f"{col} = ${i}" for i, col in enumerate(updates, start=1)]
            values = list(updates.values()) + [action.domain_id]
            await conn.execute(
                f"UPDATE public.domains SET {', '.join(assignments)} WHERE id = ${len(values)}",
                *values,
            )
        return str(action.domain_id)

    if isinstance(action, ArchiveDomainAction):
        row_id = await conn.fetchval(
            "UPDATE public.domains SET archived_at = COALESCE(archived_at, now()) "
            "WHERE id = $1 AND archived_at IS NULL RETURNING id",
            action.domain_id,
        )
        if row_id is None:
            raise _ActionError("not_found: domain not found or already archived")
        ctx.domain_ids.discard(action.domain_id)
        return str(row_id)

    if isinstance(action, CreateTrackerAction):
        domain_id = ctx.resolve_domain_id(
            domain_id=action.domain_id,
            domain_name=action.domain_name,
            domain_ref=action.domain_ref,
        )
        new_id = await conn.fetchval(
            "INSERT INTO public.trackers "
            "(domain_id, name, metric_type, unit, target_value, target_period) "
            "VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
            domain_id,
            action.name.strip(),
            action.metric_type,
            action.unit,
            action.target_value,
            action.target_period,
        )
        ctx.register_tracker(tracker_id=new_id, domain_id=domain_id, name=action.name)
        return str(new_id)

    if isinstance(action, LogTrackerEntryAction):
        tracker_id = ctx.resolve_tracker_id(
            tracker_id=action.tracker_id,
            tracker_name=action.tracker_name,
            domain_name=action.domain_name,
        )
        logged_at = action.logged_at
        if logged_at is None:
            logged_at = datetime.now(timezone.utc)
        elif logged_at.tzinfo is None:
            logged_at = logged_at.replace(tzinfo=get_zoneinfo(ctx.tz_name))
        new_id = await conn.fetchval(
            "INSERT INTO public.tracker_entries (tracker_id, value_num, note, logged_at) "
            "VALUES ($1, $2, $3, $4) RETURNING id",
            tracker_id,
            action.value_num,
            action.note,
            logged_at,
        )
        return str(new_id)

    if isinstance(action, ArchiveTrackerAction):
        row_id = await conn.fetchval(
            "UPDATE public.trackers SET archived_at = COALESCE(archived_at, now()) "
            "WHERE id = $1 AND archived_at IS NULL RETURNING id",
            action.tracker_id,
        )
        if row_id is None:
            raise _ActionError("not_found: tracker not found or already archived")
        ctx.tracker_ids.discard(action.tracker_id)
        return str(row_id)

    if isinstance(action, CreateGoalAction):
        domain_id = ctx.resolve_domain_id(
            domain_id=action.domain_id,
            domain_name=action.domain_name,
            domain_ref=action.domain_ref,
        )
        new_id = await conn.fetchval(
            "INSERT INTO public.goals "
            "(domain_id, title, description, horizon, target_date, target_value, current_value, unit, status) "
            "VALUES ($1, $2, $3, $4, $5, $6, 0, $7, 'active') RETURNING id",
            domain_id,
            action.title.strip(),
            action.description,
            action.horizon,
            action.target_date,
            action.target_value,
            action.unit,
        )
        return str(new_id)

    if isinstance(action, UpdateGoalAction):
        exists = await conn.fetchval(
            "SELECT 1 FROM public.goals WHERE id = $1 AND archived_at IS NULL",
            action.goal_id,
        )
        if exists is None:
            raise _ActionError("not_found: goal not found")
        updates = {}
        if action.title is not None:
            updates["title"] = action.title.strip()
        if action.horizon is not None:
            updates["horizon"] = action.horizon
        if action.target_date is not None:
            updates["target_date"] = action.target_date
        if action.target_value is not None:
            updates["target_value"] = action.target_value
        if action.current_value is not None:
            updates["current_value"] = action.current_value
        if action.status is not None:
            updates["status"] = action.status
        if updates:
            assignments = [f"{col} = ${i}" for i, col in enumerate(updates, start=1)]
            values = list(updates.values()) + [action.goal_id]
            await conn.execute(
                f"UPDATE public.goals SET {', '.join(assignments)} WHERE id = ${len(values)}",
                *values,
            )
        return str(action.goal_id)

    if isinstance(action, ArchiveGoalAction):
        row_id = await conn.fetchval(
            "UPDATE public.goals SET archived_at = COALESCE(archived_at, now()) "
            "WHERE id = $1 AND archived_at IS NULL RETURNING id",
            action.goal_id,
        )
        if row_id is None:
            raise _ActionError("not_found: goal not found or already archived")
        return str(row_id)

    if isinstance(action, CreateTaskAction):
        domain_id = ctx.resolve_domain_id(
            domain_id=action.domain_id,
            domain_name=action.domain_name,
            domain_ref=action.domain_ref,
        )
        if action.goal_id is not None:
            g_exists = await conn.fetchval(
                "SELECT 1 FROM public.goals WHERE id = $1 AND archived_at IS NULL",
                action.goal_id,
            )
            if g_exists is None:
                raise _ActionError("not_found: linked goal not found")
        new_id = await conn.fetchval(
            "INSERT INTO public.tasks "
            "(domain_id, goal_id, title, notes, status, priority, horizon, due_date, estimated_mins, recurrence_rule) "
            "VALUES ($1, $2, $3, $4, 'todo', $5, $6, $7, $8, $9) RETURNING id",
            domain_id,
            action.goal_id,
            action.title.strip(),
            action.notes,
            action.priority,
            action.horizon,
            action.due_date,
            action.estimated_mins,
            action.recurrence_rule,
        )
        return str(new_id)

    if isinstance(action, UpdateTaskAction):
        exists = await conn.fetchval(
            "SELECT 1 FROM public.tasks WHERE id = $1 AND archived_at IS NULL",
            action.task_id,
        )
        if exists is None:
            raise _ActionError("not_found: task not found")
        updates = {}
        if action.domain_id is not None:
            if action.domain_id not in ctx.domain_ids:
                raise _ActionError("not_found: domain not found")
            updates["domain_id"] = action.domain_id
        if action.title is not None:
            updates["title"] = action.title.strip()
        if action.notes is not None:
            updates["notes"] = action.notes
        if action.status is not None:
            updates["status"] = action.status
        if action.priority is not None:
            updates["priority"] = action.priority
        if action.horizon is not None:
            updates["horizon"] = action.horizon
        if action.due_date is not None:
            updates["due_date"] = action.due_date
        if action.estimated_mins is not None:
            updates["estimated_mins"] = action.estimated_mins
        if updates:
            assignments = [f"{col} = ${i}" for i, col in enumerate(updates, start=1)]
            values = list(updates.values()) + [action.task_id]
            await conn.execute(
                f"UPDATE public.tasks SET {', '.join(assignments)} WHERE id = ${len(values)}",
                *values,
            )
        return str(action.task_id)

    if isinstance(action, CompleteTaskAction):
        row_id = await conn.fetchval(
            "UPDATE public.tasks SET status = 'done' "
            "WHERE id = $1 AND archived_at IS NULL RETURNING id",
            action.task_id,
        )
        if row_id is None:
            raise _ActionError("not_found: task not found")
        return str(row_id)

    if isinstance(action, ArchiveTaskAction):
        row_id = await conn.fetchval(
            "UPDATE public.tasks SET archived_at = COALESCE(archived_at, now()) "
            "WHERE id = $1 AND archived_at IS NULL RETURNING id",
            action.task_id,
        )
        if row_id is None:
            raise _ActionError("not_found: task not found or already archived")
        return str(row_id)

    if isinstance(action, CreateScheduleBlockAction):
        domain_id = ctx.resolve_domain_id(
            domain_id=action.domain_id,
            domain_name=action.domain_name,
            domain_ref=action.domain_ref,
        )
        is_recurring = action.is_recurring
        day_of_week = action.day_of_week
        specific_date = action.specific_date
        if day_of_week is not None and specific_date is None:
            is_recurring = True
        elif specific_date is not None and day_of_week is None:
            is_recurring = False
        elif is_recurring and day_of_week is not None:
            specific_date = None
        elif not is_recurring and specific_date is not None:
            day_of_week = None
        else:
            raise _ActionError(
                "validation_error: schedule block requires day_of_week or specific_date"
            )
        start_t = _normalize_time(action.start_time)
        end_t = _normalize_time(action.end_time)
        if end_t <= start_t:
            raise _ActionError("validation_error: end_time must be after start_time")
        new_id = await conn.fetchval(
            "INSERT INTO public.schedule_blocks "
            "(domain_id, title, block_type, is_recurring, day_of_week, specific_date, "
            "start_time, end_time, location_or_link, reminder_mins_before) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id",
            domain_id,
            action.title.strip(),
            action.block_type,
            is_recurring,
            day_of_week,
            specific_date,
            start_t,
            end_t,
            action.location_or_link,
            action.reminder_mins_before,
        )
        return str(new_id)

    if isinstance(action, RescheduleBlockAction):
        existing = await conn.fetchrow(
            "SELECT id, is_recurring, day_of_week, specific_date, start_time, end_time "
            "FROM public.schedule_blocks WHERE id = $1 AND archived_at IS NULL",
            action.block_id,
        )
        if existing is None:
            raise _ActionError("not_found: schedule block not found")

        updates = {}
        if action.title is not None:
            updates["title"] = action.title.strip()
        if action.location_or_link is not None:
            updates["location_or_link"] = action.location_or_link
        if action.reminder_mins_before is not None:
            updates["reminder_mins_before"] = action.reminder_mins_before

        if action.day_of_week is not None and action.specific_date is None:
            updates["is_recurring"] = True
            updates["day_of_week"] = action.day_of_week
            updates["specific_date"] = None
        elif action.specific_date is not None and action.day_of_week is None:
            updates["is_recurring"] = False
            updates["day_of_week"] = None
            updates["specific_date"] = action.specific_date

        old_start: time = existing["start_time"]
        old_end: time = existing["end_time"]
        old_duration = max(15, _time_to_minutes(old_end) - _time_to_minutes(old_start))

        new_start = _normalize_time(action.start_time) if action.start_time is not None else old_start
        if action.end_time is not None:
            new_end = _normalize_time(action.end_time)
        elif action.start_time is not None:
            new_end = _minutes_to_time(_time_to_minutes(new_start) + old_duration)
        else:
            new_end = old_end

        if new_end <= new_start:
            raise _ActionError("validation_error: end_time must be after start_time")

        if action.start_time is not None or action.end_time is not None:
            updates["start_time"] = new_start
            updates["end_time"] = new_end

        if updates:
            assignments = [f"{col} = ${i}" for i, col in enumerate(updates, start=1)]
            values = list(updates.values()) + [action.block_id]
            await conn.execute(
                f"UPDATE public.schedule_blocks SET {', '.join(assignments)} WHERE id = ${len(values)}",
                *values,
            )
        return str(action.block_id)

    if isinstance(action, ArchiveScheduleBlockAction):
        row_id = await conn.fetchval(
            "UPDATE public.schedule_blocks SET archived_at = COALESCE(archived_at, now()) "
            "WHERE id = $1 AND archived_at IS NULL RETURNING id",
            action.block_id,
        )
        if row_id is None:
            raise _ActionError("not_found: schedule block not found or already archived")
        return str(row_id)

    if isinstance(action, LogTimeSessionAction):
        domain_id = ctx.resolve_domain_id(
            domain_id=action.domain_id,
            domain_name=action.domain_name,
            domain_ref=action.domain_ref,
        )
        if action.task_id is not None:
            t_exists = await conn.fetchval(
                "SELECT 1 FROM public.tasks WHERE id = $1 AND archived_at IS NULL",
                action.task_id,
            )
            if t_exists is None:
                raise _ActionError("not_found: linked task not found")
        if action.started_at is not None:
            started_at = action.started_at
            if started_at.tzinfo is None:
                started_at = started_at.replace(tzinfo=get_zoneinfo(ctx.tz_name))
        else:
            started_at = datetime.now(timezone.utc) - timedelta(minutes=action.duration_mins)
        ended_at = started_at + timedelta(minutes=action.duration_mins)
        new_id = await conn.fetchval(
            "INSERT INTO public.time_sessions "
            "(domain_id, task_id, title, started_at, ended_at, duration_mins, source, notes) "
            "VALUES ($1, $2, $3, $4, $5, $6, 'voice', $7) RETURNING id",
            domain_id,
            action.task_id,
            action.title.strip(),
            started_at,
            ended_at,
            action.duration_mins,
            action.notes,
        )
        return str(new_id)

    if isinstance(action, CreatePipelineItemAction):
        domain_id = ctx.resolve_domain_id(
            domain_id=action.domain_id,
            domain_name=action.domain_name,
            domain_ref=action.domain_ref,
        )
        url = action.url.strip() if action.url else None
        if url and not (url.startswith("http://") or url.startswith("https://")):
            url = None
        new_id = await conn.fetchval(
            "INSERT INTO public.pipeline_items "
            "(domain_id, item_type, organization, title, stage, deadline, url, score_or_notes) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id",
            domain_id,
            action.item_type,
            action.organization.strip(),
            action.title.strip(),
            action.stage,
            action.deadline,
            url,
            action.score_or_notes,
        )
        return str(new_id)

    if isinstance(action, UpdatePipelineItemAction):
        exists = await conn.fetchval(
            "SELECT 1 FROM public.pipeline_items WHERE id = $1 AND archived_at IS NULL",
            action.item_id,
        )
        if exists is None:
            raise _ActionError("not_found: pipeline item not found")
        updates = {}
        if action.stage is not None:
            updates["stage"] = action.stage
        if action.deadline is not None:
            updates["deadline"] = action.deadline
        if action.score_or_notes is not None:
            updates["score_or_notes"] = action.score_or_notes
        if updates:
            assignments = [f"{col} = ${i}" for i, col in enumerate(updates, start=1)]
            values = list(updates.values()) + [action.item_id]
            await conn.execute(
                f"UPDATE public.pipeline_items SET {', '.join(assignments)} WHERE id = ${len(values)}",
                *values,
            )
        return str(action.item_id)

    if isinstance(action, ArchivePipelineItemAction):
        row_id = await conn.fetchval(
            "UPDATE public.pipeline_items SET archived_at = COALESCE(archived_at, now()) "
            "WHERE id = $1 AND archived_at IS NULL RETURNING id",
            action.item_id,
        )
        if row_id is None:
            raise _ActionError("not_found: pipeline item not found or already archived")
        return str(row_id)

    raise _ActionError(f"validation_error: unsupported action_type '{action.action_type}'")


async def commit_actions(request: ActionCommitRequest) -> ActionCommitResponse:
    """Execute confirmed actions inside ONE transaction with per-action SAVEPOINTs."""
    # Stable sort: execute create_domain actions first while keeping relative order
    indexed: list[tuple[int, ActionCommitItem]] = list(enumerate(request.actions))
    indexed.sort(key=lambda pair: 0 if pair[1].action.action_type == "create_domain" else 1)

    results_by_index: dict[int, ActionCommitResult] = {}
    applied = 0
    failed = 0
    schedule_blocks_changed = False

    async with db.acquire() as conn:
        async with conn.transaction():
            tz_name = await db.get_user_timezone(conn)
            ctx = _BatchContext(tz_name)
            await ctx.load(conn)

            for orig_idx, item in indexed:
                action_type = item.action.action_type
                entity_id: str | None = None
                # Snapshot mutable lookup dicts before savepoint so failed create_domain/tracker
                # does not pollute lookup caches for subsequent sibling actions.
                prev_domain_ids = set(ctx.domain_ids)
                prev_domain_by_name = dict(ctx.domain_by_name)
                prev_domain_by_slug = dict(ctx.domain_by_slug)
                prev_domain_by_ref = dict(ctx.domain_by_ref)
                prev_slugs = set(ctx.existing_slugs)
                prev_colors = set(ctx.existing_colors)
                prev_sort = ctx.max_sort_order
                prev_tracker_ids = set(ctx.tracker_ids)
                prev_t_dn = dict(ctx.tracker_by_domain_and_name)
                prev_t_n = {k: list(v) for k, v in ctx.tracker_by_name.items()}

                try:
                    # Nested transaction in asyncpg creates a SQL SAVEPOINT
                    async with conn.transaction():
                        entity_id = await _execute_single(conn, ctx, item.action)
                except _ActionError as exc:
                    ctx.domain_ids = prev_domain_ids
                    ctx.domain_by_name = prev_domain_by_name
                    ctx.domain_by_slug = prev_domain_by_slug
                    ctx.domain_by_ref = prev_domain_by_ref
                    ctx.existing_slugs = prev_slugs
                    ctx.existing_colors = prev_colors
                    ctx.max_sort_order = prev_sort
                    ctx.tracker_ids = prev_tracker_ids
                    ctx.tracker_by_domain_and_name = prev_t_dn
                    ctx.tracker_by_name = prev_t_n
                    failed += 1
                    results_by_index[orig_idx] = ActionCommitResult(
                        id=item.id,
                        ok=False,
                        entity_id=None,
                        error=str(exc),
                    )
                except asyncpg.PostgresError as exc:
                    ctx.domain_ids = prev_domain_ids
                    ctx.domain_by_name = prev_domain_by_name
                    ctx.domain_by_slug = prev_domain_by_slug
                    ctx.domain_by_ref = prev_domain_by_ref
                    ctx.existing_slugs = prev_slugs
                    ctx.existing_colors = prev_colors
                    ctx.max_sort_order = prev_sort
                    ctx.tracker_ids = prev_tracker_ids
                    ctx.tracker_by_domain_and_name = prev_t_dn
                    ctx.tracker_by_name = prev_t_n
                    failed += 1
                    logger.warning("Action savepoint rolled back (%s)", type(exc).__name__)
                    results_by_index[orig_idx] = ActionCommitResult(
                        id=item.id,
                        ok=False,
                        entity_id=None,
                        error=f"db_error: {exc.__class__.__name__}",
                    )
                except Exception as exc:
                    ctx.domain_ids = prev_domain_ids
                    ctx.domain_by_name = prev_domain_by_name
                    ctx.domain_by_slug = prev_domain_by_slug
                    ctx.domain_by_ref = prev_domain_by_ref
                    ctx.existing_slugs = prev_slugs
                    ctx.existing_colors = prev_colors
                    ctx.max_sort_order = prev_sort
                    ctx.tracker_ids = prev_tracker_ids
                    ctx.tracker_by_domain_and_name = prev_t_dn
                    ctx.tracker_by_name = prev_t_n
                    failed += 1
                    logger.exception("Unexpected error in action savepoint")
                    results_by_index[orig_idx] = ActionCommitResult(
                        id=item.id,
                        ok=False,
                        entity_id=None,
                        error=f"internal_error: {type(exc).__name__}",
                    )
                else:
                    applied += 1
                    if action_type in _SCHEDULE_ACTION_TYPES:
                        schedule_blocks_changed = True
                    results_by_index[orig_idx] = ActionCommitResult(
                        id=item.id,
                        ok=True,
                        entity_id=entity_id,
                        error=None,
                    )

    ordered_results = [results_by_index[i] for i in range(len(request.actions))]
    return ActionCommitResponse(
        applied=applied,
        skipped=0,
        failed=failed,
        results=ordered_results,
        schedule_blocks_changed=schedule_blocks_changed,
    )
