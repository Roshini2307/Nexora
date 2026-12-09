'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, CircleDot } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { apiFetch } from '@/lib/api';
import { cn, formatDateTime } from '@/lib/utils';
import type { NotificationRecord } from '@/types/nexora';

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<NotificationRecord[]>('/notifications'),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () =>
      apiFetch('/notifications/read-all', { method: 'PATCH' }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const visible =
    filter === 'unread'
      ? notifications.filter((n) => !n.readAt)
      : notifications;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-nexora-text">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-nexora-textSecondary">
            Task assignments, daily update reviews, mentions, and status alerts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded-full border border-blue-400/25 bg-[#040C24] p-1">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={cn(
                'rounded-full px-3.5 py-1 text-xs font-semibold transition',
                filter === 'all'
                  ? 'bg-nexora-blue text-white shadow-[0_0_16px_-4px_rgba(75,123,245,0.6)]'
                  : 'text-nexora-textSecondary hover:text-white',
              )}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={cn(
                'rounded-full px-3.5 py-1 text-xs font-semibold transition',
                filter === 'unread'
                  ? 'bg-nexora-blue text-white shadow-[0_0_16px_-4px_rgba(75,123,245,0.6)]'
                  : 'text-nexora-textSecondary hover:text-white',
              )}
            >
              Unread
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => markAllMutation.mutate()}
            disabled={markAllMutation.isPending}
          >
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-64" />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="You're all caught up"
          description="New assignments, daily update reviews, and mentions will appear here."
        />
      ) : (
        <div className="space-y-3">
          {visible.map((n) => {
            const isUnread = !n.readAt;
            return (
              <Card
                key={n.id}
                glass={isUnread}
                className={cn(
                  'p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition',
                  !isUnread && 'opacity-75',
                )}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <CircleDot
                    className={cn(
                      'h-4 w-4 shrink-0 mt-1',
                      isUnread ? 'text-nexora-brightBlue' : 'text-nexora-textMuted',
                    )}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-nexora-text">
                      {n.payload?.title ?? n.type}
                    </p>
                    <p className="mt-0.5 text-xs text-nexora-textSecondary">
                      {n.payload?.message}
                    </p>
                    <p className="mt-1 text-[11px] text-nexora-textMuted">
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {n.payload?.link && (
                    <Link
                      href={n.payload.link}
                      onClick={() => {
                        if (isUnread) markReadMutation.mutate(n.id);
                      }}
                    >
                      <Button variant="cyan" size="sm">
                        View Record
                      </Button>
                    </Link>
                  )}
                  {isUnread && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => markReadMutation.mutate(n.id)}
                    >
                      Mark Read
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
