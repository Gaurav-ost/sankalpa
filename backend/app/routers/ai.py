"""Read-only AI voice & text parsing router (zero DB writes)."""

from __future__ import annotations

from fastapi import APIRouter, File, Form, Request, UploadFile
from pydantic import BaseModel, Field, ValidationError

from app.ai.parser import parse_audio_command, parse_text_command
from app.errors import AppError
from app.schemas.action_schemas import AiParseResponse

router = APIRouter(prefix="/api/ai", tags=["ai"])

_MAX_AUDIO_BYTES = 20 * 1024 * 1024  # 20 MB upload guard


class ParseTextRequest(BaseModel):
    text: str = Field(min_length=1, max_length=8000)


@router.post("/parse-text", response_model=AiParseResponse)
async def api_parse_text(payload: ParseTextRequest) -> AiParseResponse:
    cleaned = payload.text.strip()
    if not cleaned:
        raise AppError(
            status_code=422,
            code="validation_error",
            message="Command text cannot be empty",
        )
    return await parse_text_command(cleaned)


@router.post("/parse-audio", response_model=AiParseResponse)
async def api_parse_audio(
    audio: UploadFile = File(...),
    mime_type: str | None = Form(default=None),
    duration_secs: float | None = Form(default=None),
) -> AiParseResponse:
    audio_bytes = await audio.read(_MAX_AUDIO_BYTES + 1)
    if len(audio_bytes) > _MAX_AUDIO_BYTES:
        raise AppError(
            status_code=422,
            code="validation_error",
            message="Audio file exceeds maximum size (20 MB)",
        )
    effective_mime = mime_type or audio.content_type
    return await parse_audio_command(
        audio_bytes=audio_bytes,
        mime_type=effective_mime,
        duration_secs=duration_secs,
    )


@router.post("/parse", response_model=AiParseResponse)
async def api_parse_unified(request: Request) -> AiParseResponse:
    """Unified parse endpoint accepting either JSON {text} or multipart/form-data (audio or text)."""
    content_type = (request.headers.get("content-type") or "").lower()

    if "multipart/form-data" in content_type or "application/x-www-form-urlencoded" in content_type:
        form = await request.form()
        uploaded = form.get("audio")
        if uploaded is not None and hasattr(uploaded, "read"):
            audio_bytes = await uploaded.read(_MAX_AUDIO_BYTES + 1)
            if len(audio_bytes) > _MAX_AUDIO_BYTES:
                raise AppError(
                    status_code=422,
                    code="validation_error",
                    message="Audio file exceeds maximum size (20 MB)",
                )
            mime_raw = form.get("mime_type")
            dur_raw = form.get("duration_secs")
            mime_val = str(mime_raw) if isinstance(mime_raw, str) and mime_raw.strip() else getattr(uploaded, "content_type", None)
            dur_val: float | None = None
            if isinstance(dur_raw, str) and dur_raw.strip():
                try:
                    dur_val = float(dur_raw)
                except ValueError:
                    dur_val = None
            return await parse_audio_command(
                audio_bytes=audio_bytes,
                mime_type=mime_val,
                duration_secs=dur_val,
            )

        text_field = form.get("text")
        if isinstance(text_field, str) and text_field.strip():
            return await parse_text_command(text_field.strip())

        raise AppError(
            status_code=422,
            code="validation_error",
            message="Provide either an 'audio' file or non-empty 'text' field",
        )

    try:
        body = await request.json()
    except Exception as exc:
        raise AppError(
            status_code=422,
            code="validation_error",
            message="Invalid JSON request body",
        ) from exc

    try:
        parsed = ParseTextRequest.model_validate(body)
    except ValidationError as exc:
        raise AppError(
            status_code=422,
            code="validation_error",
            message="Request validation failed",
            details=exc.errors(),
        ) from exc
    cleaned = parsed.text.strip()
    if not cleaned:
        raise AppError(
            status_code=422,
            code="validation_error",
            message="Command text cannot be empty",
        )
    return await parse_text_command(cleaned)
