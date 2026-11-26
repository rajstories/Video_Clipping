"""YouTube metadata and format extraction using yt-dlp."""

import asyncio
import logging
from typing import Any

import yt_dlp

from app.core.config import settings
from app.core.exceptions import InvalidURLError, VideoNotFoundError
from app.schemas.media import FormatOption, VideoInfoResponse

logger = logging.getLogger(__name__)


def _build_ydl_opts() -> dict[str, Any]:
    """Build the common yt-dlp option dict, including proxy/cookies when configured."""
    opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
    }
    if settings.COOKIES_PATH:
        opts["cookiefile"] = settings.COOKIES_PATH
    if settings.PROXY_URL:
        opts["proxy"] = settings.PROXY_URL
    if settings.FORCE_IPV4:
        opts["source_address"] = "0.0.0.0"
    return opts


def _extract_info_sync(url: str) -> dict[str, Any]:
    """Synchronous wrapper around yt-dlp extract_info (download=False)."""
    opts = _build_ydl_opts()
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
    except yt_dlp.utils.DownloadError as exc:
        msg = str(exc).lower()
        if "not a valid url" in msg or "unsupported url" in msg:
            raise InvalidURLError(str(exc)) from exc
        raise VideoNotFoundError(str(exc)) from exc
    if info is None:
        raise VideoNotFoundError()
    return info


def _deduplicate_formats(info: dict[str, Any]) -> list[FormatOption]:
    """Parse yt-dlp format list into a deduplicated, sorted list of clean options."""
    seen: dict[str, FormatOption] = {}
    for fmt in info.get("formats", []):
        height = fmt.get("height")
        vcodec = fmt.get("vcodec", "none")
        acodec = fmt.get("acodec", "none")
        format_id = fmt.get("format_id", "")
        ext = fmt.get("ext", "mp4")
        filesize = fmt.get("filesize") or fmt.get("filesize_approx")
        format_note = fmt.get("format_note", "")

        # Determine label
        if vcodec == "none" and acodec != "none":
            label = "audio_only"
        elif height:
            label = f"{height}p"
        else:
            continue  # skip storyboard / unknown formats

        # Keep the best (largest filesize) entry per label
        if label not in seen or (filesize and (seen[label].filesize_approx or 0) < filesize):
            seen[label] = FormatOption(
                format_id=format_id,
                label=label,
                ext=ext,
                filesize_approx=filesize,
                note=format_note or None,
            )

    # Sort: highest resolution first, audio_only last
    def sort_key(opt: FormatOption) -> tuple[int, str]:
        if opt.label == "audio_only":
            return (0, opt.label)
        try:
            return (int(opt.label.replace("p", "")), opt.label)
        except ValueError:
            return (0, opt.label)

    return sorted(seen.values(), key=sort_key, reverse=True)


async def get_video_info(url: str) -> VideoInfoResponse:
    """Fetch video metadata and available formats without downloading.

    Runs yt-dlp in a thread pool to avoid blocking the event loop.
    """
    logger.info("Fetching video info for: %s", url)
    info = await asyncio.to_thread(_extract_info_sync, url)

    formats = _deduplicate_formats(info)
    return VideoInfoResponse(
        video_id=info.get("id", ""),
        title=info.get("title", "Unknown"),
        duration=int(info.get("duration", 0)),
        thumbnail=info.get("thumbnail"),
        formats=formats,
    )
