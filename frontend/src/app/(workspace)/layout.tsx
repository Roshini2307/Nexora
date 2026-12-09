'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { NexoraLogo } from '@/components/layout/nexora-logo';
import { useAuth } from '@/hooks/use-auth';

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen nexora-grid-bg flex flex-col items-center justify-center gap-4">
        <NexoraLogo />
        <div className="h-1.5 w-40 overflow-hidden rounded-full bg-blue-950/80 border border-blue-400/20">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-nexora-blue" />
        </div>
      </div>
    );
  }

  return <AppShell user={user}>{children}</AppShell>;
}
