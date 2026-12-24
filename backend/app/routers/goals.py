"""Goals (multi-horizon: week / month / year) router."""

from __future__ import annotations

from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Query, status

from app import db
from app.errors import AppError
from app.schemas.core import Goal, GoalCreate, GoalHorizon, GoalUpdate
from app.utils import row_to_dict

router = APIRouter(prefix="/api/goals", tags=["goals"])

_SELECT_COLS = (
    "id, domain_id, title, description, horizon, target_date, "
    "target_value, current_value, unit, status, archived_at, created_at"
)
_NON_NULLABLE = frozenset({"domain_id", "title", "horizon", "current_value", "status"})
_ALLOWED_UPDATE = frozenset(
    {
        "domain_id",
        "title",
        "description",
        "horizon",
        "target_date",
        "target_value",
        "current_value",
        "unit",
        "status",
    }
)


def _format_goal(row: Any, tz: str) -> Goal:
    return Goal.model_validate(row_to_dict(row, tz))


@router.get("", response_model=list[Goal])
async def list_goals(
    domain_id: Optional[UUID] = Query(default=None),
    horizon: Optional[GoalHorizon] = Query(default=None),
    archived: bool = Query(default=False),
) -> list[Goal]:
    conditions = ["archived_at IS NOT NULL" if archived else "archived_at IS NULL"]
    params: list[Any] = []
    if domain_id is not None:
        params.append(domain_id)
        conditions.append(f"domain_id = ${len(params)}")
    if horizon is not None:
        params.append(horizon)
        conditions.append(f"horizon = ${len(params)}")

    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        rows = await conn.fetch(
            f"SELECT {_SELECT_COLS} FROM public.goals "
            f"WHERE {' AND '.join(conditions)} "
            "ORDER BY CASE horizon WHEN 'week' THEN 1 WHEN 'month' THEN 2 ELSE 3 END, "
            "target_date ASC NULLS LAST, created_at ASC",
            *params,
        )
    return [_format_goal(r, tz) for r in rows]


@router.post("", response_model=Goal, status_code=status.HTTP_201_CREATED)
async def create_goal(payload: GoalCreate) -> Goal:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        if await conn.fetchval("SELECT 1 FROM public.domains WHERE id = $1", payload.domain_id) is None:
            raise AppError(status_code=404, code="not_found", message="Domain not found")
        row = await conn.fetchrow(
            f"INSERT INTO public.goals "
            "(domain_id, title, description, horizon, target_date, "
            "target_value, current_value, unit, status) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) "
            f"RETURNING {_SELECT_COLS}",
            payload.domain_id,
            payload.title,
            payload.description,
            payload.horizon,
            payload.target_date,
            payload.target_value,
            payload.current_value,
            payload.unit,
            payload.status,
        )
    return _format_goal(row, tz)


@router.patch("/{goal_id}", response_model=Goal)
async def update_goal(goal_id: UUID, payload: GoalUpdate) -> Goal:
    fields = payload.model_fields_set & _ALLOWED_UPDATE
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        existing = await conn.fetchrow(
            f"SELECT {_SELECT_COLS} FROM public.goals WHERE id = $1", goal_id
        )
        if existing is None:
            raise AppError(status_code=404, code="not_found", message="Goal not found")
        if not fields:
            return _format_goal(existing, tz)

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
            assignments.append(f"{col} = ${idx}")
            values.append(val)

        values.append(goal_id)
        row = await conn.fetchrow(
            f"UPDATE public.goals SET {', '.join(assignments)} "
            f"WHERE id = ${len(values)} RETURNING {_SELECT_COLS}",
            *values,
        )
    return _format_goal(row, tz)


@router.post("/{goal_id}/complete", response_model=Goal)
async def complete_goal(goal_id: UUID) -> Goal:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.goals SET status = 'completed' "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            goal_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Goal not found")
    return _format_goal(row, tz)


@router.post("/{goal_id}/archive", response_model=Goal)
async def archive_goal(goal_id: UUID) -> Goal:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.goals SET archived_at = COALESCE(archived_at, now()) "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            goal_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Goal not found")
    return _format_goal(row, tz)


@router.post("/{goal_id}/restore", response_model=Goal)
async def restore_goal(goal_id: UUID) -> Goal:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.goals SET archived_at = NULL "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            goal_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Goal not found")
    return _format_goal(row, tz)
