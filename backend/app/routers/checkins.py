"""Daily check-ins router (with PUT upsert)."""

from __future__ import annotations

from datetime import date
from typing import Any, Optional

from fastapi import APIRouter, Query

from app import db
from app.schemas.core import DailyCheckin, DailyCheckinUpsert
from app.utils import row_to_dict, today_in_tz

router = APIRouter(prefix="/api/checkins", tags=["checkins"])

_SELECT_COLS = "date, energy_score, summary_note, social_win, created_at, updated_at"


def _format_checkin(row: Any, tz: str) -> DailyCheckin:
    return DailyCheckin.model_validate(row_to_dict(row, tz))


@router.get("", response_model=list[DailyCheckin])
async def list_checkins(
    from_date: Optional[date] = Query(default=None, alias="from"),
    to_date: Optional[date] = Query(default=None, alias="to"),
) -> list[DailyCheckin]:
    conditions: list[str] = []
    params: list[Any] = []
    if from_date is not None:
        params.append(from_date)
        conditions.append(f"date >= ${len(params)}")
    if to_date is not None:
        params.append(to_date)
        conditions.append(f"date <= ${len(params)}")

    where_sql = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        rows = await conn.fetch(
            f"SELECT {_SELECT_COLS} FROM public.daily_checkins "
            f"{where_sql} ORDER BY date DESC",
            *params,
        )
    return [_format_checkin(r, tz) for r in rows]


@router.get("/today", response_model=Optional[DailyCheckin])
async def get_today_checkin() -> Optional[DailyCheckin]:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        today = today_in_tz(tz)
        row = await conn.fetchrow(
            f"SELECT {_SELECT_COLS} FROM public.daily_checkins WHERE date = $1",
            today,
        )
    if row is None:
        return None
    return _format_checkin(row, tz)


@router.put("/{checkin_date}", response_model=DailyCheckin)
async def upsert_checkin(
    checkin_date: date,
    payload: DailyCheckinUpsert,
) -> DailyCheckin:
    async with db.acquire() as conn:
        tz = await db.get_user_timezone(conn)
        row = await conn.fetchrow(
            "INSERT INTO public.daily_checkins (date, energy_score, summary_note, social_win) "
            "VALUES ($1, $2, $3, $4) "
            "ON CONFLICT (date) DO UPDATE SET "
            "  energy_score = EXCLUDED.energy_score, "
            "  summary_note = EXCLUDED.summary_note, "
            "  social_win   = EXCLUDED.social_win "
            f"RETURNING {_SELECT_COLS}",
            checkin_date,
            payload.energy_score,
            payload.summary_note,
            payload.social_win,
        )
    return _format_checkin(row, tz)
