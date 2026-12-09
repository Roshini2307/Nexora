'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Search, UserPlus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, Skeleton, UserAvatar } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { RoleBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api';
import type { UserSummary, WorkspaceRole } from '@/types/nexora';

export default function TeamPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const isAdmin = user?.role === 'ADMIN';
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>('EMPLOYEE');
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState<string | null>(null);

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['users', search, roleFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (roleFilter) params.set('role', roleFilter);
      const q = params.toString();
      return apiFetch<UserSummary[]>(`/users${q ? `?${q}` : ''}`);
    },
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ inviteUrl: string; inviteToken: string }>('/users/invite', {
        method: 'POST',
        body: JSON.stringify({
          email: inviteEmail,
          name: inviteName || undefined,
          role: inviteRole,
        }),
      }),
    onSuccess: (res) => {
      setGeneratedInviteUrl(
        `${window.location.origin}${res.inviteUrl}`,
      );
      toast({
        title: 'Invitation issued',
        description: 'Share the generated invite link with your teammate.',
        variant: 'success',
      });
    },
    onError: (err) => {
      toast({
        title: 'Invite failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const updateMemberMutation = useMutation({
    mutationFn: ({
      id,
      role,
      isActive,
    }: {
      id: string;
      role?: WorkspaceRole;
      isActive?: boolean;
    }) =>
      apiFetch(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role, isActive }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast({ title: 'Member updated', variant: 'success' });
    },
    onError: (err) => {
      toast({
        title: 'Update rejected',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-nexora-text">
            Team Directory
          </h1>
          <p className="mt-1 text-sm text-nexora-textSecondary">
            Workspace members, active roles, and live assignment workload.
          </p>
        </div>

        {isAdmin && (
          <Button
            variant="primary"
            onClick={() => {
              setGeneratedInviteUrl(null);
              setInviteEmail('');
              setInviteName('');
              setInviteOpen(true);
            }}
          >
            <UserPlus className="h-4 w-4" />
            Invite Member
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team members..."
            className="pl-10"
          />
        </div>
        <Select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="w-40"
        >
          <option value="">All Roles</option>
          <option value="ADMIN">Admin</option>
          <option value="MANAGER">Manager</option>
          <option value="EMPLOYEE">Employee</option>
        </Select>
      </div>

      {isLoading ? (
        <Skeleton className="h-72" />
      ) : members.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No team members match"
          description="Try clearing your search or role filter."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {members.map((m) => (
            <Card key={m.id} className="flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-nexora-text">
                      {m.name}
                    </h2>
                    <p className="truncate text-xs text-nexora-textSecondary">
                      {m.jobTitle ?? 'Team Member'}
                    </p>
                    <p className="truncate text-[11px] text-nexora-textMuted">
                      {m.email}
                    </p>
                  </div>
                </div>
                {m.role && <RoleBadge role={m.role} />}
              </div>

              {m.workload && (
                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-blue-400/20 bg-[#040C24]/80 p-3 text-center">
                  <div>
                    <p className="text-base font-bold text-nexora-brightBlue">
                      {m.workload.openTasks}
                    </p>
                    <p className="text-[11px] text-nexora-textMuted">Open</p>
                  </div>
                  <div>
                    <p className="text-base font-bold text-amber-300">
                      {m.workload.overdueTasks}
                    </p>
                    <p className="text-[11px] text-nexora-textMuted">Overdue</p>
                  </div>
                  <div>
                    <p className="text-base font-bold text-rose-300">
                      {m.workload.blockedTasks}
                    </p>
                    <p className="text-[11px] text-nexora-textMuted">Blocked</p>
                  </div>
                </div>
              )}

              {isAdmin && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-blue-400/15">
                  <Select
                    aria-label={`Role for ${m.name}`}
                    value={m.role ?? 'EMPLOYEE'}
                    onChange={(e) =>
                      updateMemberMutation.mutate({
                        id: m.id,
                        role: e.target.value as WorkspaceRole,
                      })
                    }
                    className="h-8 w-32 text-xs"
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="MANAGER">Manager</option>
                    <option value="EMPLOYEE">Employee</option>
                  </Select>

                  <Button
                    variant={m.isActive ? 'outline' : 'cyan'}
                    size="sm"
                    disabled={m.id === user?.id}
                    onClick={() =>
                      updateMemberMutation.mutate({
                        id: m.id,
                        isActive: !m.isActive,
                      })
                    }
                  >
                    {m.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Workspace Member"
        description="Generate a secure invitation link with assigned workspace role."
      >
        {generatedInviteUrl ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-blue-400/35 bg-[#0D265C]/65 p-4 text-xs">
              <p className="font-semibold text-white mb-2">
                Invitation link ready:
              </p>
              <code className="block break-all font-mono text-nexora-brightBlue">
                {generatedInviteUrl}
              </code>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="cyan"
                onClick={() => {
                  navigator.clipboard.writeText(generatedInviteUrl);
                  toast({ title: 'Invite link copied', variant: 'success' });
                }}
              >
                <Copy className="h-4 w-4" />
                Copy Link
              </Button>
              <Button variant="ghost" onClick={() => setInviteOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              inviteMutation.mutate();
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Email Address *
              </label>
              <Input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="teammate@company.com"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Full Name (optional)
              </label>
              <Input
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Taylor Lin"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Workspace Role
              </label>
              <Select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as WorkspaceRole)}
              >
                <option value="EMPLOYEE">Employee</option>
                <option value="MANAGER">Manager</option>
                <option value="ADMIN">Admin</option>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={inviteMutation.isPending}
              >
                {inviteMutation.isPending ? 'Generating...' : 'Send Invitation'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
