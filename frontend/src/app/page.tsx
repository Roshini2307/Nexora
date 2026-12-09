'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { NexoraLogo } from '@/components/layout/nexora-logo';

export default function HomePage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;
    if (user) {
      router.replace('/dashboard');
    } else {
      router.replace('/login');
    }
  }, [user, isLoading, router]);

  return (
    <div className="min-h-screen bg-nexora-bg flex flex-col items-center justify-center gap-4">
      <NexoraLogo />
      <p className="text-xs text-nexora-textSecondary animate-pulse">
        Loading workspace...
      </p>
    </div>
  );
}
