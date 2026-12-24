"""Domains CRUD router (100% dynamic user-managed life domains)."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Query, status

from app import db
from app.errors import AppError
from app.schemas.core import Domain, DomainCreate, DomainUpdate
from app.utils import pick_next_domain_color, row_to_dict, slugify

router = APIRouter(prefix="/api/domains", tags=["domains"])

_SELECT_COLS = (
    "id, slug, name, icon, color_token, has_pipeline, sort_order, "
    "is_default, archived_at, created_at"
)
_NON_NULLABLE = frozenset(
    {"name", "slug", "icon", "color_token", "has_pipeline", "sort_order"}
)


def _format_domain(row: Any, tz: str) -> Domain:
    return Domain.model_validate(row_to_dict(row, tz))


@router.get("", response_model=list[Domain])
async def list_domains(archived: bool = Query(default=False)) -> list[Domain]:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        if archived:
            rows = await conn.fetch(
                f"SELECT {_SELECT_COLS} FROM public.domains "
                "WHERE archived_at IS NOT NULL "
                "ORDER BY sort_order ASC, name ASC"
            )
        else:
            rows = await conn.fetch(
                f"SELECT {_SELECT_COLS} FROM public.domains "
                "WHERE archived_at IS NULL "
                "ORDER BY sort_order ASC, name ASC"
            )
    return [_format_domain(r, tz) for r in rows]


@router.post("", response_model=Domain, status_code=status.HTTP_201_CREATED)
async def create_domain(payload: DomainCreate) -> Domain:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        existing_rows = await conn.fetch(
            "SELECT slug, color_token, sort_order FROM public.domains"
        )
        existing_slugs = {str(r["slug"]) for r in existing_rows}
        existing_colors = {
            str(r["color_token"])
            for r in existing_rows
            if r["color_token"] is not None
        }

        if payload.slug is not None:
            slug = payload.slug
            if slug in existing_slugs:
                raise AppError(
                    status_code=409,
                    code="conflict",
                    message=f"Domain slug '{slug}' already exists",
                )
        else:
            base = slugify(payload.name)
            slug = base
            suffix = 2
            while slug in existing_slugs:
                slug = f"{base}-{suffix}"
                suffix += 1

        color_token = payload.color_token or pick_next_domain_color(existing_colors)
        if payload.sort_order is not None:
            sort_order = payload.sort_order
        else:
            max_order = max((int(r["sort_order"]) for r in existing_rows), default=0)
            sort_order = max_order + 1

        row = await conn.fetchrow(
            f"INSERT INTO public.domains "
            "(slug, name, icon, color_token, has_pipeline, sort_order, is_default) "
            "VALUES ($1, $2, $3, $4, $5, $6, FALSE) "
            f"RETURNING {_SELECT_COLS}",
            slug,
            payload.name,
            payload.icon,
            color_token,
            payload.has_pipeline,
            sort_order,
        )
    return _format_domain(row, tz)


@router.get("/{domain_id}", response_model=Domain)
async def get_domain(domain_id: UUID) -> Domain:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"SELECT {_SELECT_COLS} FROM public.domains WHERE id = $1",
            domain_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Domain not found")
    return _format_domain(row, tz)


@router.patch("/{domain_id}", response_model=Domain)
async def update_domain(domain_id: UUID, payload: DomainUpdate) -> Domain:
    fields = payload.model_fields_set & _NON_NULLABLE
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        existing = await conn.fetchrow(
            f"SELECT {_SELECT_COLS} FROM public.domains WHERE id = $1",
            domain_id,
        )
        if existing is None:
            raise AppError(status_code=404, code="not_found", message="Domain not found")
        if not fields:
            return _format_domain(existing, tz)

        assignments: list[str] = []
        values: list[Any] = []
        for idx, col in enumerate(sorted(fields), start=1):
            val = getattr(payload, col)
            if val is None:
                raise AppError(
                    status_code=422,
                    code="validation_error",
                    message=f"Field '{col}' cannot be null",
                )
            assignments.append(f"{col} = ${idx}")
            values.append(val)

        values.append(domain_id)
        row = await conn.fetchrow(
            f"UPDATE public.domains SET {', '.join(assignments)} "
            f"WHERE id = ${len(values)} RETURNING {_SELECT_COLS}",
            *values,
        )
    return _format_domain(row, tz)


@router.post("/{domain_id}/archive", response_model=Domain)
async def archive_domain(domain_id: UUID) -> Domain:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.domains SET archived_at = COALESCE(archived_at, now()) "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            domain_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Domain not found")
    return _format_domain(row, tz)


@router.post("/{domain_id}/restore", response_model=Domain)
async def restore_domain(domain_id: UUID) -> Domain:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            f"UPDATE public.domains SET archived_at = NULL "
            f"WHERE id = $1 RETURNING {_SELECT_COLS}",
            domain_id,
        )
    if row is None:
        raise AppError(status_code=404, code="not_found", message="Domain not found")
    return _format_domain(row, tz)
