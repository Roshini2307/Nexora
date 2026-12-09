'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, SlidersHorizontal, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api';

export default function SettingsPage() {
  const { user, refetchUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const isOrgAdmin = user?.role === 'ADMIN';

  const [workspaceName, setWorkspaceName] = useState(user?.workspaceName ?? '');
  const [emailDigests, setEmailDigests] = useState(
    Boolean(user?.preferences?.emailDigests ?? true),
  );
  const [compactMode, setCompactMode] = useState(
    Boolean(user?.preferences?.compactMode ?? false),
  );

  useEffect(() => {
    if (user) {
      setWorkspaceName(user.workspaceName);
      setEmailDigests(Boolean(user.preferences?.emailDigests ?? true));
      setCompactMode(Boolean(user.preferences?.compactMode ?? false));
    }
  }, [user]);

  const { data: workspace } = useQuery({
    queryKey: ['workspace', 'current'],
    queryFn: () =>
      apiFetch<{ id: string; name: string; slug: string }>('/workspaces/current'),
  });

  const preferencesMutation = useMutation({
    mutationFn: () =>
      apiFetch('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          preferences: { emailDigests, compactMode },
        }),
      }),
    onSuccess: async () => {
      await refetchUser();
      toast({ title: 'Preferences saved', variant: 'success' });
    },
  });

  const workspaceMutation = useMutation({
    mutationFn: () =>
      apiFetch('/workspaces/current', {
        method: 'PATCH',
        body: JSON.stringify({ name: workspaceName }),
      }),
    onSuccess: async () => {
      await refetchUser();
      queryClient.invalidateQueries({ queryKey: ['workspace', 'current'] });
      toast({ title: 'Workspace settings saved', variant: 'success' });
    },
    onError: (err) => {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-nexora-textSecondary">
          Configure workspace administration, notification preferences, and display behavior.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-nexora-brightBlue" />
              Workspace Preferences
            </CardTitle>
            <CardDescription>
              Customize notification digests and layout density
            </CardDescription>
          </div>
        </CardHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            preferencesMutation.mutate();
          }}
          className="space-y-4"
        >
          <label className="flex items-center justify-between gap-4 rounded-xl border border-blue-400/20 bg-[#040C24]/80 p-3.5 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">
                Activity &amp; Due-Date Digests
              </p>
              <p className="text-xs text-nexora-textSecondary">
                Receive summaries for assignments, mentions, and upcoming deadlines
              </p>
            </div>
            <input
              type="checkbox"
              checked={emailDigests}
              onChange={(e) => setEmailDigests(e.target.checked)}
              className="h-4 w-4 accent-nexora-blue"
            />
          </label>

          <label className="flex items-center justify-between gap-4 rounded-xl border border-blue-400/20 bg-[#040C24]/80 p-3.5 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">Compact Table Density</p>
              <p className="text-xs text-nexora-textSecondary">
                Show tighter row spacing in task and report views
              </p>
            </div>
            <input
              type="checkbox"
              checked={compactMode}
              onChange={(e) => setCompactMode(e.target.checked)}
              className="h-4 w-4 accent-nexora-blue"
            />
          </label>

          <Button
            type="submit"
            variant="primary"
            disabled={preferencesMutation.isPending}
          >
            Save Preferences
          </Button>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-nexora-brightBlue" />
              Organization Administration
            </CardTitle>
            <CardDescription>
              Organization identifier:{' '}
              <span className="font-mono text-white">{workspace?.slug}</span>
            </CardDescription>
          </div>
          {isOrgAdmin && (
            <Link href="/team">
              <Button variant="outline" size="sm">
                <Users className="h-4 w-4" />
                Manage Users &amp; Roles
              </Button>
            </Link>
          )}
        </CardHeader>

        {isOrgAdmin ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              workspaceMutation.mutate();
            }}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="flex-1 min-w-[240px]">
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Workspace Name
              </label>
              <Input
                required
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              disabled={workspaceMutation.isPending}
            >
              Save Workspace
            </Button>
          </form>
        ) : (
          <p className="text-xs text-nexora-textSecondary">
            Organization name, user invitations, and role assignments are managed by workspace Administrators.
          </p>
        )}
      </Card>
    </div>
  );
}
