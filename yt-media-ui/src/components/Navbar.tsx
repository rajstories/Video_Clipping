'use client';

import { Film } from 'lucide-react';

interface NavbarProps {
  status: 'online' | 'offline' | 'checking';
}

export default function Navbar({ status }: NavbarProps) {
  return (
    <nav className="sticky top-0 z-50 h-14 bg-white/80 backdrop-blur-md border-b border-[#E2E8F0]">
      <div className="max-w-6xl mx-auto px-6 h-full flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#0F172A] flex items-center justify-center">
            <Film className="w-4 h-4 text-white" />
          </div>
          <span className="font-semibold text-[#0F172A] text-sm tracking-tight">
            YT Media Engine
          </span>
        </div>

        {/* Status pill */}
        <div className="flex items-center gap-2 text-xs text-[#64748B]">
          <span
            className={`w-2 h-2 rounded-full ${
              status === 'online'
                ? 'bg-[#10B981]'
                : status === 'offline'
                  ? 'bg-[#EF4444]'
                  : 'bg-[#94A3B8] animate-pulse'
            }`}
          />
          <span>
            {status === 'online'
              ? 'Engine Online'
              : status === 'offline'
                ? 'Engine Offline'
                : 'Connecting…'}
          </span>
        </div>
      </div>
    </nav>
  );
}
