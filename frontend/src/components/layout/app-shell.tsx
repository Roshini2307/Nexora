'use client';

import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { apiFetch } from '@/lib/api';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { useToast } from '@/hooks/use-toast';
import type { AuthUser, NotificationRecord } from '@/types/nexora';

export function AppShell({
  user,
  children,
}: {
  user: AuthUser;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      try {
        return await apiFetch<NotificationRecord[]>('/notifications');
      } catch {
        return [];
      }
    },
    staleTime: 15_000,
  });

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  useEffect(() => {
    const socketUrl =
      process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000';
    const socket = io(`${socketUrl}/realtime`, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    socket.on('notification:new', (payload: NotificationRecord) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      if (payload?.payload?.title) {
        toast({
          title: payload.payload.title,
          description: payload.payload.message,
          variant: 'info',
        });
      }
    });

    socket.on('workspace:refresh', () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['ai-monitoring'] });
    });

    return () => {
      socket.disconnect();
    };
  }, [queryClient, toast]);

  return (
    <div className="relative flex min-h-screen w-full nexora-grid-bg text-white overflow-x-hidden">
      {/* Subtle FlowBuilder blue radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-96 bg-[radial-gradient(65%_100%_at_60%_0%,rgba(37,99,235,0.18)_0%,transparent_100%)]"
      />

      <Sidebar
        user={user}
        unreadCount={unreadCount}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="relative z-10 flex flex-1 flex-col min-w-0">
        <Topbar
          user={user}
          unreadCount={unreadCount}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
