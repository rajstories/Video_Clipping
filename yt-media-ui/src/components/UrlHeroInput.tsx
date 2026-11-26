'use client';

import { useState } from 'react';
import {
  Link,
  ClipboardPaste,
  Sparkles,
  Loader2,
  Scissors,
  MessageSquareText,
  Film,
} from 'lucide-react';

interface UrlHeroInputProps {
  onSubmit: (url: string) => void;
  isLoading: boolean;
}

const YOUTUBE_HOSTS = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
];

function isYouTubeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return YOUTUBE_HOSTS.some((h) => parsed.hostname === h);
  } catch {
    return false;
  }
}

const features = [
  { icon: Scissors, label: 'Smart Timeline Slicing' },
  { icon: MessageSquareText, label: 'Zero-Wait Transcripts' },
  { icon: Film, label: 'Up to 1080p MP4' },
];

export default function UrlHeroInput({ onSubmit, isLoading }: UrlHeroInputProps) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit() {
    const trimmed = url.trim();
    if (!trimmed) {
      setError('Please paste a YouTube URL.');
      return;
    }
    if (!isYouTubeUrl(trimmed)) {
      setError('That doesn\u2019t look like a YouTube URL. Try a youtube.com or youtu.be link.');
      return;
    }
    setError(null);
    onSubmit(trimmed);
  }

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      setUrl(text);
      setError(null);
    } catch {
      // Clipboard API may be blocked
    }
  }

  return (
    <div className="flex flex-col items-center px-6 pt-24 pb-16 md:pt-32 md:pb-24">
      {/* Headline */}
      <h1
        className="text-4xl md:text-5xl font-bold tracking-tight text-[#0F172A] text-center max-w-2xl leading-[1.15]"
        style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
      >
        Clip, Download &amp; Transcribe YouTube&nbsp;Videos.
      </h1>

      {/* Subtext */}
      <p className="text-lg text-[#64748B] mt-4 max-w-xl mx-auto text-center leading-relaxed">
        Paste a link to extract exact timelines, resolutions, and instant
        transcripts.
      </p>

      {/* Input bar */}
      <div className="mt-10 w-full max-w-2xl">
        <div
          className={`flex items-center gap-2 bg-white rounded-2xl border px-4 py-2 shadow-sm transition-all duration-200 ${
            error
              ? 'border-[#EF4444] ring-2 ring-red-50'
              : 'border-[#E2E8F0] hover:border-[#CBD5E1] focus-within:border-[#4F46E5] focus-within:ring-2 focus-within:ring-[#EEF2FF]'
          }`}
        >
          <Link className="w-5 h-5 text-[#94A3B8] shrink-0" />

          <input
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isLoading) handleSubmit();
            }}
            placeholder="Paste a YouTube URL…"
            className="flex-1 bg-transparent outline-none text-[#0F172A] text-base placeholder:text-[#94A3B8] min-w-0 py-1"
            disabled={isLoading}
          />

          <button
            type="button"
            onClick={handlePaste}
            className="p-2 rounded-lg text-[#94A3B8] hover:text-[#64748B] hover:bg-[#F8FAFC] transition-colors"
            title="Paste from clipboard"
          >
            <ClipboardPaste className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isLoading}
            className="flex items-center gap-2 bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white rounded-xl px-5 py-2.5 font-medium text-sm transition-colors shrink-0"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{isLoading ? 'Analyzing…' : 'Analyze'}</span>
          </button>
        </div>

        {/* Error message */}
        {error && (
          <p className="mt-2 text-sm text-[#EF4444] text-center">{error}</p>
        )}
      </div>

      {/* Feature pills */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {features.map(({ icon: Icon, label }) => (
          <div
            key={label}
            className="flex items-center gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-full px-4 py-2 text-sm text-[#64748B]"
          >
            <Icon className="w-3.5 h-3.5 text-[#94A3B8]" />
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
