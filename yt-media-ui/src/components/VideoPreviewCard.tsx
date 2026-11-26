'use client';

import { formatTime } from '@/lib/time';
import { Clock } from 'lucide-react';

interface VideoPreviewCardProps {
  videoId: string;
  title: string;
  duration: number;
  thumbnail: string | null;
}

export default function VideoPreviewCard({
  videoId,
  title,
  duration,
}: VideoPreviewCardProps) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] overflow-hidden bg-white">
      {/* YouTube iframe embed */}
      <div className="aspect-video bg-black">
        <iframe
          src={`https://www.youtube.com/embed/${videoId}`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="w-full h-full"
        />
      </div>

      {/* Info bar */}
      <div className="p-4 flex items-start justify-between gap-3">
        <h2 className="font-semibold text-[#0F172A] text-base leading-snug line-clamp-2">
          {title}
        </h2>
        <div className="flex items-center gap-1.5 shrink-0 font-mono-time text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-2 py-1 text-[#64748B]">
          <Clock className="w-3 h-3" />
          <span>{formatTime(duration)}</span>
        </div>
      </div>
    </div>
  );
}
