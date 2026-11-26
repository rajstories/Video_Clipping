/**
 * Typed fetch wrappers for the yt-media-engine FastAPI backend.
 */

import type {
  HealthResponse,
  TranscriptRequest,
  TranscriptResponse,
  VideoDownloadRequest,
  VideoInfoResponse,
} from '@/types/media';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '') ||
  'http://localhost:8000';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body.error) msg = body.error;
    } catch {
      // ignore parse errors
    }
    throw new ApiError(msg, res.status);
  }
  return res.json() as Promise<T>;
}

/** GET /api/v1/health */
export async function checkHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/v1/health`, {
    cache: 'no-store',
  });
  return handleResponse<HealthResponse>(res);
}

/** POST /api/v1/video/info */
export async function getVideoInfo(url: string): Promise<VideoInfoResponse> {
  const res = await fetch(`${API_BASE}/api/v1/video/info`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  return handleResponse<VideoInfoResponse>(res);
}

/** POST /api/v1/transcript */
export async function getTranscript(
  request: TranscriptRequest,
): Promise<TranscriptResponse> {
  const res = await fetch(`${API_BASE}/api/v1/transcript`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  return handleResponse<TranscriptResponse>(res);
}

/**
 * POST /api/v1/video/download
 * Receives a binary blob and triggers a browser file download.
 */
export async function downloadVideo(
  request: VideoDownloadRequest,
  onProgress?: (phase: string) => void,
): Promise<void> {
  onProgress?.('Connecting to server…');

  const res = await fetch(`${API_BASE}/api/v1/video/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });

  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const body = await res.json();
      if (body.error) msg = body.error;
    } catch {
      // body may not be JSON on error
    }
    throw new ApiError(msg, res.status);
  }

  onProgress?.('Downloading file…');

  // Extract filename from Content-Disposition header
  let filename = 'download.mp4';
  const disposition = res.headers.get('Content-Disposition');
  if (disposition) {
    // Try filename*= (RFC 5987) first, then filename=
    const utf8Match = disposition.match(/filename\*=UTF-8''(.+)/i);
    const basicMatch = disposition.match(/filename="?([^";\n]+)"?/i);
    if (utf8Match) {
      filename = decodeURIComponent(utf8Match[1]);
    } else if (basicMatch) {
      filename = basicMatch[1].trim();
    }
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
