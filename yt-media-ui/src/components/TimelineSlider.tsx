'use client';

import { useCallback } from 'react';
import { formatTime, parseTime, formatDuration, clamp } from '@/lib/time';
import { Timer } from 'lucide-react';

interface TimelineSliderProps {
  duration: number;
  mode: 'full' | 'clip';
  onModeChange: (mode: 'full' | 'clip') => void;
  startTime: number;
  endTime: number;
  onStartChange: (time: number) => void;
  onEndChange: (time: number) => void;
  frameAccurate: boolean;
  onFrameAccurateChange: (value: boolean) => void;
}

export default function TimelineSlider({
  duration,
  mode,
  onModeChange,
  startTime,
  endTime,
  onStartChange,
  onEndChange,
  frameAccurate,
  onFrameAccurateChange,
}: TimelineSliderProps) {
  const clipDuration = endTime - startTime;
  const startPct = duration > 0 ? (startTime / duration) * 100 : 0;
  const endPct = duration > 0 ? (endTime / duration) * 100 : 100;

  const handleStartSlider = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = clamp(parseInt(e.target.value, 10), 0, endTime - 1);
      onStartChange(v);
    },
    [endTime, onStartChange],
  );

  const handleEndSlider = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = clamp(parseInt(e.target.value, 10), startTime + 1, duration);
      onEndChange(v);
    },
    [startTime, duration, onEndChange],
  );

  const handleStartInput = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      const parsed = parseTime(e.target.value);
      const clamped = clamp(parsed, 0, endTime - 1);
      onStartChange(clamped);
    },
    [endTime, onStartChange],
  );

  const handleEndInput = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      const parsed = parseTime(e.target.value);
      const clamped = clamp(parsed, startTime + 1, duration);
      onEndChange(clamped);
    },
    [startTime, duration, onEndChange],
  );

  return (
    <div className="space-y-4">
      {/* Mode Switcher — segmented control */}
      <div className="bg-[#F8FAFC] rounded-lg p-1 flex">
        <button
          type="button"
          onClick={() => onModeChange('full')}
          className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all duration-150 ${
            mode === 'full'
              ? 'bg-white shadow-sm text-[#0F172A]'
              : 'text-[#64748B] hover:text-[#334155]'
          }`}
        >
          Full Video
        </button>
        <button
          type="button"
          onClick={() => onModeChange('clip')}
          className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all duration-150 ${
            mode === 'clip'
              ? 'bg-white shadow-sm text-[#0F172A]'
              : 'text-[#64748B] hover:text-[#334155]'
          }`}
        >
          Timeline Clip
        </button>
      </div>

      {/* Clip controls — shown only in clip mode */}
      {mode === 'clip' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Visual dual-thumb range slider */}
          <div className="relative pt-2 pb-1">
            {/* Track background */}
            <div className="relative h-1.5 bg-[#E2E8F0] rounded-full">
              {/* Active range highlight */}
              <div
                className="absolute h-full bg-[#4F46E5] rounded-full transition-all duration-75"
                style={{
                  left: `${startPct}%`,
                  width: `${endPct - startPct}%`,
                }}
              />
            </div>

            {/* Start thumb (native range input, invisible track) */}
            <input
              type="range"
              min={0}
              max={duration}
              value={startTime}
              onChange={handleStartSlider}
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
              style={{ pointerEvents: 'auto' }}
              aria-label="Clip start time"
            />

            {/* Visual start thumb */}
            <div
              className="absolute top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#4F46E5] border-[3px] border-white shadow-md pointer-events-none transition-all duration-75"
              style={{ left: `calc(${startPct}% - 10px)`, top: '10px' }}
            />

            {/* End thumb (native range input, invisible track) */}
            <input
              type="range"
              min={0}
              max={duration}
              value={endTime}
              onChange={handleEndSlider}
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
              style={{ pointerEvents: 'auto' }}
              aria-label="Clip end time"
            />

            {/* Visual end thumb */}
            <div
              className="absolute top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#4F46E5] border-[3px] border-white shadow-md pointer-events-none transition-all duration-75"
              style={{ left: `calc(${endPct}% - 10px)`, top: '10px' }}
            />
          </div>

          {/* Time inputs + duration badge */}
          <div className="flex items-center gap-3">
            {/* Start input */}
            <div className="flex-1">
              <label className="text-xs text-[#64748B] font-medium mb-1 block">
                Start
              </label>
              <input
                type="text"
                defaultValue={formatTime(startTime)}
                key={`start-${startTime}`}
                onBlur={handleStartInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                className="font-mono-time text-sm border border-[#E2E8F0] rounded-lg px-3 py-2 w-full text-center focus:border-[#4F46E5] focus:ring-2 focus:ring-[#EEF2FF] outline-none transition-all"
              />
            </div>

            {/* Duration badge */}
            <div className="flex items-center gap-1.5 mt-5 shrink-0">
              <div className="flex items-center gap-1.5 text-sm font-medium text-[#4F46E5] bg-[#EEF2FF] rounded-full px-3 py-1.5">
                <Timer className="w-3.5 h-3.5" />
                <span>{formatDuration(clipDuration)}</span>
              </div>
            </div>

            {/* End input */}
            <div className="flex-1">
              <label className="text-xs text-[#64748B] font-medium mb-1 block">
                End
              </label>
              <input
                type="text"
                defaultValue={formatTime(endTime)}
                key={`end-${endTime}`}
                onBlur={handleEndInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                className="font-mono-time text-sm border border-[#E2E8F0] rounded-lg px-3 py-2 w-full text-center focus:border-[#4F46E5] focus:ring-2 focus:ring-[#EEF2FF] outline-none transition-all"
              />
            </div>
          </div>

          {/* Frame-accurate toggle */}
          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="text-sm text-[#334155] font-medium">
                Frame-accurate cut
              </p>
              <p className="text-xs text-[#94A3B8]">
                Slower, re-encodes for precise cuts
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={frameAccurate}
              onClick={() => onFrameAccurateChange(!frameAccurate)}
              className={`relative w-9 h-5 rounded-full transition-colors duration-200 ${
                frameAccurate ? 'bg-[#4F46E5]' : 'bg-[#E2E8F0]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  frameAccurate ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
