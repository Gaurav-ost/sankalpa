"""Health check endpoint."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app import db
from app.config import get_settings
from app.schemas.core import HealthResponse

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check() -> JSONResponse:
    settings = get_settings()
    is_up = await db.ping(timeout=3.0)
    payload = HealthResponse(
        status="ok" if is_up else "degraded",
        version=settings.app_version,
        db="up" if is_up else "down",
    )
    return JSONResponse(
        status_code=200 if is_up else 503,
        content=payload.model_dump(),
    )
