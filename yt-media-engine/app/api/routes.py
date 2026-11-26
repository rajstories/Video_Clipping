"""API route definitions for the yt-media-engine."""

import asyncio
import logging
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks
from fastapi.responses import FileResponse

from app.core.exceptions import DownloadError
from app.schemas.media import (
    HealthResponse,
    TranscriptRequest,
    TranscriptResponse,
    VideoDownloadRequest,
    VideoInfoRequest,
    VideoInfoResponse,
    extract_video_id,
)
from app.services import clip_service, transcript_service, youtube_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1", tags=["media"])


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    """Verify that FFmpeg and Deno (JS runtime) are accessible."""
    ffmpeg_ok = False
    try:
        proc = await asyncio.create_subprocess_exec(
            "ffmpeg", "-version",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        await proc.communicate()
        ffmpeg_ok = proc.returncode == 0
    except FileNotFoundError:
        ffmpeg_ok = False

    # Check for Deno JS runtime (required by yt-dlp for YouTube signature solving)
    deno_ok = False
    deno_version: str | None = None
    try:
        proc = await asyncio.create_subprocess_exec(
            "deno", "--version",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await proc.communicate()
        if proc.returncode == 0:
            deno_ok = True
            # First line is typically "deno X.Y.Z ..."
            first_line = stdout.decode().strip().split("\n")[0]
            deno_version = first_line
    except FileNotFoundError:
        deno_ok = False

    # Determine overall status
    if ffmpeg_ok and deno_ok:
        status = "healthy"
    elif ffmpeg_ok:
        status = "degraded"  # Deno missing → 1080p+ may fail
    else:
        status = "unhealthy"

    return HealthResponse(
        status=status,
        ffmpeg_available=ffmpeg_ok,
        deno_available=deno_ok,
        deno_version=deno_version,
    )


# ---------------------------------------------------------------------------
# Video info
# ---------------------------------------------------------------------------

@router.post("/video/info", response_model=VideoInfoResponse)
async def video_info(body: VideoInfoRequest) -> VideoInfoResponse:
    """Fetch YouTube video metadata and available download resolutions."""
    return await youtube_service.get_video_info(body.url)


# ---------------------------------------------------------------------------
# Video download / clip
# ---------------------------------------------------------------------------

def _remove_file(path: Path) -> None:
    """Background task: delete a temporary file after the response is sent."""
    try:
        if path.exists():
            path.unlink()
            logger.info("Cleaned up temp file: %s", path)
    except OSError as exc:
        logger.warning("Failed to clean up %s: %s", path, exc)


@router.post("/video/download")
async def video_download(
    body: VideoDownloadRequest, background_tasks: BackgroundTasks
) -> FileResponse:
    """Download a full video or extract a timeline clip."""
    # Fetch metadata first to get title and duration
    info = await youtube_service.get_video_info(body.url)

    if body.start_time is not None and body.end_time is not None:
        # Clip extraction — does NOT download the full video
        file_path, filename = await clip_service.download_clip(
            url=body.url,
            resolution=body.resolution,
            start_time=body.start_time,
            end_time=body.end_time,
            frame_accurate=body.frame_accurate,
            title=info.title,
            duration=info.duration,
        )
    else:
        # Full download
        file_path, filename = await clip_service.download_full(
            url=body.url,
            resolution=body.resolution,
            title=info.title,
        )

    if not file_path.exists():
        raise DownloadError("Generated file not found.")

    media_type = (
        "audio/mp4" if body.resolution == "audio_only" else "video/mp4"
    )

    # Schedule cleanup after the response is fully sent
    background_tasks.add_task(_remove_file, file_path)

    return FileResponse(
        path=str(file_path),
        filename=filename,
        media_type=media_type,
    )


# ---------------------------------------------------------------------------
# Transcript
# ---------------------------------------------------------------------------

@router.post("/transcript", response_model=TranscriptResponse)
async def transcript(body: TranscriptRequest) -> TranscriptResponse:
    """Extract a timestamped transcript (YouTube captions → faster-whisper fallback)."""
    video_id = extract_video_id(body.url)
    return await transcript_service.get_transcript(
        url=body.url,
        video_id=video_id,
        languages=body.languages,
        use_whisper_fallback=body.use_whisper_fallback,
    )
