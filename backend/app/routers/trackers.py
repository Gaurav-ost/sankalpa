"""Trackers and tracker entries router."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Query, status

from app import db
from app.errors import AppError
from app.schemas.core import (
    Tracker,
    TrackerCreate,
    TrackerEntry,
    TrackerEntryCreate,
    TrackerUpdate,
)
from app.utils import get_zoneinfo, row_to_dict

router = APIRouter(prefix="/api", tags=["trackers"])

_TRACKER_COLS = (
    "id, domain_id, name, metric_type, unit, target_value, "
    "target_period, archived_at, created_at"
)
_ENTRY_COLS = "id, tracker_id, value_num, note, logged_at, created_at"
_NON_NULLABLE = frozenset({"domain_id", "name", "metric_type", "target_period"})
_ALLOWED_UPDATE = frozenset(
    {"domain_id", "name", "metric_type", "unit", "target_value", "target_period"}
)


def _format_tracker(row: Any, tz: str) -> Tracker:
    return Tracker.model_validate(row_to_dict(row, tz))


def _format_entry(row: Any, tz: str) -> TrackerEntry:
    return TrackerEntry.model_validate(row_to_dict(row, tz))


async def _ensure_domain_exists(conn: Any, domain_id: UUID) -> None:
    exists = await conn.fetchval(
        "SELECT 1 FROM public.domains WHERE id = $1", domain_id
    )
    if exists is None:
        raise AppError(status_code=404, code="not_found", message="Domain not found")


@router.get("/domains/{domain_id}/trackers", response_model=list[Tracker])
async def list_domain_trackers(
    domain_id: UUID,
    archived: bool = Query(default=False),
) -> list[Tracker]:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        await _ensure_domain_exists(conn, domain_id)
        cond = "IS NOT NULL" if archived else "IS NULL"
        rows = await conn.fetch(
            f"SELECT {_TRACKER_COLS} FROM public.trackers "
            f"WHERE domain_id = $1 AND archived_at {cond} "
            "ORDER BY created_at ASC",
            domain_id,
        )
    return [_format_tracker(r, tz) for r in rows]


@router.post(
    "/domains/{domain_id}/trackers",
    response_model=Tracker,
    status_code=status.HTTP_201_CREATED,
)
async def create_tracker(domain_id: UUID, payload: TrackerCreate) -> Tracker:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        await _ensure_domain_exists(conn, domain_id)
        row = await conn.fetchrow(
            f"INSERT INTO public.trackers "
            "(domain_id, name, metric_type, unit, target_value, target_period) "
            "VALUES ($1, $2, $3, $4, $5, $6) "
            f"RETURNING {_TRACKER_COLS}",
            domain_id,
            payload.name,
            payload.metric_type,
            payload.unit,
            payload.target_value,
            payload.target_period,
        )
    return _format_tracker(row, tz)


@router.patch("/trackers/{tracker_id}", response_model=Tracker)
async def update_tracker(tracker_id: UUID, payload: TrackerUpdate) -> Tracker:
    fields = payload.model_fields_set & _ALLOWED_UPDATE
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        existing = await conn.fetchrow(
            f"SELECT {_TRACKER_COLS} FROM public.trackers WHERE id = $1",
            tracker_id,
        )
        if existing is None:
            raise AppError(status_code=404, code="not_found", message="Tracker not found")
        if not fields:
            return _format_tracker(existing, tz)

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
                await _ensure_domain_exists(conn, val)
            assignments.append(f"{col} = ${idx}")
            values.append(val)

        values.append(tracker_id)
        row = await conn.fetchrow(
            f"UPDATE public.trackers SET {', '.join(assignments)} "
            f"WHERE id = ${len(values)} RETURNING {_TRACKER_COLS}",
            *values,
        )
    return _format_tracker(row, tz)


@router.post("/trackers/{tracker_id}/archive", response_model=Tracker)
async def archive_tracker(tracker_id: UUID) -> Tracker:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.trackers SET archived_at = COALESCE(archived_at, now()) "
            f"WHERE id = $1 RETURNING {_TRACKER_COLS}",
            tracker_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Tracker not found")
    return _format_tracker(row, tz)


@router.post("/trackers/{tracker_id}/restore", response_model=Tracker)
async def restore_tracker(tracker_id: UUID) -> Tracker:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.trackers SET archived_at = NULL "
            f"WHERE id = $1 RETURNING {_TRACKER_COLS}",
            tracker_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Tracker not found")
    return _format_tracker(row, tz)


@router.get("/trackers/{tracker_id}/entries", response_model=list[TrackerEntry])
async def list_tracker_entries(
    tracker_id: UUID,
    limit: int = Query(default=14, ge=1, le=365),
) -> list[TrackerEntry]:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        exists = await conn.fetchval(
            "SELECT 1 FROM public.trackers WHERE id = $1", tracker_id
        )
        if exists is None:
            raise AppError(status_code=404, code="not_found", message="Tracker not found")
        rows = await conn.fetch(
            f"SELECT {_ENTRY_COLS} FROM public.tracker_entries "
            "WHERE tracker_id = $1 "
            "ORDER BY logged_at DESC, created_at DESC LIMIT $2",
            tracker_id,
            limit,
        )
    return [_format_entry(r, tz) for r in rows]


@router.post(
    "/trackers/{tracker_id}/entries",
    response_model=TrackerEntry,
    status_code=status.HTTP_201_CREATED,
)
async def create_tracker_entry(
    tracker_id: UUID,
    payload: TrackerEntryCreate,
) -> TrackerEntry:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        exists = await conn.fetchval(
            "SELECT 1 FROM public.trackers WHERE id = $1", tracker_id
        )
        if exists is None:
            raise AppError(status_code=404, code="not_found", message="Tracker not found")
        if payload.logged_at is not None:
            logged_at = (
                payload.logged_at.replace(tzinfo=get_zoneinfo(tz))
                if payload.logged_at.tzinfo is None
                else payload.logged_at
            )
            row = await conn.fetchrow(
                f"INSERT INTO public.tracker_entries (tracker_id, value_num, note, logged_at) "
                f"VALUES ($1, $2, $3, $4) RETURNING {_ENTRY_COLS}",
                tracker_id,
                payload.value_num,
                payload.note,
                logged_at,
            )
        else:
            row = await conn.fetchrow(
                f"INSERT INTO public.tracker_entries (tracker_id, value_num, note) "
                f"VALUES ($1, $2, $3) RETURNING {_ENTRY_COLS}",
                tracker_id,
                payload.value_num,
                payload.note,
            )
    return _format_entry(row, tz)
