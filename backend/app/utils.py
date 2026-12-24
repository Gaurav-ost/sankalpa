"""Shared serialization, timezone, slug, and domain-palette helpers."""

from __future__ import annotations

import re
from datetime import date, datetime, time, timezone
from decimal import Decimal
from typing import Any
from zoneinfo import ZoneInfo

# Curated 8-color domain palette from 02_DESIGN_SYSTEM.md §1.4 (strictly zero purple)
DOMAIN_COLOR_PALETTE: tuple[str, ...] = (
    "#5B84B1",
    "#4E9A7A",
    "#C47A53",
    "#7E9A54",
    "#C49B4B",
    "#6B8FA3",
    "#5C8D73",
    "#A96B6B",
)

DEFAULT_TZ = "Asia/Kolkata"


def get_zoneinfo(tz_name: str | None) -> ZoneInfo:
    return ZoneInfo(tz_name or DEFAULT_TZ)


def now_in_tz(tz_name: str | None) -> datetime:
    return datetime.now(get_zoneinfo(tz_name))


def today_in_tz(tz_name: str | None) -> date:
    return now_in_tz(tz_name).date()


def format_ts(value: datetime | None, tz_name: str | None = DEFAULT_TZ) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(get_zoneinfo(tz_name)).isoformat()


def format_time_hhmm(value: time | str | None) -> str | None:
    if value is None:
        return None
    if isinstance(value, str):
        parts = value.strip().split(":")
        if len(parts) >= 2:
            return f"{int(parts[0]):02d}:{int(parts[1]):02d}"
        return value
    return f"{value.hour:02d}:{value.minute:02d}"


def parse_time_hhmm(value: str | time) -> time:
    if isinstance(value, time):
        return time(value.hour, value.minute, 0)
    match = re.fullmatch(r"([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?", value.strip())
    if not match:
        raise ValueError("Time must be HH:MM (24-hour)")
    hour, minute, sec = int(match.group(1)), int(match.group(2)), int(match.group(3) or 0)
    return time(hour, minute, sec)


def parse_date_or_timestamp(
    raw: str, tz_name: str, *, end_of_day: bool = False
) -> datetime:
    """Parse YYYY-MM-DD or ISO 8601 timestamp into a timezone-aware datetime."""
    cleaned = raw.strip()
    zi = get_zoneinfo(tz_name)
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", cleaned):
        d = date.fromisoformat(cleaned)
        t = time(23, 59, 59, 999999) if end_of_day else time(0, 0, 0)
        return datetime.combine(d, t, tzinfo=zi)
    iso = cleaned.replace("Z", "+00:00")
    dt = datetime.fromisoformat(iso)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=zi)
    return dt


def to_float(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, Decimal):
        return float(value)
    return float(value)


def slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower().strip())
    slug = re.sub(r"-+", "-", slug).strip("-")
    return slug or "domain"


def pick_next_domain_color(existing_colors: set[str]) -> str:
    lowered = {c.lower() for c in existing_colors}
    for color in DOMAIN_COLOR_PALETTE:
        if color.lower() not in lowered:
            return color
    return DOMAIN_COLOR_PALETTE[len(existing_colors) % len(DOMAIN_COLOR_PALETTE)]


def python_weekday_to_pg_dow(d: date) -> int:
    """PostgreSQL EXTRACT(DOW): Sunday=0, Monday=1, ..., Saturday=6."""
    return (d.weekday() + 1) % 7


def row_to_dict(row: Any, tz_name: str = DEFAULT_TZ) -> dict[str, Any]:
    """Convert an asyncpg Record into a JSON-safe snake_case dict."""
    out: dict[str, Any] = {}
    for key, val in dict(row).items():
        if isinstance(val, datetime):
            out[key] = format_ts(val, tz_name)
        elif isinstance(val, time):
            out[key] = format_time_hhmm(val)
        elif isinstance(val, Decimal):
            out[key] = float(val)
        elif isinstance(val, date):
            out[key] = val.isoformat()
        elif val is not None and type(val).__name__ == "UUID":
            out[key] = str(val)
        else:
            out[key] = val
    return out
