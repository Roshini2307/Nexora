'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Flag, FolderKanban, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface CalendarItem {
  id: string;
  title: string;
  date: string;
  kind: 'TASK' | 'MILESTONE' | 'PROJECT';
  href: string;
  status?: string;
  isIndependent?: boolean;
}

function isoDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function CalendarGrid({ items }: { items: CalendarItem[] }) {
  const [view, setView] = useState<'month' | 'week'>('month');
  const [cursor, setCursor] = useState(() => new Date());

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of items) {
      if (!item.date) continue;
      const d = new Date(item.date);
      if (Number.isNaN(d.getTime())) continue;
      const key = isoDateKey(d);
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [items]);

  const cells = useMemo(() => {
    if (view === 'week') {
      const start = new Date(cursor);
      start.setDate(cursor.getDate() - cursor.getDay());
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return { date: d, inCurrentMonth: true };
      });
    }

    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);

    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return { date: d, inCurrentMonth: d.getMonth() === month };
    });
  }, [cursor, view]);

  const todayKey = isoDateKey(new Date());

  function navigate(dir: -1 | 1) {
    const next = new Date(cursor);
    if (view === 'week') {
      next.setDate(next.getDate() + dir * 7);
    } else {
      next.setMonth(next.getMonth() + dir);
    }
    setCursor(next);
  }

  return (
    <div className="nexora-surface p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(-1)}
            aria-label="Previous period"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCursor(new Date())}
          >
            Today
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(1)}
            aria-label="Next period"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <h3 className="ml-2 text-base font-semibold text-white">
            {cursor.toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
            })}
          </h3>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-blue-400/25 bg-[#040C24] p-1">
          <button
            type="button"
            onClick={() => setView('month')}
            className={cn(
              'rounded-full px-3.5 py-1 text-xs font-semibold transition',
              view === 'month'
                ? 'bg-nexora-blue text-white shadow-[0_0_16px_-4px_rgba(75,123,245,0.6)]'
                : 'text-nexora-textSecondary hover:text-white',
            )}
          >
            Month
          </button>
          <button
            type="button"
            onClick={() => setView('week')}
            className={cn(
              'rounded-full px-3.5 py-1 text-xs font-semibold transition',
              view === 'week'
                ? 'bg-nexora-blue text-white shadow-[0_0_16px_-4px_rgba(75,123,245,0.6)]'
                : 'text-nexora-textSecondary hover:text-white',
            )}
          >
            Week
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-2xl border border-blue-400/20 bg-blue-400/15">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div
            key={d}
            className="bg-[#050E26] px-2 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-nexora-textMuted"
          >
            {d}
          </div>
        ))}

        {cells.map(({ date, inCurrentMonth }) => {
          const key = isoDateKey(date);
          const dayItems = itemsByDay.get(key) ?? [];
          const isToday = key === todayKey;

          return (
            <div
              key={key}
              className={cn(
                'min-h-[96px] sm:min-h-[112px] bg-[#030A1E]/95 p-1.5 sm:p-2 flex flex-col gap-1',
                !inCurrentMonth && 'opacity-45',
                isToday && 'bg-[#0D2863]/65',
              )}
            >
              <span
                className={cn(
                  'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold',
                  isToday
                    ? 'bg-nexora-blue text-white shadow-[0_0_12px_rgba(75,123,245,0.65)]'
                    : 'text-nexora-textSecondary',
                )}
              >
                {date.getDate()}
              </span>

              <div className="flex flex-col gap-1 overflow-y-auto max-h-24">
                {dayItems.map((item) => (
                  <Link
                    key={`${item.kind}-${item.id}`}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[11px] font-medium truncate transition hover:brightness-110',
                      item.kind === 'MILESTONE'
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                        : item.kind === 'PROJECT'
                          ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                          : item.isIndependent
                            ? 'bg-indigo-500/20 border-indigo-400/35 text-indigo-200'
                            : 'bg-blue-500/20 border-blue-400/35 text-blue-100',
                    )}
                  >
                    {item.kind === 'MILESTONE' ? (
                      <Flag className="h-2.5 w-2.5 shrink-0" />
                    ) : item.isIndependent ? (
                      <Layers className="h-2.5 w-2.5 shrink-0" />
                    ) : (
                      <FolderKanban className="h-2.5 w-2.5 shrink-0" />
                    )}
                    <span className="truncate">{item.title}</span>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
