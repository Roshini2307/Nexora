'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  CheckSquare,
  ClipboardEdit,
  FolderKanban,
  Layers,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ProgressBar, Skeleton } from '@/components/ui/feedback';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { TaskPriorityBadge, TaskStatusBadge } from '@/components/ui/status-badge';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import type { TaskRecord, TaskStatus } from '@/types/nexora';

function MyTasksContent() {
  const router = useRouter();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get('search') ?? '';
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const isEmployee = user?.role === 'EMPLOYEE';

  useEffect(() => {
    if (user && !isEmployee) {
      router.replace('/dashboard');
    }
  }, [user, isEmployee, router]);

  const [search, setSearch] = useState(initialSearch);
  const [typeFilter, setTypeFilter] = useState('');
  const [updateTask, setUpdateTask] = useState<TaskRecord | null>(null);
  const [progress, setProgress] = useState(50);
  const [workCompleted, setWorkCompleted] = useState('');
  const [remainingWork, setRemainingWork] = useState('');
  const [blockers, setBlockers] = useState('');

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks', 'mine', typeFilter, search],
    queryFn: () => {
      const params = new URLSearchParams({ mine: 'true' });
      if (typeFilter) params.set('type', typeFilter);
      if (search.trim()) params.set('search', search.trim());
      return apiFetch<TaskRecord[]>(`/tasks?${params.toString()}`);
    },
    enabled: isEmployee,
  });

  const statusMutation = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: TaskStatus }) =>
      apiFetch(`/tasks/${taskId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast({
        title: 'Status change failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const dailyUpdateMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/tasks/${updateTask!.id}/updates`, {
        method: 'POST',
        body: JSON.stringify({
          progress: Number(progress),
          workCompleted,
          remainingWork,
          blockers: blockers || undefined,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast({
        title: 'Daily update submitted',
        description: 'Task progress and activity history updated.',
        variant: 'success',
      });
      setUpdateTask(null);
      setWorkCompleted('');
      setRemainingWork('');
      setBlockers('');
    },
    onError: (err) => {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });

  const overdueCount = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.dueDate &&
          new Date(t.dueDate).getTime() < Date.now() &&
          t.status !== 'DONE',
      ).length,
    [tasks],
  );

  if (!isEmployee) {
    return <Skeleton className="h-72" />;
  }

  const grouped: Array<{ label: string; statuses: TaskStatus[] }> = [
    { label: 'Blocked & Attention Needed', statuses: ['BLOCKED'] },
    { label: 'Active Work', statuses: ['IN_PROGRESS', 'IN_REVIEW'] },
    { label: 'Up Next', statuses: ['TODO'] },
    { label: 'Completed', statuses: ['DONE'] },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            My Tasks
          </h1>
          <p className="mt-1 text-sm text-nexora-textSecondary">
            Your personal workload across project deliverables and independent tasks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-full border border-blue-400/30 bg-[#091A44]/85 px-4 py-1.5 text-xs">
            <span className="text-nexora-textSecondary">Open: </span>
            <span className="font-semibold text-white">
              {tasks.filter((t) => t.status !== 'DONE').length}
            </span>
          </div>
          {overdueCount > 0 && (
            <div className="rounded-full border border-rose-400/40 bg-rose-500/15 px-4 py-1.5 text-xs text-rose-200 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" />
              {overdueCount} Overdue
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter your tasks..."
            className="pl-10"
          />
        </div>
        <Select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="w-44"
        >
          <option value="">All Work Types</option>
          <option value="PROJECT">Project Tasks</option>
          <option value="INDEPENDENT">Independent Tasks</option>
        </Select>
      </div>

      {isLoading ? (
        <Skeleton className="h-72" />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-6 w-6" />}
          title="No assigned tasks"
          description="Tasks assigned to you from projects or standalone workflows will appear here."
        />
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => {
            const list = tasks.filter((t) => group.statuses.includes(t.status));
            if (list.length === 0) return null;
            return (
              <div key={group.label} className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-nexora-textMuted">
                  {group.label} ({list.length})
                </h2>
                <div className="space-y-3">
                  {list.map((task) => {
                    const isOverdue =
                      task.dueDate &&
                      new Date(task.dueDate).getTime() < Date.now() &&
                      task.status !== 'DONE';
                    return (
                      <Card
                        key={task.id}
                        className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <TaskPriorityBadge priority={task.priority} />
                            <TaskStatusBadge status={task.status} />
                            {task.project ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 border border-blue-400/30 px-2.5 py-0.5 text-[11px] text-blue-200">
                                <FolderKanban className="h-3 w-3" />
                                {task.project.name}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 px-2.5 py-0.5 text-[11px] text-indigo-200">
                                <Layers className="h-3 w-3" />
                                Independent
                              </span>
                            )}
                          </div>

                          <Link
                            href={`/tasks/${task.id}`}
                            className="block text-base font-semibold text-white hover:text-nexora-brightBlue"
                          >
                            {task.title}
                          </Link>

                          <div className="flex flex-wrap items-center gap-4 text-xs text-nexora-textSecondary">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1',
                                isOverdue && 'text-rose-300 font-semibold',
                              )}
                            >
                              <CalendarClock className="h-3.5 w-3.5" />
                              Due {formatDate(task.dueDate)}
                            </span>
                            <span>
                              {task._count?.dailyUpdates ?? 0} daily updates
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 md:w-[350px] shrink-0">
                          <div className="w-32">
                            <ProgressBar value={task.progress} showLabel />
                          </div>
                          <Select
                            aria-label={`Change status for ${task.title}`}
                            value={task.status}
                            onChange={(e) =>
                              statusMutation.mutate({
                                taskId: task.id,
                                status: e.target.value as TaskStatus,
                              })
                            }
                            className="h-9 w-36 text-xs"
                          >
                            <option value="TODO">To Do</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="IN_REVIEW">In Review</option>
                            <option value="BLOCKED">Blocked</option>
                            <option value="DONE">Done</option>
                          </Select>
                          <Button
                            variant="cyan"
                            size="sm"
                            onClick={() => {
                              setUpdateTask(task);
                              setProgress(task.progress);
                            }}
                          >
                            <ClipboardEdit className="h-3.5 w-3.5" />
                            Log Update
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(updateTask)}
        onClose={() => setUpdateTask(null)}
        title="Submit Daily Work Update"
        description={updateTask?.title}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            dailyUpdateMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 flex justify-between text-xs font-medium text-nexora-textSecondary">
              <span>Progress Percentage</span>
              <span className="text-nexora-brightBlue font-semibold">{progress}%</span>
            </label>
            <input
              type="range"
              min={0}
              max={100}
              value={progress}
              onChange={(e) => setProgress(Number(e.target.value))}
              className="w-full accent-nexora-blue"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Work Completed Today *
            </label>
            <Textarea
              required
              value={workCompleted}
              onChange={(e) => setWorkCompleted(e.target.value)}
              placeholder="Describe concrete progress made..."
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
              placeholder="What remains to reach completion..."
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Blockers (optional)
            </label>
            <Input
              value={blockers}
              onChange={(e) => setBlockers(e.target.value)}
              placeholder="Dependencies, missing approvals, or risks..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setUpdateTask(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={dailyUpdateMutation.isPending}
            >
              {dailyUpdateMutation.isPending ? 'Submitting...' : 'Submit Daily Update'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function MyTasksPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72" />}>
      <MyTasksContent />
    </Suspense>
  );
}
