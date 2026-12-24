"""Application settings loaded from environment / backend/.env."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BACKEND_DIR / ".env"

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "capacitor://localhost",
    "https://localhost",
]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    database_url: str = Field(default="", alias="DATABASE_URL")
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    gemini_primary_model: str = Field(
        default="gemini-3.8-flash", alias="GEMINI_PRIMARY_MODEL"
    )
    gemini_fallback_model: str = Field(
        default="gemini-3.5-flash-lite", alias="GEMINI_FALLBACK_MODEL"
    )
    cors_origins: str = Field(default="", alias="CORS_ORIGINS")
    cors_origin_regex: str = Field(
        default=r"^https://[a-zA-Z0-9-]+\.vercel\.app$",
        alias="CORS_ORIGIN_REGEX",
    )
    app_version: str = "0.1.0"
    db_pool_min_size: int = 1
    db_pool_max_size: int = 5
    db_command_timeout: float = 15.0

    @property
    def allowed_origins(self) -> list[str]:
        extra = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        seen: set[str] = set()
        merged: list[str] = []
        for origin in [*DEFAULT_CORS_ORIGINS, *extra]:
            if origin not in seen:
                seen.add(origin)
                merged.append(origin)
        return merged


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
