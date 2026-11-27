"""Runtime configuration from environment variables (never hard-code secrets)."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from functools import lru_cache
from pathlib import Path

API_ROOT = Path(__file__).resolve().parents[1]


def _load_dotenv() -> None:
    """Local development: read KEY=VALUE lines from the repo-root .env (real env vars win)."""
    for path in (API_ROOT / ".env", API_ROOT.parents[1] / ".env" if len(API_ROOT.parents) > 1 else API_ROOT / ".env"):
        if not path.is_file():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            key, sep, value = line.partition("=")
            if sep and not key.strip().startswith("#") and value.strip():
                os.environ.setdefault(key.strip(), value.strip())


_load_dotenv()
SEEDS_DIR = API_ROOT / "seeds"
DATA_DIR = Path(os.getenv("DATA_DIR", API_ROOT / "data"))


def _derived_secret(purpose: str) -> str:
    """Stable across instances when a (secret) DATABASE_URL exists; otherwise random for this process."""
    seed = os.getenv("DATABASE_URL", "").strip()
    if not seed:
        return secrets.token_hex(32)
    return hmac.new(seed.encode(), purpose.encode(), hashlib.sha256).hexdigest()


def _vercel_url() -> str:
    host = os.getenv("VERCEL_PROJECT_PRODUCTION_URL", "")
    return f"https://{host}" if host else ""


class Settings:
    def __init__(self) -> None:
        self.groq_api_key: str = os.getenv("GROQ_API_KEY", "").strip()
        self.llm_model: str = os.getenv("LLM_MODEL", "openai/gpt-oss-120b")
        self.vision_model: str = os.getenv("VISION_MODEL", "qwen/qwen3.8-27b")
        self.stt_model: str = os.getenv("STT_MODEL", "whisper-large-v3-turbo")
        self.llm_timeout: float = float(os.getenv("LLM_TIMEOUT_SECONDS", "25"))
        self.database_url: str = os.getenv("DATABASE_URL", "").strip() or f"sqlite:///{(DATA_DIR / 'export_copilot.db').as_posix()}"
        self.jwt_secret: str = os.getenv("JWT_SECRET") or _derived_secret("jwt")
        self.share_secret: str = os.getenv("SHARE_LINK_SECRET") or _derived_secret("share")
        self.jwt_expire_minutes: int = int(os.getenv("JWT_EXPIRE_MINUTES", "60"))
        self.cors_origins: list[str] = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]
        self.upload_max_mb: int = int(os.getenv("UPLOAD_MAX_MB", "8"))
        self.public_base_url: str = (
            os.getenv("PUBLIC_BASE_URL") or os.getenv("RENDER_EXTERNAL_URL") or _vercel_url() or "http://localhost:5173"
        )

    @property
    def llm_enabled(self) -> bool:
        return bool(self.groq_api_key)


@lru_cache
def settings() -> Settings:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    return Settings()
