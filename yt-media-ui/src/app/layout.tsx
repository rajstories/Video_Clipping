import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'YT Media Engine — Clip, Download & Transcribe',
  description:
    'Extract exact timelines, download any resolution, and generate instant transcripts from YouTube videos.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white">{children}</body>
    </html>
  );
}
