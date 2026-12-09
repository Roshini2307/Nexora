import React from 'react';
import { cn } from '@/lib/utils';

export function ProgressBar({
  value,
  className,
  showLabel = false,
}: {
  value: number;
  className?: string;
  showLabel?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cn('flex items-center gap-2.5 w-full', className)}>
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-blue-950/80 border border-blue-400/15"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#2AD88B] via-[#34D399] to-[#6EE7B7] shadow-[0_0_12px_rgba(42,216,139,0.45)] transition-all duration-300"
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showLabel && (
        <span className="w-9 text-right text-xs font-semibold text-white tabular-nums">
          {clamped}%
        </span>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-[20px] bg-[#0B1B42]/60 border border-blue-400/15',
        className,
      )}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="nexora-surface flex flex-col items-center justify-center py-12 px-6 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-nexora-blue/15 border border-nexora-blue/35 text-nexora-brightBlue">
        {icon}
      </div>
      <h4 className="text-base font-semibold text-white">{title}</h4>
      <p className="mt-1 max-w-md text-sm text-nexora-textSecondary">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function UserAvatar({
  name,
  avatarUrl,
  size = 'md',
}: {
  name?: string | null;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const initials = (name ?? 'NX')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const sizeClass =
    size === 'sm'
      ? 'h-7 w-7 text-[11px]'
      : size === 'lg'
        ? 'h-11 w-11 text-sm'
        : 'h-8 w-8 text-xs';

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name ?? 'User avatar'}
        className={cn(
          'rounded-full object-cover border border-blue-300/40 shrink-0',
          sizeClass,
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#3B64F5] to-[#1D4ED8] border border-blue-300/40 font-semibold text-white shadow-[0_0_16px_-4px_rgba(59,130,246,0.5)]',
        sizeClass,
      )}
    >
      {initials}
    </div>
  );
}
