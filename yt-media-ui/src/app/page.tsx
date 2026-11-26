'use client';

import { useState, useEffect, useCallback } from 'react';
import type {
  VideoInfoResponse,
  TranscriptResponse,
} from '@/types/media';
import {
  checkHealth,
  getVideoInfo,
  getTranscript,
  downloadVideo,
  ApiError,
} from '@/lib/api';
import Navbar from '@/components/Navbar';
import UrlHeroInput from '@/components/UrlHeroInput';
import VideoPreviewCard from '@/components/VideoPreviewCard';
import TimelineSlider from '@/components/TimelineSlider';
import ResolutionPicker from '@/components/ResolutionPicker';
import TranscriptPanel from '@/components/TranscriptPanel';
import { Download, Loader2, ArrowLeft } from 'lucide-react';

// ── Toast ──────────────────────────────────────────────────────────
function Toast({
  message,
  type,
  onDismiss,
}: {
  message: string;
  type: 'success' | 'error';
  onDismiss: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 3000);
    return () => clearTimeout(t);
  }, [onDismiss]);

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 toast-enter">
      <div
        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium ${
          type === 'success'
            ? 'bg-[#10B981] text-white'
            : 'bg-[#EF4444] text-white'
        }`}
      >
        {message}
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────
export default function Home() {
  // Backend health
  const [healthStatus, setHealthStatus] = useState<
    'online' | 'offline' | 'checking'
  >('checking');

  // State 1 → State 2 transition
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  // Video info (State 2)
  const [videoInfo, setVideoInfo] = useState<VideoInfoResponse | null>(null);

  // Clip controls
  const [mode, setMode] = useState<'full' | 'clip'>('full');
  const [resolution, setResolution] = useState('720p');
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(30);
  const [frameAccurate, setFrameAccurate] = useState(false);

  // Download state
  const [downloading, setDownloading] = useState(false);
  const [downloadPhase, setDownloadPhase] = useState('');

  // Transcript
  const [transcript, setTranscript] = useState<TranscriptResponse | null>(null);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);

  // Toast
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error';
  } | null>(null);

  // ── Health check on mount ──────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    async function check() {
      try {
        await checkHealth();
        if (!cancelled) setHealthStatus('online');
      } catch {
        if (!cancelled) setHealthStatus('offline');
      }
    }
    check();
    const interval = setInterval(check, 30_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  // ── Analyze URL ────────────────────────────────────────────────
  const handleAnalyze = useCallback(async (url: string) => {
    setAnalyzing(true);
    setAnalyzeError(null);

    try {
      const info = await getVideoInfo(url);
      setVideoInfo(info);
      setCurrentUrl(url);

      // Set sensible defaults
      const defaultRes =
        info.formats.find((f) => f.label === '720p')?.label ||
        info.formats[0]?.label ||
        '720p';
      setResolution(defaultRes);
      setStartTime(0);
      setEndTime(Math.min(30, info.duration));
      setMode('full');
      setFrameAccurate(false);
      setTranscript(null);
      setTranscriptError(null);

      // Fetch transcript in parallel
      setTranscriptLoading(true);
      getTranscript({
        url,
        languages: ['en', 'hi'],
        use_whisper_fallback: true,
      })
        .then((t) => {
          setTranscript(t);
          setTranscriptLoading(false);
        })
        .catch((err) => {
          setTranscriptError(
            err instanceof ApiError
              ? err.message
              : 'Failed to load transcript.',
          );
          setTranscriptLoading(false);
        });
    } catch (err) {
      setAnalyzeError(
        err instanceof ApiError
          ? err.message
          : 'Failed to fetch video info. Is the backend running?',
      );
    } finally {
      setAnalyzing(false);
    }
  }, []);

  // ── Download ───────────────────────────────────────────────────
  const handleDownload = useCallback(async () => {
    if (!currentUrl) return;
    setDownloading(true);
    setDownloadPhase('Connecting…');

    try {
      await downloadVideo(
        {
          url: currentUrl,
          resolution,
          ...(mode === 'clip' ? { start_time: startTime, end_time: endTime, frame_accurate: frameAccurate } : {}),
        },
        setDownloadPhase,
      );
      setToast({ message: 'Download started!', type: 'success' });
    } catch (err) {
      setToast({
        message:
          err instanceof ApiError ? err.message : 'Download failed.',
        type: 'error',
      });
    } finally {
      setDownloading(false);
      setDownloadPhase('');
    }
  }, [currentUrl, resolution, mode, startTime, endTime, frameAccurate]);

  // ── Timestamp click from transcript ────────────────────────────
  const handleTimestampClick = useCallback(
    (seconds: number) => {
      setMode('clip');
      setStartTime(Math.floor(seconds));
      if (videoInfo) {
        setEndTime(Math.min(Math.floor(seconds) + 30, videoInfo.duration));
      }
      setToast({
        message: `Clip start set to ${formatTimeQuick(seconds)}`,
        type: 'success',
      });
    },
    [videoInfo],
  );

  // ── Go back to hero ────────────────────────────────────────────
  const handleBack = useCallback(() => {
    setCurrentUrl(null);
    setVideoInfo(null);
    setTranscript(null);
    setTranscriptError(null);
    setAnalyzeError(null);
  }, []);

  // Quick format helper (avoid import overhead in this file)
  function formatTimeQuick(s: number) {
    const sec = Math.round(s);
    const m = Math.floor(sec / 60);
    const ss = sec % 60;
    return `${m}:${String(ss).padStart(2, '0')}`;
  }

  const isStudio = videoInfo !== null;

  return (
    <>
      <Navbar status={healthStatus} />

      {/* ── State 1: Hero Entry ───────────────────────────────── */}
      {!isStudio && (
        <main>
          <UrlHeroInput onSubmit={handleAnalyze} isLoading={analyzing} />
          {analyzeError && (
            <div className="max-w-2xl mx-auto px-6 -mt-6">
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-[#EF4444] text-center">
                {analyzeError}
              </div>
            </div>
          )}
        </main>
      )}

      {/* ── State 2: Studio Workspace ─────────────────────────── */}
      {isStudio && (
        <main className="studio-enter max-w-6xl mx-auto px-6 py-6">
          {/* Back button */}
          <button
            type="button"
            onClick={handleBack}
            className="flex items-center gap-1.5 text-sm text-[#64748B] hover:text-[#0F172A] mb-4 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>New video</span>
          </button>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* ── Left Column (3/5 ≈ 60%) ────────────────────── */}
            <div className="lg:col-span-3 space-y-5">
              {/* Video preview */}
              <VideoPreviewCard
                videoId={videoInfo.video_id}
                title={videoInfo.title}
                duration={videoInfo.duration}
                thumbnail={videoInfo.thumbnail}
              />

              {/* Timeline controls */}
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <TimelineSlider
                  duration={videoInfo.duration}
                  mode={mode}
                  onModeChange={setMode}
                  startTime={startTime}
                  endTime={endTime}
                  onStartChange={setStartTime}
                  onEndChange={(t) =>
                    setEndTime(Math.min(t, videoInfo.duration))
                  }
                  frameAccurate={frameAccurate}
                  onFrameAccurateChange={setFrameAccurate}
                />
              </div>

              {/* Resolution picker */}
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <ResolutionPicker
                  formats={videoInfo.formats}
                  selected={resolution}
                  onSelect={setResolution}
                />
              </div>

              {/* Download CTA */}
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="w-full flex items-center justify-center gap-2.5 bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white rounded-xl px-6 py-3.5 font-medium text-base transition-colors"
              >
                {downloading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>{downloadPhase || 'Processing…'}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-5 h-5" />
                    <span>
                      {mode === 'clip'
                        ? 'Download Clip'
                        : 'Download Full Video'}
                    </span>
                  </>
                )}
              </button>
            </div>

            {/* ── Right Column (2/5 ≈ 40%) ───────────────────── */}
            <div className="lg:col-span-2 lg:h-[calc(100vh-8rem)] flex flex-col min-h-[400px]">
              <TranscriptPanel
                transcript={transcript}
                isLoading={transcriptLoading}
                error={transcriptError}
                onTimestampClick={handleTimestampClick}
              />
            </div>
          </div>
        </main>
      )}

      {/* Toast */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onDismiss={() => setToast(null)}
        />
      )}
    </>
  );
}
