'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FolderKanban,
  GitBranch,
  History,
  Layers,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ProgressBar, Skeleton, UserAvatar } from '@/components/ui/feedback';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import {
  ReviewStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from '@/components/ui/status-badge';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { API_BASE, apiFetch, downloadWithAuth, ensureCsrfToken } from '@/lib/api';
import { cn, formatDate, formatDateTime } from '@/lib/utils';
import type {
  ActivityLogRecord,
  DailyUpdateReviewStatus,
  DailyWorkUpdateRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UserSummary,
} from '@/types/nexora';

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [depTargetId, setDepTargetId] = useState('');

  // Daily update form
  const [updateDate, setUpdateDate] = useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);
  const [workCompleted, setWorkCompleted] = useState('');
  const [remainingWork, setRemainingWork] = useState('');
  const [blockers, setBlockers] = useState('');
  const [correctingId, setCorrectingId] = useState<string | null>(null);

  // Manager review modal
  const [reviewTarget, setReviewTarget] = useState<DailyWorkUpdateRecord | null>(null);
  const [reviewStatus, setReviewStatus] = useState<DailyUpdateReviewStatus>('ACKNOWLEDGED');
  const [reviewNote, setReviewNote] = useState('');

  const { data: task, isLoading } = useQuery({
    queryKey: ['task', id],
    queryFn: () => apiFetch<TaskRecord>(`/tasks/${id}`),
  });

  const { data: activityLogs = [] } = useQuery({
    queryKey: ['activity-logs', 'TASK', id],
    queryFn: () =>
      apiFetch<ActivityLogRecord[]>(`/activity-logs?entityType=TASK&entityId=${id}`),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<UserSummary[]>('/users'),
    enabled: canManage,
  });

  const { data: candidateTasks = [] } = useQuery({
    queryKey: ['tasks', 'candidates'],
    queryFn: () => apiFetch<TaskRecord[]>('/tasks'),
    enabled: canManage,
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['task', id] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['activity-logs', 'TASK', id] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const statusMutation = useMutation({
    mutationFn: (status: TaskStatus) =>
      apiFetch(`/tasks/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: refreshAll,
    onError: (err) => {
      toast({
        title: 'Cannot update status',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const priorityMutation = useMutation({
    mutationFn: (priority: TaskPriority) =>
      apiFetch(`/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ priority }),
      }),
    onSuccess: refreshAll,
    onError: (err) => {
      toast({
        title: 'Priority update failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const assignMutation = useMutation({
    mutationFn: (assignedToId: string | null) =>
      apiFetch(`/tasks/${id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedToId }),
      }),
    onSuccess: () => {
      refreshAll();
      toast({ title: 'Assignee updated', variant: 'success' });
    },
    onError: (err) => {
      toast({
        title: 'Reassignment failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const addSubtaskMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/tasks/${id}/subtasks`, {
        method: 'POST',
        body: JSON.stringify({ title: subtaskTitle }),
      }),
    onSuccess: () => {
      setSubtaskTitle('');
      refreshAll();
    },
    onError: (err) => {
      toast({
        title: 'Could not add subtask',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const toggleSubtaskMutation = useMutation({
    mutationFn: ({ subtaskId, done }: { subtaskId: string; done: boolean }) =>
      apiFetch(`/tasks/subtasks/${subtaskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: done ? 'DONE' : 'TODO' }),
      }),
    onSuccess: refreshAll,
  });

  const deleteSubtaskMutation = useMutation({
    mutationFn: (subtaskId: string) =>
      apiFetch(`/tasks/subtasks/${subtaskId}`, { method: 'DELETE' }),
    onSuccess: refreshAll,
  });

  const submitUpdateMutation = useMutation({
    mutationFn: () => {
      const payload = {
        updateDate: new Date(updateDate).toISOString(),
        progress: updateProgress ?? task?.progress ?? 0,
        workCompleted,
        remainingWork,
        blockers: blockers || undefined,
      };
      if (correctingId) {
        return apiFetch(`/updates/${correctingId}/correct`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch(`/tasks/${id}/updates`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      refreshAll();
      toast({
        title: correctingId ? 'Correction logged' : 'Daily update submitted',
        description: 'Task progress and history updated.',
        variant: 'success',
      });
      setWorkCompleted('');
      setRemainingWork('');
      setBlockers('');
      setCorrectingId(null);
      setUpdateProgress(null);
    },
    onError: (err) => {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const reviewUpdateMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/updates/${reviewTarget!.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ reviewStatus, reviewNote: reviewNote || undefined }),
      }),
    onSuccess: () => {
      refreshAll();
      toast({ title: 'Review submitted', variant: 'success' });
      setReviewTarget(null);
      setReviewNote('');
    },
    onError: (err) => {
      toast({
        title: 'Review failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const commentMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/tasks/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody }),
      }),
    onSuccess: () => {
      setCommentBody('');
      refreshAll();
    },
    onError: (err) => {
      toast({
        title: 'Could not post comment',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const addDependencyMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/tasks/${id}/dependencies`, {
        method: 'POST',
        body: JSON.stringify({
          dependsOnTaskId: depTargetId,
          dependencyType: 'BLOCKS',
        }),
      }),
    onSuccess: () => {
      setDepTargetId('');
      refreshAll();
      toast({ title: 'Dependency added', variant: 'success' });
    },
    onError: (err) => {
      toast({
        title: 'Dependency rejected',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const removeDependencyMutation = useMutation({
    mutationFn: (depId: string) =>
      apiFetch(`/dependencies/${depId}`, { method: 'DELETE' }),
    onSuccess: refreshAll,
  });

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    form.append('taskId', id);
    try {
      const csrf = await ensureCsrfToken();
      const res = await fetch(`${API_BASE}/attachments/upload`, {
        method: 'POST',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
        body: form,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message ?? 'Upload failed');
      }
      refreshAll();
      toast({ title: 'File attached', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  async function handleDeleteAttachment(attId: string) {
    try {
      await apiFetch(`/attachments/${attId}`, { method: 'DELETE' });
      refreshAll();
      toast({ title: 'Attachment removed', variant: 'info' });
    } catch (err) {
      toast({
        title: 'Could not delete',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!task) {
    return (
      <EmptyState
        icon={<Layers className="h-6 w-6" />}
        title="Task not found"
        description="This task may have been archived or you do not have permission to view it."
        action={
          <Link href={user?.role === 'EMPLOYEE' ? '/my-tasks' : '/projects'}>
            <Button variant="outline">
              {user?.role === 'EMPLOYEE' ? 'Back to My Tasks' : 'Back to Projects'}
            </Button>
          </Link>
        }
      />
    );
  }

  const effectiveProgress = updateProgress ?? task.progress;
  const unresolvedBlockers = (task.dependencies ?? []).filter(
    (d) => d.dependencyType === 'BLOCKS' && d.dependsOnTask?.status !== 'DONE',
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href={task.project ? `/projects/${task.project.id}` : '/independent-tasks'}
              className="inline-flex items-center gap-1 text-nexora-textSecondary hover:text-nexora-brightBlue"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {task.project ? task.project.name : 'Independent Tasks'}
            </Link>
            {task.milestone && (
              <span className="text-nexora-textMuted">
                / {task.milestone.name}
              </span>
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-nexora-text">
            {task.title}
          </h1>

          <div className="flex flex-wrap items-center gap-2.5">
            <TaskStatusBadge status={task.status} />
            <TaskPriorityBadge priority={task.priority} />
            {task.project ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-blue-400/30 bg-blue-500/15 px-2.5 py-0.5 text-xs text-blue-100">
                <FolderKanban className="h-3 w-3" />
                Project Task
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-0.5 text-xs text-indigo-200">
                <Layers className="h-3 w-3" />
                Independent Task
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Select
            aria-label="Task status"
            value={task.status}
            onChange={(e) => statusMutation.mutate(e.target.value as TaskStatus)}
            className="w-40"
          >
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="IN_REVIEW">In Review</option>
            <option value="BLOCKED">Blocked</option>
            <option value="DONE">Done</option>
            {canManage && <option value="CANCELLED">Cancelled</option>}
          </Select>

          {canManage && (
            <Select
              aria-label="Task priority"
              value={task.priority}
              onChange={(e) =>
                priorityMutation.mutate(e.target.value as TaskPriority)
              }
              className="w-32"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
          )}
        </div>
      </div>

      {unresolvedBlockers.length > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" />
          <span>
            Blocked by prerequisite task(s):{' '}
            <strong>
              {unresolvedBlockers.map((b) => b.dependsOnTask?.title).join(', ')}
            </strong>
            . Complete prerequisites before marking this task Done.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Description &amp; Progress</CardTitle>
              <span className="text-xs font-semibold text-nexora-brightBlue">
                {task.progress}% complete
              </span>
            </CardHeader>
            <p className="text-sm text-nexora-textSecondary whitespace-pre-wrap mb-4">
              {task.description || 'No description provided for this task.'}
            </p>
            <ProgressBar value={task.progress} showLabel />
          </Card>

          {/* Subtasks */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Subtasks</CardTitle>
                <CardDescription>
                  Break down execution steps without duplicating parent work.
                </CardDescription>
              </div>
            </CardHeader>
            <div className="space-y-2 mb-4">
              {(task.subtasks ?? []).length === 0 ? (
                <p className="text-xs text-nexora-textMuted">No subtasks yet.</p>
              ) : (
                (task.subtasks ?? []).map((st) => {
                  const isDone = st.status === 'DONE';
                  return (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-blue-400/20 bg-[#050E26]/75 px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          toggleSubtaskMutation.mutate({
                            subtaskId: st.id,
                            done: !isDone,
                          })
                        }
                        className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                      >
                        <span
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                            isDone
                              ? 'border-nexora-blue bg-nexora-blue text-white'
                              : 'border-blue-300/30',
                          )}
                        >
                          {isDone && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span
                          className={cn(
                            'text-sm truncate',
                            isDone
                              ? 'line-through text-nexora-textMuted'
                              : 'text-nexora-text',
                          )}
                        >
                          {st.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSubtaskMutation.mutate(st.id)}
                        aria-label="Delete subtask"
                        className="rounded p-1 text-nexora-textMuted hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (subtaskTitle.trim()) addSubtaskMutation.mutate();
              }}
              className="flex gap-2"
            >
              <Input
                value={subtaskTitle}
                onChange={(e) => setSubtaskTitle(e.target.value)}
                placeholder="Add a subtask..."
              />
              <Button type="submit" variant="outline" size="sm">
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </form>
          </Card>

          {/* Daily Work Updates */}
          <Card glass>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-nexora-brightBlue" />
                  {correctingId
                    ? 'Submit Auditable Correction'
                    : 'Log Daily Work Update'}
                </CardTitle>
                <CardDescription>
                  Record dated progress on this existing task instead of creating duplicate tasks.
                </CardDescription>
              </div>
              {correctingId && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCorrectingId(null)}
                >
                  Cancel Correction
                </Button>
              )}
            </CardHeader>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitUpdateMutation.mutate();
              }}
              className="space-y-4 mb-6 rounded-2xl border border-blue-400/30 bg-[#040B1F]/75 p-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                    Update Date
                  </label>
                  <Input
                    type="date"
                    value={updateDate}
                    onChange={(e) => setUpdateDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 flex justify-between text-xs font-medium text-nexora-textSecondary">
                    <span>Updated Progress</span>
                    <span className="font-semibold text-nexora-brightBlue">
                      {effectiveProgress}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={effectiveProgress}
                    onChange={(e) => setUpdateProgress(Number(e.target.value))}
                    className="mt-2.5 w-full accent-nexora-blue"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                  Work Completed *
                </label>
                <Textarea
                  required
                  value={workCompleted}
                  onChange={(e) => setWorkCompleted(e.target.value)}
                  placeholder="What was completed in this update..."
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                  Remaining Work / Next Steps *
                </label>
                <Textarea
                  required
                  value={remainingWork}
                  onChange={(e) => setRemainingWork(e.target.value)}
                  placeholder="What remains before completion..."
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                  Blockers (optional)
                </label>
                <Input
                  value={blockers}
                  onChange={(e) => setBlockers(e.target.value)}
                  placeholder="Any blockers or clarification needed..."
                />
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={submitUpdateMutation.isPending}
                >
                  {submitUpdateMutation.isPending
                    ? 'Saving...'
                    : correctingId
                      ? 'Save Auditable Correction'
                      : 'Submit Daily Update'}
                </Button>
              </div>
            </form>

            {/* Updates History */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-nexora-textMuted">
                Daily Progress History ({task.dailyUpdates?.length ?? 0})
              </h4>
              {(task.dailyUpdates ?? []).length === 0 ? (
                <p className="text-xs text-nexora-textMuted">
                  No daily updates logged yet.
                </p>
              ) : (
                (task.dailyUpdates ?? []).map((upd) => (
                  <div
                    key={upd.id}
                    className="rounded-2xl border border-blue-400/20 bg-[#050E26]/85 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          name={upd.author.name}
                          avatarUrl={upd.author.avatarUrl}
                          size="sm"
                        />
                        <div>
                          <p className="text-xs font-semibold text-nexora-text">
                            {upd.author.name}{' '}
                            {upd.correctionOfId && (
                              <span className="ml-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                                Correction
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-nexora-textMuted">
                            {formatDate(upd.updateDate)} &bull; Logged{' '}
                            {formatDateTime(upd.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded-full border border-blue-400/35 bg-blue-500/15 px-2.5 py-0.5 text-xs font-semibold text-blue-100">
                          {upd.progress}%
                        </span>
                        <ReviewStatusBadge status={upd.reviewStatus} />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                      <div>
                        <p className="font-semibold text-nexora-textSecondary mb-0.5">
                          Completed
                        </p>
                        <p className="text-nexora-text">{upd.workCompleted}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-nexora-textSecondary mb-0.5">
                          Remaining / Next Steps
                        </p>
                        <p className="text-nexora-text">{upd.remainingWork}</p>
                      </div>
                    </div>

                    {upd.blockers && (
                      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 flex items-start gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>
                          <strong>Blocker:</strong> {upd.blockers}
                        </span>
                      </div>
                    )}

                    {upd.reviewNote && (
                      <div className="rounded-xl border border-blue-400/25 bg-blue-500/10 px-3 py-2 text-xs text-nexora-textSecondary">
                        <strong className="text-nexora-brightBlue">
                          {upd.reviewedBy?.name ?? 'Manager'} review:
                        </strong>{' '}
                        {upd.reviewNote}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setCorrectingId(upd.id);
                          setUpdateProgress(upd.progress);
                          setWorkCompleted(upd.workCompleted);
                          setRemainingWork(upd.remainingWork);
                          setBlockers(upd.blockers ?? '');
                        }}
                      >
                        Log Correction
                      </Button>

                      {canManage && (
                        <>
                          <Button
                            variant="cyan"
                            size="sm"
                            onClick={() => {
                              setReviewTarget(upd);
                              setReviewStatus('ACKNOWLEDGED');
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Acknowledge
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setReviewTarget(upd);
                              setReviewStatus('CLARIFICATION_REQUESTED');
                            }}
                          >
                            Request Clarification
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Comments */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-nexora-brightBlue" />
                Comments &amp; Mentions
              </CardTitle>
            </CardHeader>
            <div className="space-y-3 mb-4">
              {(task.comments ?? []).length === 0 ? (
                <p className="text-xs text-nexora-textMuted">No comments yet.</p>
              ) : (
                (task.comments ?? []).map((c) => (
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
                placeholder="Write a comment (use @name to mention a teammate)..."
              />
              <Button type="submit" variant="cyan" disabled={commentMutation.isPending}>
                <Send className="h-4 w-4" />
                Send
              </Button>
            </form>
          </Card>
        </div>

        {/* Right Sidebar Metadata */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Assignment &amp; Schedule</CardTitle>
            </CardHeader>
            <dl className="space-y-4 text-xs">
              <div>
                <dt className="text-nexora-textMuted mb-1.5">Assignee</dt>
                <dd>
                  {canManage ? (
                    <Select
                      aria-label="Reassign task"
                      value={task.assignedToId ?? ''}
                      onChange={(e) =>
                        assignMutation.mutate(e.target.value || null)
                      }
                    >
                      <option value="">Unassigned</option>
                      {users
                        .filter((u) => u.isActive !== false)
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.role})
                          </option>
                        ))}
                    </Select>
                  ) : task.assignedTo ? (
                    <div className="flex items-center gap-2 text-nexora-text font-medium">
                      <UserAvatar
                        name={task.assignedTo.name}
                        avatarUrl={task.assignedTo.avatarUrl}
                        size="sm"
                      />
                      {task.assignedTo.name}
                    </div>
                  ) : (
                    'Unassigned'
                  )}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-nexora-textMuted">Assigned By</dt>
                <dd className="text-nexora-text">{task.assignedBy.name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-nexora-textMuted">Start Date</dt>
                <dd className="text-nexora-text">{formatDate(task.startDate)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-nexora-textMuted">Due Date</dt>
                <dd className="text-nexora-text">{formatDate(task.dueDate)}</dd>
              </div>
            </dl>
          </Card>

          {/* Dependencies */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-nexora-brightBlue" />
                Dependencies
              </CardTitle>
            </CardHeader>
            <div className="space-y-2 mb-3">
              {(task.dependencies ?? []).length === 0 ? (
                <p className="text-xs text-nexora-textMuted">No blocking prerequisites.</p>
              ) : (
                (task.dependencies ?? []).map((dep) => (
                  <div
                    key={dep.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-blue-400/20 bg-[#050E26]/75 px-3 py-2 text-xs"
                  >
                    <Link
                      href={`/tasks/${dep.dependsOnTaskId}`}
                      className="truncate text-white hover:text-nexora-brightBlue"
                    >
                      Blocked by: {dep.dependsOnTask?.title}
                    </Link>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => removeDependencyMutation.mutate(dep.id)}
                        aria-label="Remove dependency"
                        className="text-nexora-textMuted hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {canManage && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (depTargetId) addDependencyMutation.mutate();
                }}
                className="flex gap-2"
              >
                <Select
                  value={depTargetId}
                  onChange={(e) => setDepTargetId(e.target.value)}
                  className="text-xs h-9"
                >
                  <option value="">Add prerequisite task...</option>
                  {candidateTasks
                    .filter((t) => t.id !== task.id)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </Select>
                <Button type="submit" variant="outline" size="sm" disabled={!depTargetId}>
                  Link
                </Button>
              </form>
            )}
          </Card>

          {/* Attachments */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Paperclip className="h-4 w-4 text-nexora-brightBlue" />
                Attachments
              </CardTitle>
              <label className="cursor-pointer rounded-full border border-blue-400/40 bg-blue-500/15 px-3 py-1 text-xs font-semibold text-blue-100 hover:bg-blue-500/25">
                Upload
                <input type="file" className="hidden" onChange={handleFileUpload} />
              </label>
            </CardHeader>
            <div className="space-y-2">
              {(task.attachments ?? []).length === 0 ? (
                <p className="text-xs text-nexora-textMuted">No files attached.</p>
              ) : (
                (task.attachments ?? []).map((att) => (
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
                    <button
                      type="button"
                      onClick={() => handleDeleteAttachment(att.id)}
                      aria-label={`Delete ${att.filename}`}
                      className="text-nexora-textMuted hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Activity History */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-nexora-brightBlue" />
                Activity History
              </CardTitle>
            </CardHeader>
            <div className="space-y-3 max-h-72 overflow-y-auto">
              {activityLogs.length === 0 ? (
                <p className="text-xs text-nexora-textMuted">No recorded events yet.</p>
              ) : (
                activityLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start gap-2.5 text-xs border-l-2 border-blue-400/35 pl-3 py-0.5"
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0 text-nexora-textMuted mt-0.5" />
                    <div>
                      <p className="font-medium text-white">
                        {log.actor?.name ?? 'System'}{' '}
                        <span className="text-nexora-textSecondary">
                          &bull; {log.action.replace(/_/g, ' ').toLowerCase()}
                        </span>
                      </p>
                      <p className="text-[11px] text-nexora-textMuted">
                        {formatDateTime(log.createdAt)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={
          reviewStatus === 'ACKNOWLEDGED'
            ? 'Acknowledge Daily Update'
            : 'Request Clarification'
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            reviewUpdateMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Review Note
            </label>
            <Textarea
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder={
                reviewStatus === 'ACKNOWLEDGED'
                  ? 'Optional feedback for the team member...'
                  : 'Specify what clarification or next step is needed...'
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setReviewTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={reviewUpdateMutation.isPending}
            >
              Submit Review
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
