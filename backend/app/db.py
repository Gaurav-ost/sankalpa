"""asyncpg connection pool and parameterized query helpers."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import asyncpg

from app.config import get_settings
from app.errors import AppError

_pool: asyncpg.Pool | None = None
DEFAULT_TIMEZONE = "Asia/Kolkata"


def _normalize_dsn(dsn: str) -> str:
    cleaned = dsn.strip()
    if cleaned.startswith("postgresql+asyncpg://"):
        return "postgresql://" + cleaned[len("postgresql+asyncpg://") :]
    return cleaned


async def _light_reset(conn: asyncpg.Connection) -> None:
    """Avoid an extra RESET ALL round-trip on idle pooled connections (PgBouncer-safe)."""
    if conn.is_in_transaction():
        await conn.execute("ROLLBACK")


async def init_pool() -> None:
    """Create the shared asyncpg pool (idempotent). Safe for Supabase PgBouncer."""
    global _pool
    if _pool is not None:
        return
    settings = get_settings()
    dsn = _normalize_dsn(settings.database_url)
    if not dsn:
        return
    _pool = await asyncpg.create_pool(
        dsn=dsn,
        min_size=settings.db_pool_min_size,
        max_size=settings.db_pool_max_size,
        command_timeout=settings.db_command_timeout,
        reset=_light_reset,
        # Required for Supabase transaction pooler (PgBouncer port 6543)
        statement_cache_size=0,
    )


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


def get_pool() -> asyncpg.Pool:
    if _pool is None:
        raise AppError(
            status_code=503,
            code="internal_error",
            message="Database connection is not configured or unavailable",
        )
    return _pool


@asynccontextmanager
async def acquire() -> AsyncIterator[asyncpg.Connection]:
    pool = get_pool()
    async with pool.acquire() as conn:
        yield conn


async def fetch(query: str, *args: Any) -> list[asyncpg.Record]:
    async with acquire() as conn:
        return await conn.fetch(query, *args)


async def fetchrow(query: str, *args: Any) -> asyncpg.Record | None:
    async with acquire() as conn:
        return await conn.fetchrow(query, *args)


async def fetchval(query: str, *args: Any) -> Any:
    async with acquire() as conn:
        return await conn.fetchval(query, *args)


async def execute(query: str, *args: Any) -> str:
    async with acquire() as conn:
        return await conn.execute(query, *args)


async def ping(timeout: float = 3.0) -> bool:
    if _pool is None:
        return False
    try:
        async def _check() -> str:
            async with _pool.acquire() as conn:
                # Simple query protocol avoids extra prepare/describe RTTs
                return await conn.execute("SELECT 1")

        await asyncio.wait_for(_check(), timeout=timeout)
        return True
    except Exception:
        return False


async def get_user_timezone(conn: asyncpg.Connection | None = None) -> str:
    query = "SELECT timezone FROM public.user_settings WHERE id = 1"
    if conn is not None:
        tz = await conn.fetchval(query)
    else:
        tz = await fetchval(query)
    return str(tz) if tz else DEFAULT_TIMEZONE
