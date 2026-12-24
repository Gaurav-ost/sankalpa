"""Schedule blocks router (+ /upcoming concrete date expansion)."""

from __future__ import annotations

from datetime import timedelta
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Query, status

from app import db
from app.errors import AppError
from app.schemas.core import (
    BlockType,
    ScheduleBlock,
    ScheduleBlockCreate,
    ScheduleBlockOccurrence,
    ScheduleBlockUpdate,
)
from app.utils import (
    parse_time_hhmm,
    python_weekday_to_pg_dow,
    row_to_dict,
    today_in_tz,
)

router = APIRouter(prefix="/api/schedule-blocks", tags=["schedule-blocks"])

_SELECT_COLS = (
    "id, domain_id, title, block_type, is_recurring, day_of_week, "
    "specific_date, start_time, end_time, location_or_link, "
    "reminder_mins_before, archived_at, created_at"
)
_NON_NULLABLE = frozenset(
    {"domain_id", "title", "block_type", "is_recurring", "start_time", "end_time"}
)
_ALLOWED_UPDATE = frozenset(
    {
        "domain_id",
        "title",
        "block_type",
        "is_recurring",
        "day_of_week",
        "specific_date",
        "start_time",
        "end_time",
        "location_or_link",
        "reminder_mins_before",
    }
)


def _format_block(row: Any, tz: str) -> ScheduleBlock:
    return ScheduleBlock.model_validate(row_to_dict(row, tz))


@router.get("", response_model=list[ScheduleBlock])
async def list_schedule_blocks(
    domain_id: Optional[UUID] = Query(default=None),
    block_type: Optional[BlockType] = Query(default=None),
    archived: bool = Query(default=False),
) -> list[ScheduleBlock]:
    conditions = ["archived_at IS NOT NULL" if archived else "archived_at IS NULL"]
    params: list[Any] = []
    if domain_id is not None:
        params.append(domain_id)
        conditions.append(f"domain_id = ${len(params)}")
    if block_type is not None:
        params.append(block_type)
        conditions.append(f"block_type = ${len(params)}")

    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        rows = await conn.fetch(
            f"SELECT {_SELECT_COLS} FROM public.schedule_blocks "
            f"WHERE {' AND '.join(conditions)} "
            "ORDER BY is_recurring DESC, day_of_week ASC NULLS LAST, "
            "specific_date ASC NULLS LAST, start_time ASC",
            *params,
        )
    return [_format_block(r, tz) for r in rows]


@router.get("/upcoming", response_model=list[ScheduleBlockOccurrence])
async def list_upcoming_schedule_blocks(
    days: int = Query(default=14, ge=1, le=90),
) -> list[ScheduleBlockOccurrence]:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        today = today_in_tz(tz)
        end_date = today + timedelta(days=days - 1)
        rows = await conn.fetch(
            "SELECT sb.id, sb.domain_id, sb.title, sb.block_type, sb.is_recurring, "
            "sb.day_of_week, sb.specific_date, sb.start_time, sb.end_time, "
            "sb.location_or_link, sb.reminder_mins_before, sb.archived_at, sb.created_at "
            "FROM public.schedule_blocks sb "
            "JOIN public.domains d ON d.id = sb.domain_id AND d.archived_at IS NULL "
            "WHERE sb.archived_at IS NULL "
            "  AND (sb.is_recurring = TRUE OR sb.specific_date BETWEEN $1 AND $2)",
            today,
            end_date,
        )

    dates_by_dow: dict[int, list[Any]] = {d: [] for d in range(7)}
    for offset in range(days):
        concrete = today + timedelta(days=offset)
        dates_by_dow[python_weekday_to_pg_dow(concrete)].append(concrete)

    occurrences: list[ScheduleBlockOccurrence] = []
    for row in rows:
        base = row_to_dict(row, tz)
        if row["is_recurring"]:
            dow = int(row["day_of_week"])
            for concrete in dates_by_dow.get(dow, []):
                occurrences.append(
                    ScheduleBlockOccurrence.model_validate(
                        {**base, "occurrence_date": concrete.isoformat()}
                    )
                )
        else:
            spec = row["specific_date"]
            if spec is not None:
                occurrences.append(
                    ScheduleBlockOccurrence.model_validate(
                        {**base, "occurrence_date": spec.isoformat()}
                    )
                )

    occurrences.sort(key=lambda o: (o.occurrence_date, o.start_time, o.title.lower()))
    return occurrences


@router.post("", response_model=ScheduleBlock, status_code=status.HTTP_201_CREATED)
async def create_schedule_block(payload: ScheduleBlockCreate) -> ScheduleBlock:
    start_t = parse_time_hhmm(payload.start_time)
    end_t = parse_time_hhmm(payload.end_time)
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        if await conn.fetchval("SELECT 1 FROM public.domains WHERE id = $1", payload.domain_id) is None:
            raise AppError(status_code=404, code="not_found", message="Domain not found")
        row = await conn.fetchrow(
            f"INSERT INTO public.schedule_blocks "
            "(domain_id, title, block_type, is_recurring, day_of_week, specific_date, "
            "start_time, end_time, location_or_link, reminder_mins_before) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) "
            f"RETURNING {_SELECT_COLS}",
            payload.domain_id,
            payload.title,
            payload.block_type,
            payload.is_recurring,
            payload.day_of_week,
            payload.specific_date,
            start_t,
            end_t,
            payload.location_or_link,
            payload.reminder_mins_before,
        )
    return _format_block(row, tz)


@router.patch("/{block_id}", response_model=ScheduleBlock)
async def update_schedule_block(
    block_id: UUID,
    payload: ScheduleBlockUpdate,
) -> ScheduleBlock:
    fields = payload.model_fields_set & _ALLOWED_UPDATE
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        existing = await conn.fetchrow(
            f"SELECT {_SELECT_COLS} FROM public.schedule_blocks WHERE id = $1",
            block_id,
        )
        if existing is None:
            raise AppError(
                status_code=404, code="not_found", message="Schedule block not found"
            )
        if not fields:
            return _format_block(existing, tz)

        # Check nullability and build merged state for cross-field constraint validation
        merged: dict[str, Any] = dict(existing)
        assignments: list[str] = []
        values: list[Any] = []
        for idx, col in enumerate(sorted(fields), start=1):
            val = getattr(payload, col)
            if val is None and col in _NON_NULLABLE:
                raise AppError(
                    status_code=422,
                    code="validation_error",
                    message=f"Field '{col}' cannot be null",
                )
            if col == "domain_id" and val is not None:
                if await conn.fetchval("SELECT 1 FROM public.domains WHERE id = $1", val) is None:
                    raise AppError(status_code=404, code="not_found", message="Domain not found")
            if col in ("start_time", "end_time") and val is not None:
                val = parse_time_hhmm(val)
            merged[col] = val
            assignments.append(f"{col} = ${idx}")
            values.append(val)

        if merged["is_recurring"]:
            if merged["day_of_week"] is None or merged["specific_date"] is not None:
                raise AppError(
                    status_code=422,
                    code="validation_error",
                    message="Recurring blocks require day_of_week (0-6) and null specific_date",
                )
        else:
            if merged["specific_date"] is None or merged["day_of_week"] is not None:
                raise AppError(
                    status_code=422,
                    code="validation_error",
                    message="One-off blocks require specific_date and null day_of_week",
                )

        if merged["end_time"] <= merged["start_time"]:
            raise AppError(
                status_code=422,
                code="validation_error",
                message="end_time must be after start_time",
            )

        values.append(block_id)
        row = await conn.fetchrow(
            f"UPDATE public.schedule_blocks SET {', '.join(assignments)} "
            f"WHERE id = ${len(values)} RETURNING {_SELECT_COLS}",
            *values,
        )
    return _format_block(row, tz)


@router.post("/{block_id}/archive", response_model=ScheduleBlock)
async def archive_schedule_block(block_id: UUID) -> ScheduleBlock:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.schedule_blocks SET archived_at = COALESCE(archived_at, now()) "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            block_id,
        )
    if row is None:
        raise AppError(
            status_code=404, code="not_found", message="Schedule block not found"
        )
    return _format_block(row, tz)


@router.post("/{block_id}/restore", response_model=ScheduleBlock)
async def restore_schedule_block(block_id: UUID) -> ScheduleBlock:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.schedule_blocks SET archived_at = NULL "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            block_id,
        )
    if row is None:
        raise AppError(
            status_code=404, code="not_found", message="Schedule block not found"
        )
    return _format_block(row, tz)
