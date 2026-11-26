"""FastAPI application entry-point with lifespan management and CORS."""

import asyncio
import logging
import time
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import settings
from app.core.exceptions import register_exception_handlers

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Orphan file cleanup task
# ---------------------------------------------------------------------------

async def _cleanup_orphaned_files() -> None:
    """Periodically delete temp files older than CLEANUP_AGE_SECONDS."""
    while True:
        try:
            await asyncio.sleep(60)  # check every 60 seconds
            if not settings.TEMP_DIR.exists():
                continue
            now = time.time()
            for path in settings.TEMP_DIR.iterdir():
                if path.is_file():
                    age = now - path.stat().st_mtime
                    if age > settings.CLEANUP_AGE_SECONDS:
                        path.unlink(missing_ok=True)
                        logger.info(
                            "Cleaned orphaned file: %s (age=%ds)", path.name, int(age)
                        )
        except asyncio.CancelledError:
            logger.info("Cleanup task cancelled.")
            break
        except Exception:
            logger.exception("Error in cleanup task")


# ---------------------------------------------------------------------------
# Lifespan
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Startup and shutdown lifecycle hooks."""
    # Startup
    settings.TEMP_DIR.mkdir(parents=True, exist_ok=True)
    logger.info("Temp directory: %s", settings.TEMP_DIR)
    cleanup_task = asyncio.create_task(_cleanup_orphaned_files())
    logger.info("Background cleanup task started (threshold=%ds).", settings.CLEANUP_AGE_SECONDS)

    yield

    # Shutdown
    cleanup_task.cancel()
    try:
        await cleanup_task
    except asyncio.CancelledError:
        pass
    logger.info("Shutdown complete.")


# ---------------------------------------------------------------------------
# App factory
# ---------------------------------------------------------------------------

app = FastAPI(
    title="YT Media Engine",
    description="Zero-cost YouTube video metadata, download, clipping & transcript API.",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS – allow all origins in development; restrict in production via env.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Exception handlers
register_exception_handlers(app)

# Routes
app.include_router(router)
