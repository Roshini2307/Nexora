'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api';
import type {
  MilestoneRecord,
  ProjectRecord,
  TaskPriority,
  TaskRecord,
  UserSummary,
} from '@/types/nexora';

export function CreateTaskModal({
  open,
  onClose,
  defaultProjectId = null,
  defaultIndependent = false,
}: {
  open: boolean;
  onClose: () => void;
  defaultProjectId?: string | null;
  defaultIndependent?: boolean;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? '');
  const [milestoneId, setMilestoneId] = useState<string>('');
  const [assignedToId, setAssignedToId] = useState<string>('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');

  useEffect(() => {
    if (open) {
      setProjectId(defaultIndependent ? '' : (defaultProjectId ?? ''));
      setMilestoneId('');
    }
  }, [open, defaultProjectId, defaultIndependent]);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiFetch<ProjectRecord[]>('/projects'),
    enabled: open && !defaultIndependent,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<UserSummary[]>('/users'),
    enabled: open,
  });

  const { data: milestones = [] } = useQuery({
    queryKey: ['milestones', projectId],
    queryFn: () => apiFetch<MilestoneRecord[]>(`/projects/${projectId}/milestones`),
    enabled: open && Boolean(projectId),
  });

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<TaskRecord>('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description: description || undefined,
          projectId: defaultIndependent ? null : projectId || null,
          milestoneId:
            !defaultIndependent && projectId && milestoneId ? milestoneId : null,
          assignedToId: assignedToId || null,
          priority,
          startDate: startDate || undefined,
          dueDate: dueDate || undefined,
        }),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (created.projectId) {
        queryClient.invalidateQueries({ queryKey: ['project', created.projectId] });
      }
      toast({
        title: 'Task created',
        description: `"${created.title}" has been added.`,
        variant: 'success',
      });
      setTitle('');
      setDescription('');
      setMilestoneId('');
      setAssignedToId('');
      setStartDate('');
      setDueDate('');
      onClose();
    },
    onError: (err) => {
      toast({
        title: 'Could not create task',
        description: err instanceof Error ? err.message : 'Validation failed',
        variant: 'error',
      });
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    mutation.mutate();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={defaultIndependent ? 'Create Independent Task' : 'Create New Task'}
      description={
        defaultIndependent
          ? 'Standalone task not linked to any project or milestone.'
          : 'Create a project task or leave Project blank for an independent task.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
            Task Title *
          </label>
          <Input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Implement telemetry rate limiter"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
            Description
          </label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Scope, acceptance criteria, and context..."
          />
        </div>

        {!defaultIndependent && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Project (optional)
              </label>
              <Select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setMilestoneId('');
                }}
                disabled={Boolean(defaultProjectId)}
              >
                <option value="">Independent Task (No Project)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
                Milestone
              </label>
              <Select
                value={milestoneId}
                onChange={(e) => setMilestoneId(e.target.value)}
                disabled={!projectId}
              >
                <option value="">No milestone</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Assignee
            </label>
            <Select
              value={assignedToId}
              onChange={(e) => setAssignedToId(e.target.value)}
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
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-nexora-textSecondary">
              Priority
            </label>
            <Select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={mutation.isPending}>
            {mutation.isPending ? 'Creating...' : 'Create Task'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
