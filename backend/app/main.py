"""FastAPI application entry point for Sankalpa."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import asyncpg
from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import db
from app.config import get_settings
from app.errors import AppError, error_response, map_http_status_to_code
from app.routers import (
    actions,
    ai,
    checkins,
    domains,
    export,
    goals,
    health,
    pipeline,
    pulse,
    schedule,
    sessions,
    settings as settings_router,
    tasks,
    trackers,
    trash,
)

logger = logging.getLogger("sankalpa")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    try:
        await db.init_pool()
    except Exception:
        logger.exception("Failed to initialize database pool at startup")
    yield
    await db.close_pool()


def create_app() -> FastAPI:
    cfg = get_settings()
    app = FastAPI(
        title="Sankalpa API",
        version=cfg.app_version,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_origin_regex=cfg.cors_origin_regex or None,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # ------------------------------------------------------------------
    # Unified error envelope handlers (never leak FastAPI {"detail": ...})
    # ------------------------------------------------------------------
    @app.exception_handler(AppError)
    async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
        return error_response(exc.status_code, exc.code, exc.message, exc.details)

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(
        _: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        message = exc.detail if isinstance(exc.detail, str) else "Request failed"
        details = None if isinstance(exc.detail, str) else jsonable_encoder(exc.detail)
        return error_response(
            exc.status_code,
            map_http_status_to_code(exc.status_code),
            message,
            details,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return error_response(
            422,
            "validation_error",
            "Request validation failed",
            jsonable_encoder(exc.errors()),
        )

    @app.exception_handler(asyncpg.UniqueViolationError)
    async def handle_unique_violation(
        _: Request, exc: asyncpg.UniqueViolationError
    ) -> JSONResponse:
        return error_response(
            409,
            "conflict",
            "A record with this unique value already exists",
            str(exc.constraint_name) if exc.constraint_name else None,
        )

    @app.exception_handler(asyncpg.ForeignKeyViolationError)
    async def handle_fk_violation(
        _: Request, exc: asyncpg.ForeignKeyViolationError
    ) -> JSONResponse:
        return error_response(
            409,
            "conflict",
            "Referenced record does not exist or is still in use",
            str(exc.constraint_name) if exc.constraint_name else None,
        )

    @app.exception_handler(asyncpg.CheckViolationError)
    async def handle_check_violation(
        _: Request, exc: asyncpg.CheckViolationError
    ) -> JSONResponse:
        return error_response(
            422,
            "validation_error",
            "Data violates a database constraint",
            str(exc.constraint_name) if exc.constraint_name else None,
        )

    @app.exception_handler(asyncpg.DataError)
    async def handle_data_error(_: Request, exc: asyncpg.DataError) -> JSONResponse:
        return error_response(
            422,
            "validation_error",
            "Invalid data format",
            str(exc),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(_: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error: %s", exc)
        return error_response(500, "internal_error", "Internal server error", None)

    # ------------------------------------------------------------------
    # Routers (Phase 1: CRUD + Pulse + Trash + Export; Phase 5: AI + Actions)
    # ------------------------------------------------------------------
    app.include_router(health.router)
    app.include_router(settings_router.router)
    app.include_router(pulse.router)
    app.include_router(domains.router)
    app.include_router(trackers.router)
    app.include_router(goals.router)
    app.include_router(tasks.router)
    app.include_router(schedule.router)
    app.include_router(sessions.router)
    app.include_router(pipeline.router)
    app.include_router(checkins.router)
    app.include_router(ai.router)
    app.include_router(actions.router)
    app.include_router(trash.router)
    app.include_router(export.router)

    return app


app = create_app()
