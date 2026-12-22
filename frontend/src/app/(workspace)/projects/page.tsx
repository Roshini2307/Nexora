'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, FolderKanban, Plus, Search, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ProgressBar, Skeleton, UserAvatar } from '@/components/ui/feedback';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { ProjectHealthBadge, ProjectStatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import type { ProjectRecord, ProjectStatus, UserSummary } from '@/types/nexora';

function ProjectsContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search') ?? '';
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const canCreate = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const [search, setSearch] = useState(urlSearch);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    setSearch(urlSearch);
  }, [urlSearch]);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [managerId, setManagerId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects', statusFilter, search],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter === 'ARCHIVED') params.set('includeArchived', 'true');
      const q = params.toString();
      return apiFetch<ProjectRecord[]>(`/projects${q ? `?${q}` : ''}`);
    },
  });

  const { data: members = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<UserSummary[]>('/users'),
    enabled: createOpen,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<ProjectRecord>('/projects', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description: description || undefined,
          managerId: managerId || undefined,
          startDate: startDate || undefined,
          dueDate: dueDate || undefined,
          memberIds: selectedMembers,
        }),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        title: 'Project created',
        description: `"${created.name}" is now active.`,
        variant: 'success',
      });
      setCreateOpen(false);
      setName('');
      setDescription('');
      setStartDate('');
      setDueDate('');
      setSelectedMembers([]);
    },
    onError: (err) => {
      toast({
        title: 'Could not create project',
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
            Projects
          </h1>
          <p className="mt-1 text-sm text-nexora-textSecondary">
            Organize milestones, project teams, deliverables, and execution health.
          </p>
        </div>

        {canCreate && (
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            className="pl-10"
          />
        </div>
        <Select
          aria-label="Filter projects by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-44"
        >
          <option value="">All Active Statuses</option>
          <option value="PLANNING">Planning</option>
          <option value="ACTIVE">Active</option>
          <option value="ON_HOLD">On Hold</option>
          <option value="COMPLETED">Completed</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title="No projects found"
          description={
            canCreate
              ? 'Create your first project to organize milestones and team tasks.'
              : 'No projects match your current filters or project memberships.'
          }
          action={
            canCreate ? (
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Create Project
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((project) => (
            <Link key={project.id} href={`/projects/${project.id}`} className="group">
              <Card className="h-full flex flex-col justify-between transition duration-150 group-hover:border-blue-400/50 group-hover:shadow-nexora-glow">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <ProjectStatusBadge status={project.status} />
                    <ProjectHealthBadge health={project.health} />
                  </div>

                  <h2 className="text-lg font-semibold text-white group-hover:text-nexora-brightBlue transition-colors">
                    {project.name}
                  </h2>
                  <p className="mt-1.5 text-xs text-nexora-textSecondary line-clamp-2">
                    {project.description || 'No description provided.'}
                  </p>
                </div>

                <div className="mt-5 space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-nexora-textMuted">Overall progress</span>
                      <span className="font-semibold text-nexora-brightBlue">
                        {project.stats?.completedTasks ?? 0}/{project.stats?.totalTasks ?? 0} tasks
                      </span>
                    </div>
                    <ProgressBar value={project.progress} showLabel />
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-blue-400/15 text-xs text-nexora-textSecondary">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserAvatar
                        name={project.manager.name}
                        avatarUrl={project.manager.avatarUrl}
                        size="sm"
                      />
                      <span className="truncate">{project.manager.name}</span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-nexora-textMuted">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {project._count?.members ?? 0}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDate(project.dueDate)}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Project"
        description="Set project ownership, target timeline, and initial team members."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (startDate && dueDate && dueDate < startDate) {
              toast({
                title: 'Invalid schedule',
                description: 'Project due date cannot precede start date.',
                variant: 'error',
              });
              return;
            }
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Project Name *
            </label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Q1 Platform Reliability"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Description
            </label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Goals, scope, and delivery expectations..."
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Project Manager
              </label>
              <Select
                value={managerId || user?.id || ''}
                onChange={(e) => setManagerId(e.target.value)}
              >
                {members
                  .filter((m) => m.role === 'ADMIN' || m.role === 'MANAGER')
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Start Date
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Due Date
            </label>
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Initial Members
            </label>
            <div className="max-h-36 overflow-y-auto rounded-xl border border-blue-400/20 bg-[#040C24]/85 p-2.5 space-y-1.5">
              {members.map((m) => (
                <label
                  key={m.id}
                  className="flex items-center gap-2.5 text-xs text-nexora-textSecondary cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedMembers.includes(m.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedMembers((prev) => [...prev, m.id]);
                      } else {
                        setSelectedMembers((prev) => prev.filter((id) => id !== m.id));
                      }
                    }}
                    className="rounded border-white/20 bg-nexora-bg accent-nexora-cyan"
                  />
                  <span>
                    {m.name} <span className="text-nexora-textMuted">({m.role})</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create Project'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72" />}>
      <ProjectsContent />
    </Suspense>
  );
}
