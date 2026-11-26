'use client';

import type { FormatOption } from '@/types/media';
import { formatFileSize } from '@/lib/time';
import { Music } from 'lucide-react';

interface ResolutionPickerProps {
  formats: FormatOption[];
  selected: string;
  onSelect: (label: string) => void;
}

export default function ResolutionPicker({
  formats,
  selected,
  onSelect,
}: ResolutionPickerProps) {
  // Sort: highest res first, audio_only last
  const sorted = [...formats].sort((a, b) => {
    if (a.label === 'audio_only') return 1;
    if (b.label === 'audio_only') return -1;
    const aH = parseInt(a.label) || 0;
    const bH = parseInt(b.label) || 0;
    return bH - aH;
  });

  return (
    <div>
      <label className="text-sm font-medium text-[#64748B] mb-2 block">
        Resolution
      </label>
      <div className="flex flex-wrap gap-2">
        {sorted.map((fmt) => {
          const isActive = selected === fmt.label;
          const isAudio = fmt.label === 'audio_only';

          return (
            <button
              key={fmt.format_id}
              type="button"
              onClick={() => onSelect(fmt.label)}
              className={`flex flex-col items-center rounded-xl border px-4 py-2.5 transition-all duration-150 min-w-[80px] ${
                isActive
                  ? 'bg-[#EEF2FF] border-[#4F46E5] text-[#4F46E5] ring-1 ring-[#4F46E5]/20'
                  : 'bg-white border-[#E2E8F0] text-[#0F172A] hover:border-[#CBD5E1]'
              }`}
            >
              <span className="text-sm font-medium flex items-center gap-1.5">
                {isAudio && <Music className="w-3.5 h-3.5" />}
                {isAudio ? 'Audio' : fmt.label}
              </span>
              <span
                className={`font-mono-time text-xs mt-0.5 ${
                  isActive ? 'text-[#4F46E5]/70' : 'text-[#94A3B8]'
                }`}
              >
                {formatFileSize(fmt.filesize_approx)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
