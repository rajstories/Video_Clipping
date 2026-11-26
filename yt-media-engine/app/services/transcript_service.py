"""Two-tier transcript extraction service.

Tier 1: YouTube native captions via youtube-transcript-api (instant, zero CPU).
Tier 2: Local faster-whisper transcription (fallback for videos without captions).
"""

import asyncio
import logging
import uuid
from pathlib import Path
from typing import Any

import yt_dlp
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api._errors import (
    NoTranscriptFound,
    TranscriptsDisabled,
    VideoUnavailable,
)

from app.core.config import settings
from app.core.exceptions import TranscriptError, VideoNotFoundError
from app.schemas.media import TranscriptResponse, TranscriptSegment

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Tier 1 – YouTube native captions
# ---------------------------------------------------------------------------

def _fetch_youtube_captions_sync(
    video_id: str, languages: list[str]
) -> tuple[list[dict[str, Any]], str]:
    """Fetch captions from YouTube (blocking). Returns (segments, language)."""
    ytt_api = YouTubeTranscriptApi()
    transcript = ytt_api.fetch(video_id, languages=languages)
    segments = [
        {"text": snippet.text, "start": snippet.start, "duration": snippet.duration}
        for snippet in transcript
    ]
    # Determine which language was actually returned
    lang = languages[0] if languages else "en"
    return segments, lang


async def _fetch_youtube_captions(
    video_id: str, languages: list[str]
) -> TranscriptResponse:
    """Tier 1: fetch YouTube captions in a thread pool."""
    segments, lang = await asyncio.to_thread(
        _fetch_youtube_captions_sync, video_id, languages
    )
    transcript_segments = [
        TranscriptSegment(text=s["text"], start=s["start"], duration=s["duration"])
        for s in segments
    ]
    full_text = " ".join(s["text"] for s in segments)
    return TranscriptResponse(
        video_id=video_id,
        source="youtube_captions",
        language=lang,
        segments=transcript_segments,
        full_text=full_text,
    )


# ---------------------------------------------------------------------------
# Tier 2 – faster-whisper local transcription
# ---------------------------------------------------------------------------

def _download_audio_sync(url: str) -> Path:
    """Download audio-only stream for whisper transcription (blocking)."""
    settings.TEMP_DIR.mkdir(parents=True, exist_ok=True)
    uid = uuid.uuid4().hex[:12]
    output_template = str(settings.TEMP_DIR / f"{uid}_whisper_audio.%(ext)s")
    opts: dict[str, Any] = {
        "format": "bestaudio/best",
        "outtmpl": output_template,
        "quiet": True,
        "no_warnings": True,
        "postprocessors": [{
            "key": "FFmpegExtractAudio",
            "preferredcodec": "mp3",
            "preferredquality": "128",
        }],
    }
    if settings.COOKIES_PATH:
        opts["cookiefile"] = settings.COOKIES_PATH
    if settings.PROXY_URL:
        opts["proxy"] = settings.PROXY_URL
    if settings.FORCE_IPV4:
        opts["source_address"] = "0.0.0.0"

    with yt_dlp.YoutubeDL(opts) as ydl:
        ydl.download([url])

    # Find the downloaded file
    candidates = list(settings.TEMP_DIR.glob(f"{uid}_whisper_audio.*"))
    if not candidates:
        raise TranscriptError("Audio file for whisper transcription was not created.")
    return candidates[0]


def _transcribe_with_whisper_sync(audio_path: Path) -> list[dict[str, Any]]:
    """Run faster-whisper transcription on an audio file (blocking, CPU-bound)."""
    # Lazy import so the model isn't loaded unless needed
    from faster_whisper import WhisperModel

    logger.info(
        "Loading faster-whisper model '%s' (compute_type=%s)",
        settings.WHISPER_MODEL,
        settings.WHISPER_COMPUTE_TYPE,
    )
    model = WhisperModel(
        settings.WHISPER_MODEL,
        device="cpu",
        compute_type=settings.WHISPER_COMPUTE_TYPE,
    )
    segments_iter, _info = model.transcribe(str(audio_path), beam_size=5)
    segments = [
        {
            "text": seg.text.strip(),
            "start": round(seg.start, 3),
            "duration": round(seg.end - seg.start, 3),
        }
        for seg in segments_iter
    ]
    return segments


async def _transcribe_whisper(
    url: str, video_id: str
) -> TranscriptResponse:
    """Tier 2: download audio and transcribe with faster-whisper."""
    audio_path: Path | None = None
    try:
        audio_path = await asyncio.to_thread(_download_audio_sync, url)
        segments = await asyncio.to_thread(_transcribe_with_whisper_sync, audio_path)
    finally:
        if audio_path and audio_path.exists():
            audio_path.unlink(missing_ok=True)
            logger.info("Cleaned up whisper audio file: %s", audio_path)

    transcript_segments = [
        TranscriptSegment(text=s["text"], start=s["start"], duration=s["duration"])
        for s in segments
    ]
    full_text = " ".join(s["text"] for s in segments)
    return TranscriptResponse(
        video_id=video_id,
        source="faster_whisper",
        language="auto",
        segments=transcript_segments,
        full_text=full_text,
    )


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

async def get_transcript(
    url: str, video_id: str, languages: list[str], use_whisper_fallback: bool
) -> TranscriptResponse:
    """Extract transcript using the 2-tier fallback strategy.

    Args:
        url: Full YouTube URL (needed for Tier 2 audio download).
        video_id: Extracted YouTube video ID.
        languages: Preferred subtitle languages.
        use_whisper_fallback: Whether to attempt faster-whisper if captions are unavailable.

    Returns:
        TranscriptResponse with timestamped segments and source indicator.
    """
    # Tier 1: YouTube native captions
    try:
        logger.info("Tier 1: Attempting YouTube captions for %s", video_id)
        return await _fetch_youtube_captions(video_id, languages)
    except (TranscriptsDisabled, NoTranscriptFound, VideoUnavailable) as exc:
        logger.warning("Tier 1 failed for %s: %s", video_id, exc)
        if not use_whisper_fallback:
            raise TranscriptError(
                f"No YouTube captions available and whisper fallback is disabled: {exc}"
            ) from exc
    except Exception as exc:
        logger.warning("Tier 1 unexpected error for %s: %s", video_id, exc)
        if not use_whisper_fallback:
            raise TranscriptError(
                f"Caption extraction failed and whisper fallback is disabled: {exc}"
            ) from exc

    # Tier 2: faster-whisper fallback
    logger.info("Tier 2: Falling back to faster-whisper for %s", video_id)
    try:
        return await _transcribe_whisper(url, video_id)
    except TranscriptError:
        raise
    except Exception as exc:
        logger.exception("Tier 2 (faster-whisper) failed for %s", video_id)
        raise TranscriptError(f"Whisper transcription failed: {exc}") from exc
