"""Tasks CRUD router (+ /complete, /reopen, /defer, /archive, /restore)."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Body, Query, status

from app import db
from app.errors import AppError
from app.schemas.core import (
    Task,
    TaskCreate,
    TaskDefer,
    TaskHorizon,
    TaskStatus,
    TaskUpdate,
)
from app.utils import row_to_dict, today_in_tz

router = APIRouter(prefix="/api/tasks", tags=["tasks"])

_SELECT_COLS = (
    "id, domain_id, goal_id, title, notes, status, priority, horizon, "
    "due_date, estimated_mins, recurrence_rule, completed_at, archived_at, created_at"
)
_NON_NULLABLE = frozenset({"domain_id", "title", "status", "priority", "horizon"})
_ALLOWED_UPDATE = frozenset(
    {
        "domain_id",
        "goal_id",
        "title",
        "notes",
        "status",
        "priority",
        "horizon",
        "due_date",
        "estimated_mins",
        "recurrence_rule",
    }
)


def _format_task(row: Any, tz: str) -> Task:
    return Task.model_validate(row_to_dict(row, tz))


@router.get("", response_model=list[Task])
async def list_tasks(
    domain_id: Optional[UUID] = Query(default=None),
    horizon: Optional[TaskHorizon] = Query(default=None),
    task_status: Optional[TaskStatus] = Query(default=None, alias="status"),
    due_before: Optional[date] = Query(default=None),
    archived: bool = Query(default=False),
) -> list[Task]:
    conditions = ["archived_at IS NOT NULL" if archived else "archived_at IS NULL"]
    params: list[Any] = []
    if domain_id is not None:
        params.append(domain_id)
        conditions.append(f"domain_id = ${len(params)}")
    if horizon is not None:
        params.append(horizon)
        conditions.append(f"horizon = ${len(params)}")
    if task_status is not None:
        params.append(task_status)
        conditions.append(f"status = ${len(params)}")
    if due_before is not None:
        params.append(due_before)
        conditions.append(f"due_date IS NOT NULL AND due_date <= ${len(params)}")

    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        rows = await conn.fetch(
            f"SELECT {_SELECT_COLS} FROM public.tasks "
            f"WHERE {' AND '.join(conditions)} "
            "ORDER BY CASE status WHEN 'in_progress' THEN 1 WHEN 'todo' THEN 2 ELSE 3 END, "
            "due_date ASC NULLS LAST, "
            "CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, "
            "created_at ASC",
            *params,
        )
    return [_format_task(r, tz) for r in rows]


@router.post("", response_model=Task, status_code=status.HTTP_201_CREATED)
async def create_task(payload: TaskCreate) -> Task:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        if await conn.fetchval("SELECT 1 FROM public.domains WHERE id = $1", payload.domain_id) is None:
            raise AppError(status_code=404, code="not_found", message="Domain not found")
        if payload.goal_id is not None:
            if await conn.fetchval("SELECT 1 FROM public.goals WHERE id = $1", payload.goal_id) is None:
                raise AppError(status_code=404, code="not_found", message="Goal not found")
        row = await conn.fetchrow(
            f"INSERT INTO public.tasks "
            "(domain_id, goal_id, title, notes, status, priority, horizon, "
            "due_date, estimated_mins, recurrence_rule) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) "
            f"RETURNING {_SELECT_COLS}",
            payload.domain_id,
            payload.goal_id,
            payload.title,
            payload.notes,
            payload.status,
            payload.priority,
            payload.horizon,
            payload.due_date,
            payload.estimated_mins,
            payload.recurrence_rule,
        )
    return _format_task(row, tz)


@router.patch("/{task_id}", response_model=Task)
async def update_task(task_id: UUID, payload: TaskUpdate) -> Task:
    fields = payload.model_fields_set & _ALLOWED_UPDATE
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        existing = await conn.fetchrow(
            f"SELECT {_SELECT_COLS} FROM public.tasks WHERE id = $1", task_id
        )
        if existing is None:
            raise AppError(status_code=404, code="not_found", message="Task not found")
        if not fields:
            return _format_task(existing, tz)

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
            if col == "goal_id" and val is not None:
                if await conn.fetchval("SELECT 1 FROM public.goals WHERE id = $1", val) is None:
                    raise AppError(status_code=404, code="not_found", message="Goal not found")
            assignments.append(f"{col} = ${idx}")
            values.append(val)

        values.append(task_id)
        row = await conn.fetchrow(
            f"UPDATE public.tasks SET {', '.join(assignments)} "
            f"WHERE id = ${len(values)} RETURNING {_SELECT_COLS}",
            *values,
        )
    return _format_task(row, tz)


@router.post("/{task_id}/complete", response_model=Task)
async def complete_task(task_id: UUID) -> Task:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.tasks SET status = 'done' "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            task_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Task not found")
    return _format_task(row, tz)


@router.post("/{task_id}/reopen", response_model=Task)
async def reopen_task(task_id: UUID) -> Task:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.tasks SET status = 'todo' "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            task_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Task not found")
    return _format_task(row, tz)


@router.post("/{task_id}/defer", response_model=Task)
async def defer_task(
    task_id: UUID,
    payload: Optional[TaskDefer] = Body(default=None),
) -> Task:
    defer_opts = payload or TaskDefer()
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        existing = await conn.fetchrow(
            f"SELECT {_SELECT_COLS} FROM public.tasks WHERE id = $1", task_id
        )
        if existing is None:
            raise AppError(status_code=404, code="not_found", message="Task not found")

        today = today_in_tz(tz)
        if defer_opts.due_date is not None:
            new_due = defer_opts.due_date
        else:
            current_due: date | None = existing["due_date"]
            base = current_due if (current_due is not None and current_due >= today) else today
            new_due = base + timedelta(days=defer_opts.days)

        row = await conn.fetchrow(
            f"UPDATE public.tasks SET due_date = $1 "
            f"WHERE id = $2 RETURNING {_SELECT_COLS}",
            new_due,
            task_id,
        )
    return _format_task(row, tz)


@router.post("/{task_id}/archive", response_model=Task)
async def archive_task(task_id: UUID) -> Task:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.tasks SET archived_at = COALESCE(archived_at, now()) "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            task_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Task not found")
    return _format_task(row, tz)


@router.post("/{task_id}/restore", response_model=Task)
async def restore_task(task_id: UUID) -> Task:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.tasks SET archived_at = NULL "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            task_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Task not found")
    return _format_task(row, tz)
