'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Layers, LayoutGrid, List, Plus, Search } from 'lucide-react';
import { CreateTaskModal } from '@/components/tasks/create-task-modal';
import { TaskBoard } from '@/components/tasks/task-board';
import { TaskListTable } from '@/components/tasks/task-list-table';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/input';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { TaskRecord, TaskStatus } from '@/types/nexora';

export default function IndependentTasksPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const canCreate = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const [view, setView] = useState<'list' | 'board'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks', 'independent', statusFilter, priorityFilter, search],
    queryFn: () => {
      const params = new URLSearchParams({ type: 'INDEPENDENT' });
      if (statusFilter) params.set('status', statusFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (search.trim()) params.set('search', search.trim());
      return apiFetch<TaskRecord[]>(`/tasks?${params.toString()}`);
    },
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
        title: 'Unable to update task status',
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
            Independent Tasks
          </h1>
          <p className="mt-1 text-sm text-nexora-textSecondary">
            Standalone operational tasks not attached to any project or milestone.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded-full border border-blue-400/25 bg-[#040C24] p-1">
            <button
              type="button"
              onClick={() => setView('list')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                view === 'list'
                  ? 'bg-nexora-blue text-white shadow-[0_0_16px_-4px_rgba(75,123,245,0.6)]'
                  : 'text-nexora-textSecondary hover:text-white',
              )}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setView('board')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                view === 'board'
                  ? 'bg-nexora-blue text-white shadow-[0_0_16px_-4px_rgba(75,123,245,0.6)]'
                  : 'text-nexora-textSecondary hover:text-white',
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Board
            </button>
          </div>

          {canCreate && (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New Independent Task
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-nexora-textMuted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search independent tasks..."
            className="pl-10"
          />
        </div>

        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-40"
        >
          <option value="">All Statuses</option>
          <option value="TODO">To Do</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="IN_REVIEW">In Review</option>
          <option value="BLOCKED">Blocked</option>
          <option value="DONE">Done</option>
        </Select>

        <Select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="w-36"
        >
          <option value="">All Priorities</option>
          <option value="LOW">Low</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
          <option value="URGENT">Urgent</option>
        </Select>
      </div>

      {isLoading ? (
        <Skeleton className="h-80" />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title="No independent tasks"
          description="Standalone tasks appear here separately from project deliverables."
          action={
            canCreate ? (
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Create Independent Task
              </Button>
            ) : undefined
          }
        />
      ) : view === 'list' ? (
        <TaskListTable
          tasks={tasks}
          showProjectColumn={false}
          onStatusChange={(taskId, status) =>
            statusMutation.mutate({ taskId, status })
          }
        />
      ) : (
        <TaskBoard
          tasks={tasks}
          onStatusChange={(taskId, status) =>
            statusMutation.mutate({ taskId, status })
          }
        />
      )}

      <CreateTaskModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultIndependent
      />
    </div>
  );
}
