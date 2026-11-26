"""Pydantic v2 request / response models for the media API."""

import re
from typing import Optional
from urllib.parse import urlparse, parse_qs

from pydantic import BaseModel, Field, field_validator, model_validator


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_YOUTUBE_HOSTS = {
    "www.youtube.com",
    "youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
}


def _validate_youtube_url(url: str) -> str:
    """Ensure *url* points to a recognized YouTube domain."""
    parsed = urlparse(url)
    host = parsed.hostname or ""
    if host not in _YOUTUBE_HOSTS:
        raise ValueError(
            f"URL host '{host}' is not a recognized YouTube domain. "
            f"Allowed: {', '.join(sorted(_YOUTUBE_HOSTS))}"
        )
    return url


def _parse_time(value: int | str | None) -> Optional[int]:
    """Accept seconds (int) or HH:MM:SS / MM:SS string and return total seconds."""
    if value is None:
        return None
    if isinstance(value, int):
        if value < 0:
            raise ValueError("Time values must be non-negative.")
        return value
    if isinstance(value, str):
        parts = value.strip().split(":")
        try:
            nums = [int(p) for p in parts]
        except ValueError:
            raise ValueError(f"Cannot parse time string '{value}'. Expected HH:MM:SS or MM:SS.")
        if len(nums) == 3:
            return nums[0] * 3600 + nums[1] * 60 + nums[2]
        if len(nums) == 2:
            return nums[0] * 60 + nums[1]
        if len(nums) == 1:
            return nums[0]
        raise ValueError(f"Cannot parse time string '{value}'.")
    raise TypeError(f"Unsupported type for time: {type(value)}")


def extract_video_id(url: str) -> str:
    """Extract the 11-character YouTube video ID from a URL."""
    parsed = urlparse(url)
    if parsed.hostname == "youtu.be":
        return parsed.path.lstrip("/").split("/")[0]
    qs = parse_qs(parsed.query)
    vid = qs.get("v", [None])[0]
    if vid:
        return vid
    # /embed/VIDEO_ID or /v/VIDEO_ID
    match = re.search(r"/(embed|v)/([^/?&]+)", parsed.path)
    if match:
        return match.group(2)
    raise ValueError(f"Cannot extract video ID from URL: {url}")


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class VideoInfoRequest(BaseModel):
    """Body for POST /api/v1/video/info."""
    url: str

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        return _validate_youtube_url(v)


class VideoDownloadRequest(BaseModel):
    """Body for POST /api/v1/video/download."""
    url: str
    resolution: str = Field(
        default="720p",
        description="Desired resolution label, e.g. '1080p', '720p', '480p', '360p', 'audio_only'.",
    )
    start_time: Optional[int | str] = Field(
        default=None,
        description="Clip start in seconds or HH:MM:SS.",
    )
    end_time: Optional[int | str] = Field(
        default=None,
        description="Clip end in seconds or HH:MM:SS.",
    )
    frame_accurate: bool = Field(
        default=False,
        description="If True, re-encode with libx264/aac for frame-accurate cuts. "
                    "If False (default), use fast stream-copy.",
    )

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        return _validate_youtube_url(v)

    @field_validator("start_time", "end_time", mode="before")
    @classmethod
    def parse_time_fields(cls, v: int | str | None) -> Optional[int]:
        return _parse_time(v)

    @model_validator(mode="after")
    def validate_time_range(self) -> "VideoDownloadRequest":
        if self.start_time is not None and self.end_time is not None:
            if self.end_time <= self.start_time:
                raise ValueError("end_time must be greater than start_time.")
        if self.start_time is not None and self.end_time is None:
            raise ValueError("end_time is required when start_time is provided.")
        if self.start_time is None and self.end_time is not None:
            raise ValueError("start_time is required when end_time is provided.")
        return self


class TranscriptRequest(BaseModel):
    """Body for POST /api/v1/transcript."""
    url: str
    languages: list[str] = Field(
        default=["en"],
        description="Ordered list of preferred language codes.",
    )
    use_whisper_fallback: bool = Field(
        default=True,
        description="If True, fall back to local faster-whisper when YouTube captions are unavailable.",
    )

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        return _validate_youtube_url(v)


# ---------------------------------------------------------------------------
# Response models
# ---------------------------------------------------------------------------

class FormatOption(BaseModel):
    """One available download resolution / format."""
    format_id: str
    label: str  # e.g. "1080p", "720p", "audio_only"
    ext: str
    filesize_approx: Optional[int] = None  # bytes
    note: Optional[str] = None


class VideoInfoResponse(BaseModel):
    """Response for POST /api/v1/video/info."""
    video_id: str
    title: str
    duration: int  # seconds
    thumbnail: Optional[str] = None
    formats: list[FormatOption]


class TranscriptSegment(BaseModel):
    """One timestamped segment of a transcript."""
    text: str
    start: float
    duration: float


class TranscriptResponse(BaseModel):
    """Response for POST /api/v1/transcript."""
    video_id: str
    source: str  # "youtube_captions" | "faster_whisper"
    language: str
    segments: list[TranscriptSegment]
    full_text: str


class HealthResponse(BaseModel):
    """Response for GET /api/v1/health."""
    status: str
    ffmpeg_available: bool
    deno_available: bool = False
    deno_version: Optional[str] = None
    version: str = "1.0.0"
