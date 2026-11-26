# ── Build stage ────────────────────────────────────────────────────
FROM python:3.11-slim AS base

# System deps: ffmpeg, build essentials for faster-whisper, curl + unzip for Deno
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        ffmpeg \
        build-essential \
        curl \
        unzip \
    && rm -rf /var/lib/apt/lists/*

# Install Deno – required JS runtime for yt-dlp YouTube signature solving.
# Without Deno, yt-dlp silently drops 1080p+ formats or throws
# "Signature solving failed" errors.
RUN curl -fsSL https://deno.land/install.sh | DENO_INSTALL=/usr/local sh
ENV DENO_DIR=/tmp/deno

WORKDIR /app

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Create temp directory
RUN mkdir -p /tmp/yt-media-engine

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/v1/health')" || exit 1

# Run with uvicorn
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
