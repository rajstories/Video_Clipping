"""Application configuration loaded from environment variables."""

from pathlib import Path
from typing import Optional

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings sourced from environment variables / .env file."""

    # Temporary directory for in-flight downloads & clips
    TEMP_DIR: Path = Path("/tmp/yt-media-engine")

    # Optional: path to a Netscape-format cookies.txt for authenticated extraction
    COOKIES_PATH: Optional[str] = None

    # Optional: HTTP/SOCKS proxy URL forwarded to yt-dlp
    PROXY_URL: Optional[str] = None

    # Force IPv4 – recommended on VPS/datacenter deployments where YouTube
    # aggressively throttles or blocks datacenter IPv6 ranges.
    FORCE_IPV4: bool = False

    # faster-whisper model size (tiny, base, small, medium, large-v3)
    WHISPER_MODEL: str = "base"

    # Whisper compute type (int8, float16, float32)
    WHISPER_COMPUTE_TYPE: str = "int8"

    # Maximum clip duration in seconds (guard against abuse)
    MAX_CLIP_DURATION: int = 3600

    # Orphan file cleanup threshold in seconds
    CLEANUP_AGE_SECONDS: int = 900  # 15 minutes

    # Server configuration
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()
