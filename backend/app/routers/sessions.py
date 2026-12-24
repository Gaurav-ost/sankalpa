"""Time sessions CRUD router (with soft-delete archived_at)."""

from __future__ import annotations

from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Query, status

from app import db
from app.errors import AppError
from app.schemas.core import TimeSession, TimeSessionCreate, TimeSessionUpdate
from app.utils import get_zoneinfo, parse_date_or_timestamp, row_to_dict

router = APIRouter(prefix="/api/time-sessions", tags=["time-sessions"])

_SELECT_COLS = (
    "id, domain_id, task_id, title, started_at, ended_at, duration_mins, "
    "source, notes, archived_at, created_at"
)
_NON_NULLABLE = frozenset({"domain_id", "title", "started_at", "duration_mins", "source"})
_ALLOWED_UPDATE = frozenset(
    {
        "domain_id",
        "task_id",
        "title",
        "started_at",
        "ended_at",
        "duration_mins",
        "source",
        "notes",
    }
)


def _format_session(row: Any, tz: str) -> TimeSession:
    return TimeSession.model_validate(row_to_dict(row, tz))


@router.get("", response_model=list[TimeSession])
async def list_time_sessions(
    domain_id: Optional[UUID] = Query(default=None),
    from_raw: Optional[str] = Query(default=None, alias="from"),
    to_raw: Optional[str] = Query(default=None, alias="to"),
    limit: int = Query(default=100, ge=1, le=500),
    archived: bool = Query(default=False),
) -> list[TimeSession]:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        conditions = ["archived_at IS NOT NULL" if archived else "archived_at IS NULL"]
        params: list[Any] = []

        if domain_id is not None:
            params.append(domain_id)
            conditions.append(f"domain_id = ${len(params)}")
        if from_raw is not None:
            try:
                from_dt = parse_date_or_timestamp(from_raw, tz, end_of_day=False)
            except ValueError as exc:
                raise AppError(
                    status_code=422,
                    code="validation_error",
                    message=f"Invalid 'from' parameter: {exc}",
                ) from exc
            params.append(from_dt)
            conditions.append(f"started_at >= ${len(params)}")
        if to_raw is not None:
            try:
                to_dt = parse_date_or_timestamp(to_raw, tz, end_of_day=True)
            except ValueError as exc:
                raise AppError(
                    status_code=422,
                    code="validation_error",
                    message=f"Invalid 'to' parameter: {exc}",
                ) from exc
            params.append(to_dt)
            conditions.append(f"started_at <= ${len(params)}")

        params.append(limit)
        rows = await conn.fetch(
            f"SELECT {_SELECT_COLS} FROM public.time_sessions "
            f"WHERE {' AND '.join(conditions)} "
            f"ORDER BY started_at DESC, created_at DESC LIMIT ${len(params)}",
            *params,
        )
    return [_format_session(r, tz) for r in rows]


@router.post("", response_model=TimeSession, status_code=status.HTTP_201_CREATED)
async def create_time_session(payload: TimeSessionCreate) -> TimeSession:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        zi = get_zoneinfo(tz)
        started_at = (
            payload.started_at.replace(tzinfo=zi)
            if payload.started_at.tzinfo is None
            else payload.started_at
        )
        ended_at = (
            payload.ended_at.replace(tzinfo=zi)
            if payload.ended_at is not None and payload.ended_at.tzinfo is None
            else payload.ended_at
        )
        if ended_at is not None and ended_at < started_at:
            raise AppError(
                status_code=422,
                code="validation_error",
                message="ended_at must be greater than or equal to started_at",
            )
        if await conn.fetchval("SELECT 1 FROM public.domains WHERE id = $1", payload.domain_id) is None:
            raise AppError(status_code=404, code="not_found", message="Domain not found")
        if payload.task_id is not None:
            if await conn.fetchval("SELECT 1 FROM public.tasks WHERE id = $1", payload.task_id) is None:
                raise AppError(status_code=404, code="not_found", message="Task not found")
        row = await conn.fetchrow(
            f"INSERT INTO public.time_sessions "
            "(domain_id, task_id, title, started_at, ended_at, duration_mins, source, notes) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8) "
            f"RETURNING {_SELECT_COLS}",
            payload.domain_id,
            payload.task_id,
            payload.title,
            started_at,
            ended_at,
            payload.duration_mins,
            payload.source,
            payload.notes,
        )
    return _format_session(row, tz)


@router.patch("/{session_id}", response_model=TimeSession)
async def update_time_session(
    session_id: UUID,
    payload: TimeSessionUpdate,
) -> TimeSession:
    fields = payload.model_fields_set & _ALLOWED_UPDATE
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        existing = await conn.fetchrow(
            f"SELECT {_SELECT_COLS} FROM public.time_sessions WHERE id = $1",
            session_id,
        )
        if existing is None:
            raise AppError(
                status_code=404, code="not_found", message="Time session not found"
            )
        if not fields:
            return _format_session(existing, tz)

        zi = get_zoneinfo(tz)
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
            if col in ("started_at", "ended_at") and val is not None and val.tzinfo is None:
                val = val.replace(tzinfo=zi)
            if col == "domain_id" and val is not None:
                if await conn.fetchval("SELECT 1 FROM public.domains WHERE id = $1", val) is None:
                    raise AppError(status_code=404, code="not_found", message="Domain not found")
            if col == "task_id" and val is not None:
                if await conn.fetchval("SELECT 1 FROM public.tasks WHERE id = $1", val) is None:
                    raise AppError(status_code=404, code="not_found", message="Task not found")
            merged[col] = val
            assignments.append(f"{col} = ${idx}")
            values.append(val)

        if merged["ended_at"] is not None and merged["ended_at"] < merged["started_at"]:
            raise AppError(
                status_code=422,
                code="validation_error",
                message="ended_at must be greater than or equal to started_at",
            )

        values.append(session_id)
        row = await conn.fetchrow(
            f"UPDATE public.time_sessions SET {', '.join(assignments)} "
            f"WHERE id = ${len(values)} RETURNING {_SELECT_COLS}",
            *values,
        )
    return _format_session(row, tz)


@router.post("/{session_id}/archive", response_model=TimeSession)
async def archive_time_session(session_id: UUID) -> TimeSession:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.time_sessions SET archived_at = COALESCE(archived_at, now()) "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            session_id,
        )
    if row is None:
        raise AppError(
            status_code=404, code="not_found", message="Time session not found"
        )
    return _format_session(row, tz)


@router.post("/{session_id}/restore", response_model=TimeSession)
async def restore_time_session(session_id: UUID) -> TimeSession:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.time_sessions SET archived_at = NULL "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            session_id,
        )
    if row is None:
        raise AppError(
            status_code=404, code="not_found", message="Time session not found"
        )
    return _format_session(row, tz)
