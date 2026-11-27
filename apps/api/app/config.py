"""Runtime configuration from environment variables (never hard-code secrets)."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

API_ROOT = Path(__file__).resolve().parents[1]
SEEDS_DIR = API_ROOT / "seeds"
DATA_DIR = Path(os.getenv("DATA_DIR", API_ROOT / "data"))


class Settings:
    def __init__(self) -> None:
        self.anthropic_api_key: str = os.getenv("ANTHROPIC_API_KEY", "").strip()
        self.llm_model: str = os.getenv("LLM_MODEL", "claude-opus-5-5")
        self.llm_timeout: float = float(os.getenv("LLM_TIMEOUT_SECONDS", "25"))
        self.database_url: str = os.getenv("DATABASE_URL", "").strip() or f"sqlite:///{(DATA_DIR / 'export_copilot.db').as_posix()}"
        self.jwt_secret: str = os.getenv("JWT_SECRET", "dev-only-insecure-secret-change-me")
        self.share_secret: str = os.getenv("SHARE_LINK_SECRET", "dev-only-share-secret")
        self.jwt_expire_minutes: int = int(os.getenv("JWT_EXPIRE_MINUTES", "60"))
        self.cors_origins: list[str] = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]
        self.upload_max_mb: int = int(os.getenv("UPLOAD_MAX_MB", "8"))
        self.public_base_url: str = os.getenv("PUBLIC_BASE_URL", "http://localhost:5173")

    @property
    def llm_enabled(self) -> bool:
        return bool(self.anthropic_api_key)


@lru_cache
def settings() -> Settings:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    return Settings()
