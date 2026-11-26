"""Full video download and FFmpeg-based timeline slicing service."""

import asyncio
import logging
import re
import uuid
from pathlib import Path
from typing import Any

import yt_dlp

from app.core.config import settings
from app.core.exceptions import ClipValidationError, DownloadError

logger = logging.getLogger(__name__)


def _sanitize_filename(name: str) -> str:
    """Remove or replace characters unsafe for filenames."""
    name = re.sub(r'[\\/:*?"<>|]', "_", name)
    name = re.sub(r"\s+", "_", name).strip("_")
    return name[:200] if name else "download"


def _build_ydl_opts(**extra: Any) -> dict[str, Any]:
    """Common yt-dlp options with optional overrides."""
    opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
    }
    if settings.COOKIES_PATH:
        opts["cookiefile"] = settings.COOKIES_PATH
    if settings.PROXY_URL:
        opts["proxy"] = settings.PROXY_URL
    if settings.FORCE_IPV4:
        opts["source_address"] = "0.0.0.0"
    opts.update(extra)
    return opts


def _format_selector(resolution: str) -> str:
    """Return a yt-dlp format string for the requested resolution."""
    if resolution == "audio_only":
        return "bestaudio/best"
    height = resolution.replace("p", "")
    return f"bestvideo[height<={height}]+bestaudio/best[height<={height}]/best"


def _seconds_to_hms(seconds: int) -> str:
    """Convert integer seconds to HH:MM:SS."""
    h, remainder = divmod(seconds, 3600)
    m, s = divmod(remainder, 60)
    return f"{h:02d}:{m:02d}:{s:02d}"


# ---------------------------------------------------------------------------
# Full download (no clipping)
# ---------------------------------------------------------------------------

def _download_full_sync(url: str, resolution: str, output_path: Path) -> Path:
    """Download the full video at the requested resolution (blocking)."""
    fmt = _format_selector(resolution)
    ext = "m4a" if resolution == "audio_only" else "mp4"
    final_path = output_path.with_suffix(f".{ext}")
    opts = _build_ydl_opts(
        format=fmt,
        merge_output_format=ext if resolution != "audio_only" else None,
        outtmpl=str(output_path.with_suffix(f".%(ext)s")),
        postprocessors=[{
            "key": "FFmpegVideoConvertor",
            "preferedformat": ext,
        }] if resolution != "audio_only" else [],
    )
    # Remove None values
    opts = {k: v for k, v in opts.items() if v is not None}

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([url])
    except yt_dlp.utils.DownloadError as exc:
        raise DownloadError(f"yt-dlp download failed: {exc}") from exc

    # yt-dlp might produce a file with a slightly different name
    candidates = list(output_path.parent.glob(f"{output_path.stem}.*"))
    if candidates:
        return candidates[0]
    if final_path.exists():
        return final_path
    raise DownloadError("Downloaded file not found on disk.")


async def download_full(url: str, resolution: str, title: str) -> tuple[Path, str]:
    """Download the entire video and return (file_path, safe_filename)."""
    settings.TEMP_DIR.mkdir(parents=True, exist_ok=True)
    uid = uuid.uuid4().hex[:12]
    safe_title = _sanitize_filename(title)
    ext = "m4a" if resolution == "audio_only" else "mp4"
    output_path = settings.TEMP_DIR / f"{uid}_{safe_title}"
    result_path = await asyncio.to_thread(_download_full_sync, url, resolution, output_path)
    download_name = f"{safe_title}_{resolution}.{result_path.suffix.lstrip('.')}"
    return result_path, download_name


# ---------------------------------------------------------------------------
# Clip extraction via FFmpeg (HTTP range-request seeking)
# ---------------------------------------------------------------------------

def _get_stream_urls_sync(url: str, resolution: str) -> list[str]:
    """Use yt-dlp to get direct stream URLs (video + audio or audio-only)."""
    fmt = _format_selector(resolution)
    opts = _build_ydl_opts(
        format=fmt,
        skip_download=True,
    )
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
    except yt_dlp.utils.DownloadError as exc:
        raise DownloadError(f"Failed to extract stream URLs: {exc}") from exc

    if info is None:
        raise DownloadError("Could not extract video information.")

    urls: list[str] = []
    requested = info.get("requested_formats")
    if requested:
        for fmt_info in requested:
            stream_url = fmt_info.get("url")
            if stream_url:
                urls.append(stream_url)
    else:
        stream_url = info.get("url")
        if stream_url:
            urls.append(stream_url)

    if not urls:
        raise DownloadError("No stream URLs could be extracted.")
    return urls


async def download_clip(
    url: str,
    resolution: str,
    start_time: int,
    end_time: int,
    frame_accurate: bool,
    title: str,
    duration: int,
) -> tuple[Path, str]:
    """Extract a clip without downloading the full video.

    Uses yt-dlp to get direct stream URLs, then FFmpeg with ``-ss`` placed
    **before** ``-i`` for HTTP range-request seeking so only the requested
    segment is fetched from YouTube.
    """
    # Validate against video duration
    if end_time > duration:
        raise ClipValidationError(
            f"end_time ({end_time}s) exceeds video duration ({duration}s)."
        )
    if (end_time - start_time) > settings.MAX_CLIP_DURATION:
        raise ClipValidationError(
            f"Requested clip duration ({end_time - start_time}s) exceeds maximum "
            f"allowed ({settings.MAX_CLIP_DURATION}s)."
        )

    settings.TEMP_DIR.mkdir(parents=True, exist_ok=True)
    uid = uuid.uuid4().hex[:12]
    safe_title = _sanitize_filename(title)
    ext = "m4a" if resolution == "audio_only" else "mp4"
    output_file = settings.TEMP_DIR / f"{uid}_{safe_title}_clip.{ext}"

    # Get direct stream URLs
    stream_urls = await asyncio.to_thread(_get_stream_urls_sync, url, resolution)

    clip_duration = end_time - start_time
    ss_str = _seconds_to_hms(start_time)

    # Build FFmpeg command
    cmd: list[str] = ["ffmpeg", "-y"]

    # Add -ss BEFORE each -i for input seeking (HTTP range requests)
    for s_url in stream_urls:
        cmd.extend(["-ss", ss_str, "-i", s_url])

    cmd.extend(["-t", str(clip_duration)])

    # Map all inputs
    if len(stream_urls) == 2:
        cmd.extend(["-map", "0:v:0", "-map", "1:a:0"])
    elif resolution == "audio_only":
        cmd.extend(["-map", "0:a:0"])
    else:
        pass  # single stream, default mapping

    # Codec selection
    if frame_accurate:
        if resolution == "audio_only":
            cmd.extend(["-c:a", "aac", "-b:a", "192k"])
        else:
            cmd.extend(["-c:v", "libx264", "-preset", "fast", "-crf", "22",
                         "-c:a", "aac", "-b:a", "192k"])
    else:
        cmd.extend(["-c", "copy"])

    cmd.extend(["-movflags", "+faststart", str(output_file)])

    logger.info("Running FFmpeg clip extraction: %s", " ".join(cmd[:6]) + " ...")

    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    _, stderr = await proc.communicate()

    if proc.returncode != 0:
        err_msg = stderr.decode(errors="replace")[-500:]
        logger.error("FFmpeg failed (rc=%d): %s", proc.returncode, err_msg)
        raise DownloadError(f"FFmpeg clip extraction failed: {err_msg}")

    if not output_file.exists():
        raise DownloadError("Clipped file was not created.")

    download_name = (
        f"{safe_title}_{resolution}_{ss_str.replace(':', '')}-"
        f"{_seconds_to_hms(end_time).replace(':', '')}.{ext}"
    )
    return output_file, download_name
