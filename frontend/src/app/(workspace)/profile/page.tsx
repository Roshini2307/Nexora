'use client';

import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { KeyRound, Save, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UserAvatar } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { RoleBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api';

export default function ProfilePage() {
  const { user, refetchUser } = useAuth();
  const { toast } = useToast();

  const [name, setName] = useState(user?.name ?? '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name);
      setJobTitle(user.jobTitle ?? '');
      setAvatarUrl(user.avatarUrl ?? '');
    }
  }, [user]);

  const profileMutation = useMutation({
    mutationFn: () =>
      apiFetch('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          jobTitle,
          avatarUrl: avatarUrl || undefined,
        }),
      }),
    onSuccess: async () => {
      await refetchUser();
      toast({ title: 'Profile updated', variant: 'success' });
    },
    onError: (err) => {
      toast({
        title: 'Profile update failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () =>
      apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      toast({ title: 'Password updated', variant: 'success' });
    },
    onError: (err) => {
      toast({
        title: 'Could not change password',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <UserAvatar name={user?.name} avatarUrl={user?.avatarUrl} size="lg" />
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-white">
                {user?.name}
              </h1>
              {user && <RoleBadge role={user.role} />}
            </div>
            <p className="mt-1 text-sm text-nexora-textSecondary">
              {user?.email} &bull; {user?.workspaceName}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <User className="h-4 w-4 text-nexora-brightBlue" />
                My Account Details
              </CardTitle>
              <CardDescription>
                Manage your display name, role title, and avatar
              </CardDescription>
            </div>
          </CardHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              profileMutation.mutate();
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Full Name
              </label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Job Title
              </label>
              <Input
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. Senior Engineer"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Avatar URL (optional)
              </label>
              <Input
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              disabled={profileMutation.isPending}
            >
              <Save className="h-4 w-4" />
              Save Profile
            </Button>
          </form>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-nexora-brightBlue" />
                Account Security
              </CardTitle>
              <CardDescription>
                Update your password and revoke active sessions on other devices
              </CardDescription>
            </div>
          </CardHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              passwordMutation.mutate();
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Current Password
              </label>
              <Input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                New Password (min 8 chars)
              </label>
              <Input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              variant="cyan"
              disabled={passwordMutation.isPending}
            >
              Update Password
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
