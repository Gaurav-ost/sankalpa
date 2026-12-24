"""Pipeline items CRUD router (jobs, internships, exams, certs, hackathons)."""

from __future__ import annotations

from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Query, status

from app import db
from app.errors import AppError
from app.schemas.core import (
    PipelineItem,
    PipelineItemCreate,
    PipelineItemType,
    PipelineItemUpdate,
    PipelineStage,
)
from app.utils import row_to_dict

router = APIRouter(prefix="/api/pipeline-items", tags=["pipeline-items"])

_SELECT_COLS = (
    "id, domain_id, item_type, organization, title, stage, deadline, "
    "url, score_or_notes, archived_at, created_at"
)
_NON_NULLABLE = frozenset(
    {"domain_id", "item_type", "organization", "title", "stage"}
)
_ALLOWED_UPDATE = frozenset(
    {
        "domain_id",
        "item_type",
        "organization",
        "title",
        "stage",
        "deadline",
        "url",
        "score_or_notes",
    }
)


def _format_item(row: Any, tz: str) -> PipelineItem:
    return PipelineItem.model_validate(row_to_dict(row, tz))


@router.get("", response_model=list[PipelineItem])
async def list_pipeline_items(
    domain_id: Optional[UUID] = Query(default=None),
    stage: Optional[PipelineStage] = Query(default=None),
    item_type: Optional[PipelineItemType] = Query(default=None),
    archived: bool = Query(default=False),
) -> list[PipelineItem]:
    conditions = ["archived_at IS NOT NULL" if archived else "archived_at IS NULL"]
    params: list[Any] = []
    if domain_id is not None:
        params.append(domain_id)
        conditions.append(f"domain_id = ${len(params)}")
    if stage is not None:
        params.append(stage)
        conditions.append(f"stage = ${len(params)}")
    if item_type is not None:
        params.append(item_type)
        conditions.append(f"item_type = ${len(params)}")

    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        rows = await conn.fetch(
            f"SELECT {_SELECT_COLS} FROM public.pipeline_items "
            f"WHERE {' AND '.join(conditions)} "
            "ORDER BY deadline ASC NULLS LAST, created_at DESC",
            *params,
        )
    return [_format_item(r, tz) for r in rows]


@router.post("", response_model=PipelineItem, status_code=status.HTTP_201_CREATED)
async def create_pipeline_item(payload: PipelineItemCreate) -> PipelineItem:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        if await conn.fetchval("SELECT 1 FROM public.domains WHERE id = $1", payload.domain_id) is None:
            raise AppError(status_code=404, code="not_found", message="Domain not found")
        row = await conn.fetchrow(
            f"INSERT INTO public.pipeline_items "
            "(domain_id, item_type, organization, title, stage, deadline, url, score_or_notes) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8) "
            f"RETURNING {_SELECT_COLS}",
            payload.domain_id,
            payload.item_type,
            payload.organization,
            payload.title,
            payload.stage,
            payload.deadline,
            payload.url,
            payload.score_or_notes,
        )
    return _format_item(row, tz)


@router.patch("/{item_id}", response_model=PipelineItem)
async def update_pipeline_item(
    item_id: UUID,
    payload: PipelineItemUpdate,
) -> PipelineItem:
    fields = payload.model_fields_set & _ALLOWED_UPDATE
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        existing = await conn.fetchrow(
            f"SELECT {_SELECT_COLS} FROM public.pipeline_items WHERE id = $1",
            item_id,
        )
        if existing is None:
            raise AppError(
                status_code=404, code="not_found", message="Pipeline item not found"
            )
        if not fields:
            return _format_item(existing, tz)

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

        values.append(item_id)
        row = await conn.fetchrow(
            f"UPDATE public.pipeline_items SET {', '.join(assignments)} "
            f"WHERE id = ${len(values)} RETURNING {_SELECT_COLS}",
            *values,
        )
    return _format_item(row, tz)


@router.post("/{item_id}/archive", response_model=PipelineItem)
async def archive_pipeline_item(item_id: UUID) -> PipelineItem:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.pipeline_items SET archived_at = COALESCE(archived_at, now()) "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            item_id,
        )
    if row is None:
        raise AppError(
            status_code=404, code="not_found", message="Pipeline item not found"
        )
    return _format_item(row, tz)


@router.post("/{item_id}/restore", response_model=PipelineItem)
async def restore_pipeline_item(item_id: UUID) -> PipelineItem:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.pipeline_items SET archived_at = NULL "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            item_id,
        )
    if row is None:
        raise AppError(
            status_code=404, code="not_found", message="Pipeline item not found"
        )
    return _format_item(row, tz)
