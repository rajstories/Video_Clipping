'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import type { TranscriptResponse } from '@/types/media';
import { formatTime } from '@/lib/time';
import {
  Search,
  Copy,
  Check,
  Download,
  Captions,
  Wand2,
  AlertCircle,
  FileText,
} from 'lucide-react';

interface TranscriptPanelProps {
  transcript: TranscriptResponse | null;
  isLoading: boolean;
  error: string | null;
  onTimestampClick: (seconds: number) => void;
}

export default function TranscriptPanel({
  transcript,
  isLoading,
  error,
  onTimestampClick,
}: TranscriptPanelProps) {
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  // Track elapsed time during loading for the whisper hint
  useEffect(() => {
    if (!isLoading) {
      setElapsed(0);
      return;
    }
    const start = Date.now();
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [isLoading]);

  // Filter segments by search query
  const filteredSegments = useMemo(() => {
    if (!transcript) return [];
    if (!search.trim()) return transcript.segments;
    const q = search.toLowerCase();
    return transcript.segments.filter((seg) =>
      seg.text.toLowerCase().includes(q),
    );
  }, [transcript, search]);

  const handleCopyAll = useCallback(async () => {
    if (!transcript) return;
    try {
      await navigator.clipboard.writeText(transcript.full_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API blocked
    }
  }, [transcript]);

  const handleDownloadTxt = useCallback(() => {
    if (!transcript) return;
    const blob = new Blob([transcript.full_text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcript_${transcript.video_id}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [transcript]);

  // Highlight search matches in text
  function highlightText(text: string): React.ReactNode {
    if (!search.trim()) return text;
    const q = search.trim();
    const regex = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) =>
      regex.test(part) ? (
        <mark key={i} className="bg-[#FEF3C7] rounded px-0.5">
          {part}
        </mark>
      ) : (
        part
      ),
    );
  }

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-[#E2E8F0] space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-lg text-[#0F172A]">Transcript</h3>
          {transcript && (
            <div
              className={`flex items-center gap-1.5 text-xs rounded-full px-2.5 py-1 ${
                transcript.source === 'faster_whisper'
                  ? 'bg-[#EEF2FF] border border-[#C7D2FE] text-[#4F46E5]'
                  : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B]'
              }`}
            >
              {transcript.source === 'faster_whisper' ? (
                <Wand2 className="w-3 h-3" />
              ) : (
                <Captions className="w-3 h-3" />
              )}
              <span>
                {transcript.source === 'faster_whisper'
                  ? 'Whisper AI'
                  : 'YouTube Captions'}
              </span>
            </div>
          )}
        </div>

        {/* Actions row */}
        {transcript && (
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search transcript…"
                className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-8 pr-3 py-1.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#EEF2FF] transition-all"
              />
            </div>
            <button
              type="button"
              onClick={handleCopyAll}
              className="flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#0F172A] border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-lg px-2.5 py-1.5 transition-colors"
              title="Copy full transcript"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#10B981]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#0F172A] border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-lg px-2.5 py-1.5 transition-colors"
              title="Download as .txt"
            >
              <Download className="w-3.5 h-3.5" />
              <span>.txt</span>
            </button>
          </div>
        )}
      </div>

      {/* Content area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar min-h-0">
        {/* Loading skeleton */}
        {isLoading && (
          <div className="p-4 space-y-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="w-14 h-5 rounded skeleton-shimmer shrink-0" />
                <div
                  className="h-5 rounded skeleton-shimmer"
                  style={{ width: `${60 + Math.random() * 30}%` }}
                />
              </div>
            ))}
            <p className="text-xs text-[#94A3B8] text-center pt-2">
              {elapsed > 5
                ? 'Transcribing audio with local AI… this may take a moment.'
                : 'Fetching transcript…'}
            </p>
          </div>
        )}

        {/* Error state */}
        {!isLoading && error && (
          <div className="p-6 flex flex-col items-center gap-2 text-center">
            <AlertCircle className="w-8 h-8 text-[#EF4444]" />
            <p className="text-sm text-[#EF4444]">{error}</p>
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !error && !transcript && (
          <div className="p-6 flex flex-col items-center gap-2 text-center">
            <FileText className="w-8 h-8 text-[#CBD5E1]" />
            <p className="text-sm text-[#94A3B8]">
              Transcript will appear here once a video is loaded.
            </p>
          </div>
        )}

        {/* Segments list */}
        {!isLoading && transcript && (
          <div className="divide-y divide-[#F1F5F9]">
            {filteredSegments.length === 0 && search.trim() && (
              <div className="p-6 text-center">
                <p className="text-sm text-[#94A3B8]">
                  No segments match &ldquo;{search}&rdquo;
                </p>
              </div>
            )}
            {filteredSegments.map((seg, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onTimestampClick(seg.start)}
                className="w-full text-left flex items-start gap-3 px-4 py-2.5 hover:bg-[#F8FAFC] transition-colors group"
              >
                <span className="font-mono-time text-xs text-[#4F46E5] bg-[#EEF2FF] group-hover:bg-[#4F46E5] group-hover:text-white rounded px-1.5 py-0.5 transition-colors shrink-0 mt-0.5">
                  {formatTime(seg.start)}
                </span>
                <span className="text-sm text-[#334155] leading-relaxed">
                  {highlightText(seg.text)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
