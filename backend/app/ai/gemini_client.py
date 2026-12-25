"""Gemini multimodal structured-output client using the official google-genai SDK.

Models (06 §1):
- Primary: gemini-3.8-flash (12s timeout)
- Fallback: gemini-3.5-flash-lite (auto-fallback on timeout, 429, 5xx, invalid schema)
- Long audio (> 60s): optional two-step transcribe via gemini-transcribe-1

Hard ban: NEVER use deprecated gemini-2.5-* models.
Never log or expose GEMINI_API_KEY, raw audio, snapshots, or transcripts.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError

from app.config import get_settings
from app.errors import AppError
from app.schemas.action_schemas import AiCommandResult

logger = logging.getLogger("sankalpa.ai")

PRIMARY_TIMEOUT_SECS = 12.0
FALLBACK_TIMEOUT_SECS = 25.0
TRANSCRIBE_MODEL = "gemini-transcribe-1"
LONG_AUDIO_THRESHOLD_SECS = 60.0

_BANNED_MODEL_PREFIXES = ("gemini-2.5", "gemini-2.0", "gemini-1.5")

_STRIP_SCHEMA_KEYS = frozenset(
    {
        "minLength",
        "maxLength",
        "minimum",
        "maximum",
        "exclusiveMinimum",
        "exclusiveMaximum",
        "pattern",
        "format",
        "maxItems",
        "minItems",
        "discriminator",
        "default",
    }
)


def _slim_json_schema(node: Any, *, in_properties: bool = False) -> Any:
    """Strip Pydantic FSM-heavy constraints while preserving property names & converting const->enum."""
    if isinstance(node, dict):
        out: dict[str, Any] = {}
        for key, value in node.items():
            if not in_properties and key in _STRIP_SCHEMA_KEYS:
                continue
            if not in_properties and key == "title" and isinstance(value, str):
                continue
            if not in_properties and key == "const":
                out["enum"] = [value]
                continue
            out[key] = _slim_json_schema(value, in_properties=(key == "properties"))
        return out
    if isinstance(node, list):
        return [_slim_json_schema(item, in_properties=False) for item in node]
    return node


_GEMINI_JSON_SCHEMA: dict[str, Any] = _slim_json_schema(AiCommandResult.model_json_schema())


def _assert_model_allowed(model_name: str) -> str:
    cleaned = model_name.strip()
    lowered = cleaned.lower()
    if any(lowered.startswith(prefix) for prefix in _BANNED_MODEL_PREFIXES):
        raise AppError(
            status_code=500,
            code="ai_error",
            message=f"Configured AI model '{cleaned}' is disallowed",
        )
    return cleaned


def _get_client() -> tuple[genai.Client, str, str]:
    settings = get_settings()
    api_key = settings.gemini_api_key.strip()
    if not api_key:
        raise AppError(
            status_code=503,
            code="ai_error",
            message="GEMINI_API_KEY is not configured on the server",
        )
    primary = _assert_model_allowed(settings.gemini_primary_model or "gemini-3.8-flash")
    fallback = _assert_model_allowed(settings.gemini_fallback_model or "gemini-3.5-flash-lite")
    http_opts: types.HttpOptions | None = None
    if hasattr(types, "HttpRetryOptions"):
        http_opts = types.HttpOptions(retry_options=types.HttpRetryOptions(attempts=1))
    return genai.Client(api_key=api_key, http_options=http_opts), primary, fallback


def _extract_status_code(exc: Exception) -> int | None:
    if isinstance(exc, genai_errors.APIError):
        code = getattr(exc, "code", None)
        if isinstance(code, int):
            return code
    return None


def _is_quota_error(exc: Exception) -> bool:
    code = _extract_status_code(exc)
    if code == 429:
        return True
    msg = exc.__class__.__name__.lower()
    if isinstance(exc, genai_errors.APIError):
        status = str(getattr(exc, "status", "") or "").lower()
        return status == "resource_exhausted"
    return "quota" in msg or "ratelimit" in msg


def _should_fallback(exc: Exception) -> bool:
    if isinstance(exc, (TimeoutError, asyncio.TimeoutError, ValidationError, ValueError)):
        return True
    code = _extract_status_code(exc)
    if code is not None and (code == 429 or code >= 500 or code == 404 or code == 408):
        return True
    return isinstance(exc, genai_errors.APIError)


def normalize_audio_mime_type(raw_mime: str | None) -> str:
    if not raw_mime:
        return "audio/webm"
    base = raw_mime.split(";", 1)[0].strip().lower()
    aliases = {
        "audio/x-m4a": "audio/mp4",
        "audio/m4a": "audio/mp4",
        "audio/mp3": "audio/mpeg",
        "audio/x-wav": "audio/wav",
        "audio/wave": "audio/wav",
        "video/webm": "audio/webm",
    }
    normalized = aliases.get(base, base)
    allowed = {
        "audio/webm",
        "audio/mp4",
        "audio/mpeg",
        "audio/ogg",
        "audio/wav",
        "audio/aac",
        "audio/flac",
    }
    return normalized if normalized in allowed else "audio/webm"


def _parse_result(response: Any) -> AiCommandResult:
    parsed = getattr(response, "parsed", None)
    if isinstance(parsed, AiCommandResult):
        return parsed
    if isinstance(parsed, dict):
        return AiCommandResult.model_validate(parsed)

    raw_text = getattr(response, "text", None)
    if not isinstance(raw_text, str) or not raw_text.strip():
        raise ValueError("Model returned an empty structured response")
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if len(lines) >= 3 and lines[-1].strip() == "```":
            cleaned = "\n".join(lines[1:-1]).strip()
    return AiCommandResult.model_validate_json(cleaned)


async def _call_model_structured(
    client: genai.Client,
    model_name: str,
    contents: Any,
    system_instruction: str,
    timeout_secs: float,
) -> AiCommandResult:
    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=0.1,
        response_mime_type="application/json",
        response_json_schema=_GEMINI_JSON_SCHEMA,
    )
    response = await asyncio.wait_for(
        client.aio.models.generate_content(
            model=model_name,
            contents=contents,
            config=config,
        ),
        timeout=timeout_secs,
    )
    return _parse_result(response)


async def _transcribe_long_audio(
    client: genai.Client,
    audio_bytes: bytes,
    mime_type: str,
) -> str | None:
    """Two-step optional transcription path for audio > 60s."""
    try:
        response = await asyncio.wait_for(
            client.aio.models.generate_content(
                model=TRANSCRIBE_MODEL,
                contents=[
                    types.Part.from_bytes(data=audio_bytes, mime_type=mime_type),
                    "Transcribe this audio verbatim. Output only the transcript text.",
                ],
                config=types.GenerateContentConfig(temperature=0.0),
            ),
            timeout=30.0,
        )
        text = getattr(response, "text", None)
        if isinstance(text, str) and text.strip():
            return text.strip()
        return None
    except Exception as exc:
        logger.warning(
            "Long-audio transcribe step failed (%s); falling back to direct multimodal parse",
            type(exc).__name__,
        )
        return None


async def generate_structured_command(
    *,
    system_instruction: str,
    text: str | None = None,
    audio_bytes: bytes | None = None,
    mime_type: str | None = None,
    duration_secs: float | None = None,
) -> tuple[AiCommandResult, str]:
    """Run Gemini with primary->fallback routing. Returns (result, model_used)."""
    client, primary, fallback = _get_client()

    used_transcribe_prefix = False
    contents: Any
    if audio_bytes is not None:
        clean_mime = normalize_audio_mime_type(mime_type)
        if duration_secs is not None and duration_secs > LONG_AUDIO_THRESHOLD_SECS:
            transcript = await _transcribe_long_audio(client, audio_bytes, clean_mime)
            if transcript is not None:
                contents = transcript
                used_transcribe_prefix = True
            else:
                contents = [
                    types.Part.from_bytes(data=audio_bytes, mime_type=clean_mime),
                    "Listen carefully to this voice command (English, Hindi, Hinglish, or Marathi) "
                    "and extract all actionable items strictly matching the JSON schema. "
                    "If the audio is silent, noise-only, or contains no actionable command, "
                    "return actions: [] with an empty or minimal transcript.",
                ]
        else:
            contents = [
                types.Part.from_bytes(data=audio_bytes, mime_type=clean_mime),
                "Listen carefully to this voice command (English, Hindi, Hinglish, or Marathi) "
                "and extract all actionable items strictly matching the JSON schema. "
                "If the audio is silent, noise-only, or contains no actionable command, "
                "return actions: [] with an empty or minimal transcript.",
            ]
    elif text is not None:
        contents = text
    else:
        return AiCommandResult(transcript="", warnings=[], actions=[]), primary

    models_to_try: list[tuple[str, float]] = [(primary, PRIMARY_TIMEOUT_SECS)]
    if fallback != primary:
        models_to_try.append((fallback, FALLBACK_TIMEOUT_SECS))

    last_exc: Exception | None = None
    saw_quota = False
    for idx, (model_name, timeout_secs) in enumerate(models_to_try):
        try:
            result = await _call_model_structured(
                client=client,
                model_name=model_name,
                contents=contents,
                system_instruction=system_instruction,
                timeout_secs=timeout_secs,
            )
            label = f"{TRANSCRIBE_MODEL}+{model_name}" if used_transcribe_prefix else model_name
            return result, label
        except Exception as exc:
            last_exc = exc
            if _is_quota_error(exc):
                saw_quota = True
            status_code = _extract_status_code(exc)
            logger.warning(
                "AI parse attempt %d (%s) failed: %s (status=%s)",
                idx + 1,
                model_name,
                type(exc).__name__,
                status_code,
            )
            if idx + 1 < len(models_to_try) and _should_fallback(exc):
                continue
            break

    if saw_quota and (_is_quota_error(last_exc) if last_exc is not None else False):
        raise AppError(
            status_code=429,
            code="ai_error",
            message="AI quota cooling down — try in a minute",
        )
    if saw_quota:
        raise AppError(
            status_code=429,
            code="ai_error",
            message="AI quota cooling down — try in a minute",
        )
    if isinstance(last_exc, (TimeoutError, asyncio.TimeoutError)):
        raise AppError(
            status_code=504,
            code="ai_error",
            message="AI request timed out. Please try again.",
        )
    raise AppError(
        status_code=502,
        code="ai_error",
        message="AI parser could not process the command right now. Please try again.",
    )
