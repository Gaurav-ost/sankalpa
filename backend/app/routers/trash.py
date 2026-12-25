"""7-day soft-delete Trash router (list, purge expired, permanent delete)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter

from app import db
from app.errors import AppError
from app.schemas.core import (
    TrashDeleteResponse,
    TrashItem,
    TrashPurgeResponse,
    TrashPurgeRow,
    TrashRestoreResponse,
    TrashTableName,
)
from app.utils import format_ts

router = APIRouter(prefix="/api/trash", tags=["trash"])

# Static allowlist prevents any SQL injection via table_name
_DELETE_ARCHIVED_SQL: dict[str, str] = {
    "tasks": "DELETE FROM public.tasks WHERE id = $1 AND archived_at IS NOT NULL RETURNING id",
    "schedule_blocks": "DELETE FROM public.schedule_blocks WHERE id = $1 AND archived_at IS NOT NULL RETURNING id",
    "goals": "DELETE FROM public.goals WHERE id = $1 AND archived_at IS NOT NULL RETURNING id",
    "trackers": "DELETE FROM public.trackers WHERE id = $1 AND archived_at IS NOT NULL RETURNING id",
    "pipeline_items": "DELETE FROM public.pipeline_items WHERE id = $1 AND archived_at IS NOT NULL RETURNING id",
    "time_sessions": "DELETE FROM public.time_sessions WHERE id = $1 AND archived_at IS NOT NULL RETURNING id",
    "domains": "DELETE FROM public.domains WHERE id = $1 AND archived_at IS NOT NULL RETURNING id",
}

_RESTORE_ARCHIVED_SQL: dict[str, str] = {
    "tasks": "UPDATE public.tasks SET archived_at = NULL WHERE id = $1 RETURNING id",
    "schedule_blocks": "UPDATE public.schedule_blocks SET archived_at = NULL WHERE id = $1 RETURNING id",
    "goals": "UPDATE public.goals SET archived_at = NULL WHERE id = $1 RETURNING id",
    "trackers": "UPDATE public.trackers SET archived_at = NULL WHERE id = $1 RETURNING id",
    "pipeline_items": "UPDATE public.pipeline_items SET archived_at = NULL WHERE id = $1 RETURNING id",
    "time_sessions": "UPDATE public.time_sessions SET archived_at = NULL WHERE id = $1 RETURNING id",
    "domains": "UPDATE public.domains SET archived_at = NULL WHERE id = $1 RETURNING id",
}

_EXISTS_SQL: dict[str, str] = {
    "tasks": "SELECT 1 FROM public.tasks WHERE id = $1",
    "schedule_blocks": "SELECT 1 FROM public.schedule_blocks WHERE id = $1",
    "goals": "SELECT 1 FROM public.goals WHERE id = $1",
    "trackers": "SELECT 1 FROM public.trackers WHERE id = $1",
    "pipeline_items": "SELECT 1 FROM public.pipeline_items WHERE id = $1",
    "time_sessions": "SELECT 1 FROM public.time_sessions WHERE id = $1",
    "domains": "SELECT 1 FROM public.domains WHERE id = $1",
}

_LIST_TRASH_SQL = """
SELECT
  id,
  table_name,
  title,
  archived_at,
  GREATEST(0, CEIL(EXTRACT(EPOCH FROM ((archived_at + interval '7 days') - now())) / 86400))::int AS days_left
FROM (
  SELECT id, 'tasks'::text AS table_name, title, archived_at FROM public.tasks WHERE archived_at IS NOT NULL
  UNION ALL
  SELECT id, 'schedule_blocks'::text, title, archived_at FROM public.schedule_blocks WHERE archived_at IS NOT NULL
  UNION ALL
  SELECT id, 'goals'::text, title, archived_at FROM public.goals WHERE archived_at IS NOT NULL
  UNION ALL
  SELECT id, 'trackers'::text, name AS title, archived_at FROM public.trackers WHERE archived_at IS NOT NULL
  UNION ALL
  SELECT id, 'pipeline_items'::text, title, archived_at FROM public.pipeline_items WHERE archived_at IS NOT NULL
  UNION ALL
  SELECT id, 'time_sessions'::text, title, archived_at FROM public.time_sessions WHERE archived_at IS NOT NULL
  UNION ALL
  SELECT id, 'domains'::text, name AS title, archived_at FROM public.domains WHERE archived_at IS NOT NULL
) trash
ORDER BY archived_at DESC
"""


@router.get("", response_model=list[TrashItem])
async def list_trash() -> list[TrashItem]:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        rows = await conn.fetch(_LIST_TRASH_SQL)
    return [
        TrashItem(
            id=str(r["id"]),
            table_name=r["table_name"],
            title=str(r["title"]),
            archived_at=format_ts(r["archived_at"], tz) or "",
            days_left=int(r["days_left"]),
        )
        for r in rows
    ]


@router.post("/purge", response_model=TrashPurgeResponse)
async def purge_trash() -> TrashPurgeResponse:
    rows = await db.fetch(
        "SELECT table_name, deleted_count FROM public.purge_expired_trash()"
    )
    purged = [
        TrashPurgeRow(
            table_name=r["table_name"],
            deleted_count=int(r["deleted_count"]),
        )
        for r in rows
    ]
    return TrashPurgeResponse(
        purged=purged,
        total_deleted=sum(item.deleted_count for item in purged),
    )


@router.post("/{table_name}/{item_id}/restore", response_model=TrashRestoreResponse)
async def restore_trash_item(
    table_name: TrashTableName,
    item_id: UUID,
) -> TrashRestoreResponse:
    restore_sql = _RESTORE_ARCHIVED_SQL[table_name]
    async with db.acquire() as conn:
        restored_id = await conn.fetchval(restore_sql, item_id)
        if restored_id is None:
            raise AppError(
                status_code=404,
                code="not_found",
                message=f"Item not found in {table_name}",
            )
    return TrashRestoreResponse(restored=True, table_name=table_name, id=str(item_id))


@router.delete("/{table_name}/{item_id}", response_model=TrashDeleteResponse)
async def hard_delete_trash_item(
    table_name: TrashTableName,
    item_id: UUID,
) -> TrashDeleteResponse:
    delete_sql = _DELETE_ARCHIVED_SQL[table_name]
    exists_sql = _EXISTS_SQL[table_name]
    async with db.acquire() as conn:
        deleted_id = await conn.fetchval(delete_sql, item_id)
        if deleted_id is None:
            still_active = await conn.fetchval(exists_sql, item_id)
            if still_active is not None:
                raise AppError(
                    status_code=409,
                    code="conflict",
                    message="Item must be archived in Trash before permanent deletion",
                )
            raise AppError(
                status_code=404,
                code="not_found",
                message=f"Item not found in {table_name}",
            )
    return TrashDeleteResponse(deleted=True, table_name=table_name, id=str(item_id))
