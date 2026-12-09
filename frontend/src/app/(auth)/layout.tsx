import React from 'react';
import { NexoraLogo } from '@/components/layout/nexora-logo';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen w-full overflow-hidden nexora-grid-bg flex flex-col justify-between">
      {/* Subtle FlowBuilder blue radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(65%_50%_at_55%_10%,rgba(37,99,235,0.22)_0%,rgba(9,22,54,0.12)_55%,transparent_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-32 left-1/2 h-96 w-[680px] -translate-x-1/2 rounded-full bg-nexora-blue/15 blur-[130px]"
      />

      <header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
        <NexoraLogo />
        <span className="hidden sm:inline-flex items-center rounded-full border border-blue-400/30 bg-[#0C2356]/65 px-3.5 py-1 text-xs font-medium text-blue-100 backdrop-blur-md">
          Unified Work &amp; Progress Platform
        </span>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8">
        {children}
      </main>

      <footer className="relative z-10 py-4 text-center text-xs text-nexora-textMuted">
        Nexora &bull; Work smarter. Move forward.
      </footer>
    </div>
  );
}
