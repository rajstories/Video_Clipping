# YT Media Engine

A zero-cost, production-ready **FastAPI** backend for YouTube video metadata extraction, full/clip downloads, and transcript generation.

## Features

- **Video Info** – Fetch metadata & available resolutions without downloading.
- **Full Download** – Download any resolution with video+audio merged into `.mp4`.
- **Timeline Clipping** – Extract a clip by time range **without downloading the full video** (HTTP range-request seeking via FFmpeg).
- **Transcript Extraction** – 2-tier fallback:
  - **Tier 1:** YouTube native captions (instant, zero CPU).
  - **Tier 2:** Local `faster-whisper` transcription (CPU `int8` quantized).

## Tech Stack

| Layer | Tool |
|---|---|
| Framework | FastAPI + Uvicorn |
| Media Extraction | yt-dlp + FFmpeg |
| Transcripts (Tier 1) | youtube-transcript-api |
| Transcripts (Tier 2) | faster-whisper |
| Config | pydantic-settings |
| Container | Docker |

## Quick Start

### Prerequisites

- Python 3.11+
- FFmpeg installed (`brew install ffmpeg` / `apt install ffmpeg`)
- **Deno** JS runtime (required by yt-dlp for YouTube signature solving — without it, 1080p+ formats silently disappear):
  ```bash
  curl -fsSL https://deno.land/install.sh | sh
  # Verify: yt-dlp -v 2>&1 | grep 'JS runtimes'
  # Should show: JS runtimes: deno-...
  ```

### Local Setup

```bash
cd yt-media-engine
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Copy and edit environment config
cp .env.example .env

# Run the server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Docker

```bash
docker build -t yt-media-engine .
docker run -p 8000:8000 --env-file .env yt-media-engine
```

## API Endpoints

### 1. Health Check

```bash
curl http://localhost:8000/api/v1/health
```

**Response:**
```json
{
  "status": "healthy",
  "ffmpeg_available": true,
  "deno_available": true,
  "deno_version": "deno 2.1.4",
  "version": "1.0.0"
}
```

> **Status values:** `healthy` (FFmpeg + Deno), `degraded` (FFmpeg only — 1080p+ may fail), `unhealthy` (FFmpeg missing).

### 2. Video Info

```bash
curl -X POST http://localhost:8000/api/v1/video/info \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"}'
```

**Response:**
```json
{
  "video_id": "dQw4w9WgXcQ",
  "title": "Rick Astley - Never Gonna Give You Up",
  "duration": 212,
  "thumbnail": "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
  "formats": [
    {"format_id": "137", "label": "1080p", "ext": "mp4", "filesize_approx": 50000000},
    {"format_id": "136", "label": "720p", "ext": "mp4", "filesize_approx": 25000000},
    {"format_id": "140", "label": "audio_only", "ext": "m4a", "filesize_approx": 3400000}
  ]
}
```

### 3. Full Video Download

```bash
curl -X POST http://localhost:8000/api/v1/video/download \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "resolution": "720p"}' \
  -o video.mp4
```

### 4. Timeline Clip (Smart – No Full Download)

```bash
# Extract seconds 30 to 60 at 1080p (stream-copy, fast)
curl -X POST http://localhost:8000/api/v1/video/download \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "resolution": "1080p",
    "start_time": 30,
    "end_time": 60
  }' \
  -o clip.mp4

# Frame-accurate cut with re-encoding
curl -X POST http://localhost:8000/api/v1/video/download \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "resolution": "1080p",
    "start_time": "00:01:15",
    "end_time": "00:02:30",
    "frame_accurate": true
  }' \
  -o clip_accurate.mp4
```

### 5. Transcript Extraction

```bash
curl -X POST http://localhost:8000/api/v1/transcript \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "languages": ["en"],
    "use_whisper_fallback": true
  }'
```

**Response:**
```json
{
  "video_id": "dQw4w9WgXcQ",
  "source": "youtube_captions",
  "language": "en",
  "segments": [
    {"text": "We're no strangers to love", "start": 18.0, "duration": 2.5},
    {"text": "You know the rules and so do I", "start": 20.5, "duration": 2.8}
  ],
  "full_text": "We're no strangers to love You know the rules and so do I ..."
}
```

## Configuration

All settings are loaded from environment variables or a `.env` file:

| Variable | Default | Description |
|---|---|---|
| `TEMP_DIR` | `/tmp/yt-media-engine` | Working directory for temp files |
| `COOKIES_PATH` | `None` | Path to Netscape cookies.txt |
| `PROXY_URL` | `None` | HTTP/SOCKS proxy for yt-dlp |
| `FORCE_IPV4` | `false` | Bind to IPv4 only — **enable on VPS** |
| `WHISPER_MODEL` | `base` | faster-whisper model size |
| `WHISPER_COMPUTE_TYPE` | `int8` | Quantization type |
| `MAX_CLIP_DURATION` | `3600` | Max clip length (seconds) |
| `CLEANUP_AGE_SECONDS` | `900` | Orphan file TTL (seconds) |

## Architecture

```
Client → FastAPI (async)
            │
            ├─ /video/info     → yt-dlp (metadata only, no download)
            ├─ /video/download → yt-dlp + FFmpeg (full or clip)
            └─ /transcript     → youtube-transcript-api (Tier 1)
                                  └─ faster-whisper (Tier 2 fallback)
```

## VPS Deployment Notes

1. **Deno is baked into the Docker image** — the Dockerfile installs it automatically.
2. **Force IPv4** on datacenter/VPS hosts where YouTube aggressively blocks IPv6:
   ```bash
   # In .env
   FORCE_IPV4=true
   ```
   This passes `source_address: "0.0.0.0"` to yt-dlp, forcing all connections over IPv4.
3. **Verify after deploy:**
   ```bash
   # Health check — confirm deno_available: true
   curl http://your-vps:8000/api/v1/health

   # Clip smoke-test — should finish in seconds, not minutes
   curl -X POST http://your-vps:8000/api/v1/video/download \
     -H 'Content-Type: application/json' \
     -d '{"url":"https://www.youtube.com/watch?v=dQw4w9WgXcQ","resolution":"720p","start_time":10,"end_time":25}' \
     -o test_clip.mp4
   ```

## License

MIT
