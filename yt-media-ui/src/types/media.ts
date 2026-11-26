export interface FormatOption {
  format_id: string;
  label: string;
  ext: string;
  filesize_approx: number | null;
  note: string | null;
}

export interface VideoInfoResponse {
  video_id: string;
  title: string;
  duration: number;
  thumbnail: string | null;
  formats: FormatOption[];
}

export interface TranscriptSegment {
  text: string;
  start: number;
  duration: number;
}

export interface TranscriptResponse {
  video_id: string;
  source: string;
  language: string;
  segments: TranscriptSegment[];
  full_text: string;
}

export interface HealthResponse {
  status: string;
  ffmpeg_available: boolean;
  deno_available: boolean;
  deno_version: string | null;
  version: string;
}

export interface VideoDownloadRequest {
  url: string;
  resolution: string;
  start_time?: number;
  end_time?: number;
  frame_accurate?: boolean;
}

export interface TranscriptRequest {
  url: string;
  languages: string[];
  use_whisper_fallback: boolean;
}
