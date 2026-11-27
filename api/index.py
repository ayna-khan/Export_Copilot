"""Vercel entry point: serves the FastAPI app as one Python function (see vercel.json)."""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps" / "api"))
os.environ.setdefault("DATA_DIR", "/tmp/export-copilot")  # noqa: S108 - the only writable folder

from app.db import init_db  # noqa: E402
from app.main import app  # noqa: E402,F401

init_db()
