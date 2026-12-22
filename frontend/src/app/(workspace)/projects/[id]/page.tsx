'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArrowLeft,
  CalendarDays,
  Download,
  Flag,
  LayoutGrid,
  List,
  MessageSquare,
  Paperclip,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { CalendarGrid, type CalendarItem } from '@/components/calendar/calendar-grid';
import { CreateTaskModal } from '@/components/tasks/create-task-modal';
import { TaskBoard } from '@/components/tasks/task-board';
import { TaskListTable } from '@/components/tasks/task-list-table';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ProgressBar, Skeleton, UserAvatar } from '@/components/ui/feedback';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import {
  ProjectHealthBadge,
  ProjectStatusBadge,
} from '@/components/ui/status-badge';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { API_BASE, apiFetch, downloadWithAuth, ensureCsrfToken } from '@/lib/api';
import { cn, formatDate, formatDateTime } from '@/lib/utils';
import type {
  AttachmentRecord,
  CommentRecord,
  ProjectRecord,
  ProjectRole,
  ProjectStatus,
  TaskRecord,
  TaskStatus,
  UserSummary,
} from '@/types/nexora';

type TabKey = 'overview' | 'milestones' | 'board' | 'list' | 'calendar' | 'members';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const [tab, setTab] = useState<TabKey>('overview');
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [milestoneModalOpen, setMilestoneModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);

  const [msName, setMsName] = useState('');
  const [msDesc, setMsDesc] = useState('');
  const [msDueDate, setMsDueDate] = useState('');

  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStatus, setEditStatus] = useState<ProjectStatus>('ACTIVE');
  const [editDueDate, setEditDueDate] = useState('');

  const [addMemberUserId, setAddMemberUserId] = useState('');
  const [addMemberRole, setAddMemberRole] = useState<ProjectRole>('EDITOR');
  const [commentBody, setCommentBody] = useState('');

  const { data: project, isLoading } = useQuery({
    queryKey: ['project', id],
    queryFn: () => apiFetch<ProjectRecord>(`/projects/${id}`),
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ['tasks', 'project', id],
    queryFn: () => apiFetch<TaskRecord[]>(`/tasks?projectId=${id}`),
  });

  const { data: comments = [] } = useQuery({
    queryKey: ['comments', 'project', id],
    queryFn: () => apiFetch<CommentRecord[]>(`/projects/${id}/comments`),
  });

  const { data: workspaceUsers = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<UserSummary[]>('/users'),
    enabled: canManage,
  });

  const statusMutation = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: TaskStatus }) =>
      apiFetch(`/tasks/${taskId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', 'project', id] });
      queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
    onError: (err) => {
      toast({
        title: 'Status update blocked',
        description: err instanceof Error ? err.message : 'Unable to move task',
        variant: 'error',
      });
    },
  });

  const createMilestone = useMutation({
    mutationFn: () =>
      apiFetch(`/projects/${id}/milestones`, {
        method: 'POST',
        body: JSON.stringify({
          name: msName,
          description: msDesc || undefined,
          dueDate: msDueDate || undefined,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', id] });
      toast({ title: 'Milestone created', variant: 'success' });
      setMilestoneModalOpen(false);
      setMsName('');
      setMsDesc('');
      setMsDueDate('');
    },
    onError: (err) => {
      toast({
        title: 'Could not create milestone',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const updateProject = useMutation({
    mutationFn: () =>
      apiFetch(`/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          description: editDesc,
          status: editStatus,
          dueDate: editDueDate || null,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', id] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast({ title: 'Project updated', variant: 'success' });
      setEditModalOpen(false);
    },
    onError: (err) => {
      toast({
        title: 'Could not update project',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const archiveProject = useMutation({
    mutationFn: () => apiFetch(`/projects/${id}/archive`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast({ title: 'Project archived', variant: 'info' });
      router.push('/projects');
    },
    onError: (err) => {
      toast({
        title: 'Could not archive project',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/projects/${id}/members`, {
        method: 'POST',
        body: JSON.stringify({ userId: addMemberUserId, projectRole: addMemberRole }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', id] });
      setAddMemberUserId('');
      toast({ title: 'Project member updated', variant: 'success' });
    },
    onError: (err) => {
      toast({
        title: 'Could not update member',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch(`/projects/${id}/members/${userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', id] });
      toast({ title: 'Member removed', variant: 'info' });
    },
    onError: (err) => {
      toast({
        title: 'Could not remove member',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const commentMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/projects/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', 'project', id] });
      setCommentBody('');
    },
    onError: (err) => {
      toast({
        title: 'Could not post comment',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const calendarItems = useMemo<CalendarItem[]>(() => {
    const items: CalendarItem[] = [];
    for (const t of tasks) {
      if (t.dueDate) {
        items.push({
          id: t.id,
          title: t.title,
          date: t.dueDate,
          kind: 'TASK',
          href: `/tasks/${t.id}`,
          status: t.status,
        });
      }
    }
    for (const m of project?.milestones ?? []) {
      if (m.dueDate) {
        items.push({
          id: m.id,
          title: `Milestone: ${m.name}`,
          date: m.dueDate,
          kind: 'MILESTONE',
          href: `/projects/${id}`,
          status: m.status,
        });
      }
    }
    return items;
  }, [tasks, project?.milestones, id]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    form.append('projectId', id);
    try {
      const csrf = await ensureCsrfToken();
      const res = await fetch(`${API_BASE}/attachments/upload`, {
        method: 'POST',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
        body: form,
      });
      if (!res.ok) throw new Error('Upload failed');
      queryClient.invalidateQueries({ queryKey: ['project', id] });
      toast({ title: 'Attachment uploaded', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!project) {
    return (
      <EmptyState
        icon={<LayoutGrid className="h-6 w-6" />}
        title="Project not found"
        description="This project may have been archived or you lack access."
        action={
          <Link href="/projects">
            <Button variant="outline">Back to Projects</Button>
          </Link>
        }
      />
    );
  }

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    { key: 'milestones', label: 'Milestones', icon: <Flag className="h-3.5 w-3.5" /> },
    { key: 'board', label: 'Board', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    { key: 'list', label: 'List', icon: <List className="h-3.5 w-3.5" /> },
    { key: 'calendar', label: 'Calendar', icon: <CalendarDays className="h-3.5 w-3.5" /> },
    { key: 'members', label: 'Members', icon: <Users className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-nexora-textSecondary hover:text-nexora-brightBlue mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Projects
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-nexora-text">
              {project.name}
            </h1>
            <ProjectStatusBadge status={project.status} />
            <ProjectHealthBadge health={project.health} />
          </div>
          <p className="mt-1.5 max-w-2xl text-sm text-nexora-textSecondary">
            {project.description || 'No project description.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManage && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditName(project.name);
                  setEditDesc(project.description ?? '');
                  setEditStatus(project.status);
                  setEditDueDate(
                    project.dueDate ? project.dueDate.slice(0, 10) : '',
                  );
                  setEditModalOpen(true);
                }}
              >
                Edit Project
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMilestoneModalOpen(true)}
              >
                <Flag className="h-3.5 w-3.5" />
                Add Milestone
              </Button>
              <Button variant="primary" size="sm" onClick={() => setTaskModalOpen(true)}>
                <Plus className="h-4 w-4" />
                New Project Task
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-blue-400/15 pb-3">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition',
              tab === t.key
                ? 'bg-gradient-to-r from-[#1A47A8]/85 to-[#0D2866]/75 text-white border border-blue-400/45 shadow-[0_6px_18px_-6px_rgba(59,130,246,0.55)]'
                : 'text-nexora-textSecondary border border-transparent hover:bg-blue-500/10 hover:text-white',
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Card glass>
                <p className="text-xs text-nexora-textSecondary">Progress</p>
                <p className="mt-1 text-2xl font-bold text-nexora-brightBlue">
                  {project.progress}%
                </p>
              </Card>
              <Card>
                <p className="text-xs text-nexora-textSecondary">Total Tasks</p>
                <p className="mt-1 text-2xl font-bold text-nexora-text">
                  {project.stats?.totalTasks ?? 0}
                </p>
              </Card>
              <Card>
                <p className="text-xs text-nexora-textSecondary">Overdue</p>
                <p className="mt-1 text-2xl font-bold text-amber-300">
                  {project.stats?.overdueTasks ?? 0}
                </p>
              </Card>
              <Card>
                <p className="text-xs text-nexora-textSecondary">Blocked</p>
                <p className="mt-1 text-2xl font-bold text-rose-300">
                  {project.stats?.blockedTasks ?? 0}
                </p>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Milestone Progress</CardTitle>
                  <CardDescription>
                    Milestone completion is computed as the average progress of its active tasks.
                  </CardDescription>
                </div>
              </CardHeader>
              <div className="space-y-4">
                {(project.milestones ?? []).length === 0 ? (
                  <p className="text-xs text-nexora-textMuted">
                    No milestones created yet.
                  </p>
                ) : (
                  (project.milestones ?? []).map((m) => (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-blue-400/20 bg-[#050E26]/75 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-nexora-text">
                            {m.name}
                          </span>
                          <ProjectStatusBadge status={m.status} />
                        </div>
                        <span className="text-xs text-nexora-textMuted">
                          {m.completedTasks}/{m.totalTasks} tasks &bull; Due{' '}
                          {formatDate(m.dueDate)}
                        </span>
                      </div>
                      <ProgressBar value={m.computedProgress} showLabel />
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-nexora-brightBlue" />
                    Project Discussion
                  </CardTitle>
                </div>
              </CardHeader>
              <div className="space-y-3 mb-4 max-h-72 overflow-y-auto">
                {comments.length === 0 ? (
                  <p className="text-xs text-nexora-textMuted">
                    No project comments yet.
                  </p>
                ) : (
                  comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-2xl border border-blue-400/20 bg-[#050E26]/75 p-3"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-nexora-text">
                          {c.author.name}
                        </span>
                        <span className="text-nexora-textMuted">
                          {formatDateTime(c.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-nexora-textSecondary">{c.body}</p>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (commentBody.trim()) commentMutation.mutate();
                }}
                className="flex gap-2"
              >
                <Input
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Share an update or @mention a teammate..."
                />
                <Button type="submit" variant="cyan" disabled={commentMutation.isPending}>
                  Post
                </Button>
              </form>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Project Details</CardTitle>
              </CardHeader>
              <dl className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <dt className="text-nexora-textMuted">Manager</dt>
                  <dd className="flex items-center gap-2 font-medium text-nexora-text">
                    <UserAvatar
                      name={project.manager.name}
                      avatarUrl={project.manager.avatarUrl}
                      size="sm"
                    />
                    {project.manager.name}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-nexora-textMuted">Start Date</dt>
                  <dd className="text-nexora-text">{formatDate(project.startDate)}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-nexora-textMuted">Due Date</dt>
                  <dd className="text-nexora-text">{formatDate(project.dueDate)}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-nexora-textMuted">Members</dt>
                  <dd className="text-nexora-text">{project.members?.length ?? 0}</dd>
                </div>
              </dl>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Paperclip className="h-4 w-4 text-nexora-brightBlue" />
                  Project Files
                </CardTitle>
                <label className="cursor-pointer rounded-full border border-blue-400/40 bg-blue-500/15 px-3 py-1 text-xs font-semibold text-blue-100 hover:bg-blue-500/25">
                  Upload
                  <input type="file" className="hidden" onChange={handleFileUpload} />
                </label>
              </CardHeader>
              <div className="space-y-2">
                {((project as unknown as { attachments?: AttachmentRecord[] }).attachments ?? [])
                  .length === 0 ? (
                  <p className="text-xs text-nexora-textMuted">No project files uploaded.</p>
                ) : (
                  ((project as unknown as { attachments?: AttachmentRecord[] }).attachments ?? []).map(
                    (att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-blue-400/20 bg-[#050E26]/75 px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            downloadWithAuth(
                              `/attachments/${att.id}/download`,
                              att.filename,
                            ).catch((err) =>
                              toast({
                                title: 'Download failed',
                                description:
                                  err instanceof Error ? err.message : 'Error',
                                variant: 'error',
                              }),
                            )
                          }
                          className="flex items-center gap-2 truncate text-white hover:text-nexora-brightBlue text-left flex-1 min-w-0"
                        >
                          <Download className="h-3.5 w-3.5 shrink-0 text-nexora-brightBlue" />
                          <span className="truncate">{att.filename}</span>
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/attachments/${att.id}`, {
                                  method: 'DELETE',
                                });
                                queryClient.invalidateQueries({
                                  queryKey: ['project', id],
                                });
                                toast({ title: 'File deleted', variant: 'info' });
                              } catch (err) {
                                toast({
                                  title: 'Could not delete',
                                  description:
                                    err instanceof Error ? err.message : 'Error',
                                  variant: 'error',
                                });
                              }
                            }}
                            aria-label={`Delete ${att.filename}`}
                            className="text-nexora-textMuted hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ),
                  )
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'milestones' && (
        <div className="space-y-4">
          {(project.milestones ?? []).length === 0 ? (
            <EmptyState
              icon={<Flag className="h-6 w-6" />}
              title="No milestones yet"
              description="Break your project into measurable delivery milestones."
              action={
                canManage ? (
                  <Button variant="primary" onClick={() => setMilestoneModalOpen(true)}>
                    Add Milestone
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(project.milestones ?? []).map((m) => (
                <Card key={m.id}>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h3 className="text-base font-semibold text-nexora-text">
                        {m.name}
                      </h3>
                      <p className="text-xs text-nexora-textSecondary mt-1">
                        {m.description || 'No description'}
                      </p>
                    </div>
                    <ProjectStatusBadge status={m.status} />
                  </div>
                  <div className="mt-4">
                    <div className="flex justify-between text-xs text-nexora-textMuted mb-1.5">
                      <span>
                        {m.completedTasks}/{m.totalTasks} tasks complete
                      </span>
                      <span>Due {formatDate(m.dueDate)}</span>
                    </div>
                    <ProgressBar value={m.computedProgress} showLabel />
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'board' && (
        <TaskBoard
          tasks={tasks}
          onStatusChange={(taskId, status) =>
            statusMutation.mutate({ taskId, status })
          }
        />
      )}

      {tab === 'list' && (
        <TaskListTable
          tasks={tasks}
          showProjectColumn={false}
          onStatusChange={(taskId, status) =>
            statusMutation.mutate({ taskId, status })
          }
        />
      )}

      {tab === 'calendar' && <CalendarGrid items={calendarItems} />}

      {tab === 'members' && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Project Members</CardTitle>
              <CardDescription>
                Manage who can view or update tasks within this project.
              </CardDescription>
            </div>
          </CardHeader>

          {canManage && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (addMemberUserId) addMemberMutation.mutate();
              }}
              className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-blue-400/20 bg-[#050E26]/75 p-3"
            >
              <Select
                value={addMemberUserId}
                onChange={(e) => setAddMemberUserId(e.target.value)}
                className="flex-1 min-w-[200px]"
              >
                <option value="">Select workspace member...</option>
                {workspaceUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </Select>
              <Select
                value={addMemberRole}
                onChange={(e) => setAddMemberRole(e.target.value as ProjectRole)}
                className="w-36"
              >
                <option value="EDITOR">Editor</option>
                <option value="VIEWER">Viewer</option>
                <option value="OWNER">Owner</option>
              </Select>
              <Button type="submit" variant="cyan" disabled={!addMemberUserId}>
                <UserPlus className="h-4 w-4" />
                Add / Update
              </Button>
            </form>
          )}

          <div className="divide-y divide-white/[0.06]">
            {(project.members ?? []).map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between py-3 gap-3"
              >
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={m.user.name}
                    avatarUrl={m.user.avatarUrl}
                  />
                  <div>
                    <p className="text-sm font-semibold text-nexora-text">
                      {m.user.name}
                    </p>
                    <p className="text-xs text-nexora-textMuted">{m.user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-full border border-blue-400/35 bg-blue-500/15 px-2.5 py-0.5 text-xs font-medium text-blue-100">
                    {m.projectRole}
                  </span>
                  {canManage && m.userId !== project.managerId && (
                    <button
                      type="button"
                      onClick={() => removeMemberMutation.mutate(m.userId)}
                      aria-label={`Remove ${m.user.name}`}
                      className="rounded-lg p-1.5 text-nexora-textMuted hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <CreateTaskModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        defaultProjectId={id}
      />

      <Modal
        open={milestoneModalOpen}
        onClose={() => setMilestoneModalOpen(false)}
        title="Add Project Milestone"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMilestone.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Milestone Name *
            </label>
            <Input
              required
              value={msName}
              onChange={(e) => setMsName(e.target.value)}
              placeholder="e.g. Beta Rollout"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Description
            </label>
            <Textarea
              value={msDesc}
              onChange={(e) => setMsDesc(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Target Due Date
            </label>
            <Input
              type="date"
              value={msDueDate}
              onChange={(e) => setMsDueDate(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMilestoneModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={createMilestone.isPending}>
              Create Milestone
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Project"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateProject.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Project Name
            </label>
            <Input
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Description
            </label>
            <Textarea
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Status
              </label>
              <Select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as ProjectStatus)}
              >
                <option value="PLANNING">Planning</option>
                <option value="ACTIVE">Active</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="COMPLETED">Completed</option>
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Due Date
              </label>
              <Input
                type="date"
                value={editDueDate}
                onChange={(e) => setEditDueDate(e.target.value)}
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <Button
              variant="danger"
              size="sm"
              onClick={() => archiveProject.mutate()}
              disabled={archiveProject.isPending}
            >
              <Archive className="h-3.5 w-3.5" />
              Archive Project
            </Button>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setEditModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={updateProject.isPending}>
                Save Changes
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
