"""Unified error envelope matching 05_API_AND_TYPES_CONTRACT.md §1."""

from __future__ import annotations

from typing import Any, Literal

from fastapi.responses import JSONResponse

ErrorCode = Literal[
    "validation_error",
    "not_found",
    "conflict",
    "ai_error",
    "internal_error",
]


class AppError(Exception):
    """Domain/API error serialized as {error: {code, message, details}}."""

    def __init__(
        self,
        status_code: int,
        code: ErrorCode,
        message: str,
        details: Any = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details


def error_response(
    status_code: int,
    code: ErrorCode,
    message: str,
    details: Any = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": code,
                "message": message,
                "details": details,
            }
        },
    )


def map_http_status_to_code(status_code: int) -> ErrorCode:
    if status_code == 404:
        return "not_found"
    if status_code == 409:
        return "conflict"
    if status_code in (400, 422):
        return "validation_error"
    if status_code in (429, 502):
        return "ai_error"
    return "internal_error"
