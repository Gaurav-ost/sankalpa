"""Compact live Context Snapshot builder (strictly read-only)."""

from __future__ import annotations

from typing import Any

import asyncpg

from app.utils import format_time_hhmm, format_ts, now_in_tz, python_weekday_to_pg_dow

_DOW_NAMES = (
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
)

_SCHEDULE_BLOCKS_CAP = 150
_GOALS_CAP = 60
_OPEN_TASKS_CAP = 80
_PIPELINE_ITEMS_CAP = 80


async def build_context_snapshot(conn: asyncpg.Connection, tz_name: str) -> dict[str, Any]:
    """Assemble compact JSON snapshot (<= ~1,800 tokens) from live DB rows.

    Strictly read-only SELECT statements. Never persists or logs snapshot data.
    """
    now_local = now_in_tz(tz_name)
    today_local = now_local.date()
    pg_dow = python_weekday_to_pg_dow(today_local)

    domains_rows = await conn.fetch(
        "SELECT id, slug, name, has_pipeline "
        "FROM public.domains "
        "WHERE archived_at IS NULL "
        "ORDER BY sort_order ASC, name ASC"
    )
    trackers_rows = await conn.fetch(
        "SELECT tr.id, tr.domain_id, tr.name, tr.metric_type, tr.unit "
        "FROM public.trackers tr "
        "JOIN public.domains d ON d.id = tr.domain_id AND d.archived_at IS NULL "
        "WHERE tr.archived_at IS NULL "
        "ORDER BY tr.name ASC"
    )
    blocks_rows = await conn.fetch(
        "SELECT sb.id, sb.domain_id, sb.title, sb.block_type, sb.is_recurring, "
        "sb.day_of_week, sb.specific_date, sb.start_time, sb.end_time "
        "FROM public.schedule_blocks sb "
        "JOIN public.domains d ON d.id = sb.domain_id AND d.archived_at IS NULL "
        "WHERE sb.archived_at IS NULL "
        "ORDER BY sb.is_recurring DESC, sb.day_of_week ASC NULLS LAST, "
        "sb.specific_date ASC NULLS LAST, sb.start_time ASC "
        "LIMIT $1",
        _SCHEDULE_BLOCKS_CAP,
    )
    goals_rows = await conn.fetch(
        "SELECT g.id, g.domain_id, g.title, g.horizon, g.target_date "
        "FROM public.goals g "
        "JOIN public.domains d ON d.id = g.domain_id AND d.archived_at IS NULL "
        "WHERE g.archived_at IS NULL AND g.status = 'active' "
        "ORDER BY g.target_date ASC NULLS LAST, g.created_at ASC "
        "LIMIT $1",
        _GOALS_CAP,
    )
    tasks_rows = await conn.fetch(
        "SELECT t.id, t.domain_id, t.title, t.status, t.priority, t.horizon, t.due_date "
        "FROM public.tasks t "
        "JOIN public.domains d ON d.id = t.domain_id AND d.archived_at IS NULL "
        "WHERE t.archived_at IS NULL AND t.status IN ('todo', 'in_progress') "
        "ORDER BY t.due_date ASC NULLS LAST, "
        "CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, "
        "t.created_at ASC "
        "LIMIT $1",
        _OPEN_TASKS_CAP,
    )
    pipeline_rows = await conn.fetch(
        "SELECT p.id, p.domain_id, p.organization, p.title, p.item_type, p.stage "
        "FROM public.pipeline_items p "
        "JOIN public.domains d ON d.id = p.domain_id AND d.archived_at IS NULL "
        "WHERE p.archived_at IS NULL "
        "ORDER BY p.deadline ASC NULLS LAST, p.created_at DESC "
        "LIMIT $1",
        _PIPELINE_ITEMS_CAP,
    )

    return {
        "now": format_ts(now_local, tz_name),
        "today": today_local.isoformat(),
        "now_weekday": _DOW_NAMES[pg_dow],
        "now_day_of_week": pg_dow,
        "day_of_week_scale": "0=Sunday,1=Monday,2=Tuesday,3=Wednesday,4=Thursday,5=Friday,6=Saturday",
        "timezone": tz_name,
        "domains": [
            {
                "id": str(r["id"]),
                "slug": str(r["slug"]),
                "name": str(r["name"]),
                "has_pipeline": bool(r["has_pipeline"]),
            }
            for r in domains_rows
        ],
        "trackers": [
            {
                "id": str(r["id"]),
                "domain_id": str(r["domain_id"]),
                "name": str(r["name"]),
                "metric_type": str(r["metric_type"]),
                "unit": r["unit"],
            }
            for r in trackers_rows
        ],
        "schedule_blocks": [
            {
                "id": str(r["id"]),
                "domain_id": str(r["domain_id"]),
                "title": str(r["title"]),
                "block_type": str(r["block_type"]),
                "is_recurring": bool(r["is_recurring"]),
                "day_of_week": r["day_of_week"],
                "specific_date": r["specific_date"].isoformat() if r["specific_date"] else None,
                "start_time": format_time_hhmm(r["start_time"]),
                "end_time": format_time_hhmm(r["end_time"]),
            }
            for r in blocks_rows
        ],
        "goals": [
            {
                "id": str(r["id"]),
                "domain_id": str(r["domain_id"]),
                "title": str(r["title"]),
                "horizon": str(r["horizon"]),
                "target_date": r["target_date"].isoformat() if r["target_date"] else None,
            }
            for r in goals_rows
        ],
        "open_tasks": [
            {
                "id": str(r["id"]),
                "domain_id": str(r["domain_id"]),
                "title": str(r["title"]),
                "status": str(r["status"]),
                "priority": str(r["priority"]),
                "horizon": str(r["horizon"]),
                "due_date": r["due_date"].isoformat() if r["due_date"] else None,
            }
            for r in tasks_rows
        ],
        "pipeline_items": [
            {
                "id": str(r["id"]),
                "domain_id": str(r["domain_id"]),
                "organization": str(r["organization"]),
                "title": str(r["title"]),
                "item_type": str(r["item_type"]),
                "stage": str(r["stage"]),
            }
            for r in pipeline_rows
        ],
    }
