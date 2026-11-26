"""Custom exceptions and global FastAPI exception handlers."""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Custom exception hierarchy
# ---------------------------------------------------------------------------

class AppError(Exception):
    """Base application error."""

    def __init__(self, message: str, status_code: int = 500, details: Any = None):
        self.message = message
        self.status_code = status_code
        self.details = details
        super().__init__(message)


class VideoNotFoundError(AppError):
    """Raised when yt-dlp cannot find the requested video."""

    def __init__(self, message: str = "Video not found or unavailable."):
        super().__init__(message=message, status_code=404)


class InvalidURLError(AppError):
    """Raised when the supplied URL is not a valid YouTube link."""

    def __init__(self, message: str = "The URL provided is not a valid YouTube URL."):
        super().__init__(message=message, status_code=400)


class DownloadError(AppError):
    """Raised when a download or clipping operation fails."""

    def __init__(self, message: str = "Download failed."):
        super().__init__(message=message, status_code=500)


class TranscriptError(AppError):
    """Raised when transcript extraction fails across all tiers."""

    def __init__(self, message: str = "Transcript extraction failed."):
        super().__init__(message=message, status_code=500)


class ClipValidationError(AppError):
    """Raised when clip time-range parameters are invalid."""

    def __init__(self, message: str = "Invalid clip time range."):
        super().__init__(message=message, status_code=400)


# ---------------------------------------------------------------------------
# Global exception handlers – registered on the FastAPI app instance
# ---------------------------------------------------------------------------

def register_exception_handlers(app: FastAPI) -> None:
    """Attach global exception handlers to *app*."""

    @app.exception_handler(AppError)
    async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
        logger.warning("AppError [%s]: %s", exc.status_code, exc.message)
        payload: dict[str, Any] = {"error": exc.message}
        if exc.details:
            payload["details"] = exc.details
        return JSONResponse(status_code=exc.status_code, content=payload)

    @app.exception_handler(ValidationError)
    async def validation_error_handler(_request: Request, exc: ValidationError) -> JSONResponse:
        logger.warning("Pydantic validation error: %s", exc)
        return JSONResponse(
            status_code=422,
            content={"error": "Validation error", "details": exc.errors()},
        )

    @app.exception_handler(Exception)
    async def unhandled_error_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled exception: %s", exc)
        return JSONResponse(
            status_code=500,
            content={"error": "Internal server error."},
        )
