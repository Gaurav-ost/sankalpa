"""Full JSON backup export router."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app import db
from app.utils import format_ts, row_to_dict, today_in_tz

router = APIRouter(prefix="/api/export", tags=["export"])


@router.get("")
async def export_all_data() -> JSONResponse:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        exported_at = await conn.fetchval("SELECT now()")
        settings_row = await conn.fetchrow(
            "SELECT * FROM public.user_settings WHERE id = 1"
        )
        domains = await conn.fetch(
            "SELECT * FROM public.domains ORDER BY sort_order ASC, name ASC"
        )
        trackers = await conn.fetch(
            "SELECT * FROM public.trackers ORDER BY created_at ASC"
        )
        tracker_entries = await conn.fetch(
            "SELECT * FROM public.tracker_entries ORDER BY logged_at DESC"
        )
        goals = await conn.fetch(
            "SELECT * FROM public.goals ORDER BY created_at ASC"
        )
        tasks = await conn.fetch(
            "SELECT * FROM public.tasks ORDER BY created_at ASC"
        )
        schedule_blocks = await conn.fetch(
            "SELECT * FROM public.schedule_blocks ORDER BY created_at ASC"
        )
        time_sessions = await conn.fetch(
            "SELECT * FROM public.time_sessions ORDER BY started_at DESC"
        )
        pipeline_items = await conn.fetch(
            "SELECT * FROM public.pipeline_items ORDER BY created_at DESC"
        )
        daily_checkins = await conn.fetch(
            "SELECT * FROM public.daily_checkins ORDER BY date DESC"
        )

    filename_date = today_in_tz(tz).isoformat()
    payload = {
        "exported_at": format_ts(exported_at, tz),
        "settings": row_to_dict(settings_row, tz) if settings_row else None,
        "domains": [row_to_dict(r, tz) for r in domains],
        "trackers": [row_to_dict(r, tz) for r in trackers],
        "tracker_entries": [row_to_dict(r, tz) for r in tracker_entries],
        "goals": [row_to_dict(r, tz) for r in goals],
        "tasks": [row_to_dict(r, tz) for r in tasks],
        "schedule_blocks": [row_to_dict(r, tz) for r in schedule_blocks],
        "time_sessions": [row_to_dict(r, tz) for r in time_sessions],
        "pipeline_items": [row_to_dict(r, tz) for r in pipeline_items],
        "daily_checkins": [row_to_dict(r, tz) for r in daily_checkins],
    }
    return JSONResponse(
        content=payload,
        headers={
            "Content-Disposition": f'attachment; filename="sankalpa-export-{filename_date}.json"'
        },
    )
