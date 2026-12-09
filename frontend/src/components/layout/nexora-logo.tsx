import React from 'react';
import { cn } from '@/lib/utils';

export function NexoraLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-3 select-none', className)}>
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#19409C] to-[#081538] border border-blue-400/40 shadow-[0_0_24px_-4px_rgba(59,130,246,0.55)]">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="nexoraBlueGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#7EB2FF" />
              <stop offset="100%" stopColor="#4B7BF5" />
            </linearGradient>
          </defs>
          <path
            d="M4 17.5V6.5L11.5 14L19.5 6V17.5"
            stroke="url(#nexoraBlueGrad)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="19.5" cy="6" r="2.2" fill="#2AD88B" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col">
          <span className="text-base font-bold tracking-tight text-white leading-none">
            Nexora
          </span>
          <span className="mt-1 text-[11px] font-medium text-nexora-brightBlue/90 leading-none">
            Work smarter. Move forward.
          </span>
        </div>
      )}
    </div>
  );
}
