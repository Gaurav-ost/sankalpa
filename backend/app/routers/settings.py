"""User settings router (single-row configuration table id = 1)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from app import db
from app.errors import AppError
from app.schemas.core import UserSettings, UserSettingsUpdate
from app.utils import row_to_dict

router = APIRouter(prefix="/api/settings", tags=["settings"])

_SELECT_COLS = (
    "timezone, theme, accent, semester_name, semester_start_date, "
    "semester_exam_date, default_lecture_reminder, default_focus_reminder, "
    "pomodoro_work_mins, pomodoro_break_mins"
)
_NON_NULLABLE = frozenset(
    {
        "timezone",
        "theme",
        "accent",
        "semester_name",
        "default_lecture_reminder",
        "default_focus_reminder",
        "pomodoro_work_mins",
        "pomodoro_break_mins",
    }
)
_ALLOWED_COLUMNS = frozenset(
    {
        "timezone",
        "theme",
        "accent",
        "semester_name",
        "semester_start_date",
        "semester_exam_date",
        "default_lecture_reminder",
        "default_focus_reminder",
        "pomodoro_work_mins",
        "pomodoro_break_mins",
    }
)


async def _ensure_settings_row(conn: Any) -> Any:
    row = await conn.fetchrow(f"SELECT {_SELECT_COLS} FROM public.user_settings WHERE id = 1")
    if row is None:
        row = await conn.fetchrow(
            f"INSERT INTO public.user_settings (id) VALUES (1) "
            f"ON CONFLICT (id) DO NOTHING "
            f"RETURNING {_SELECT_COLS}"
        )
        if row is None:
            row = await conn.fetchrow(
                f"SELECT {_SELECT_COLS} FROM public.user_settings WHERE id = 1"
            )
    return row


@router.get("", response_model=UserSettings)
async def get_user_settings() -> UserSettings:
    async with db.acquire() as conn:
        row = await _ensure_settings_row(conn)
    return UserSettings.model_validate(row_to_dict(row))


@router.patch("", response_model=UserSettings)
async def update_user_settings(payload: UserSettingsUpdate) -> UserSettings:
    fields = payload.model_fields_set & _ALLOWED_COLUMNS
    if not fields:
        return await get_user_settings()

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
        assignments.append(f"{col} = ${idx}")
        values.append(val)

    async with db.acquire() as conn:
        await _ensure_settings_row(conn)
        row = await conn.fetchrow(
            f"UPDATE public.user_settings SET {', '.join(assignments)} "
            f"WHERE id = 1 RETURNING {_SELECT_COLS}",
            *values,
        )
    return UserSettings.model_validate(row_to_dict(row))
