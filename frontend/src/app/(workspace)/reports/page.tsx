'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download, Printer } from 'lucide-react';
import {
  PriorityDonutChart,
  TaskStatusChart,
} from '@/components/charts/workspace-charts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ProgressBar, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/input';
import {
  ProjectHealthBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from '@/components/ui/status-badge';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { apiFetch, downloadWithAuth } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import type { ProjectRecord, TaskRecord, UserSummary } from '@/types/nexora';

export default function ReportsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isPrivileged = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [assignedToId, setAssignedToId] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [type, setType] = useState('');

  const filterParams = new URLSearchParams();
  if (startDate) filterParams.set('startDate', startDate);
  if (endDate) filterParams.set('endDate', endDate);
  if (projectId) filterParams.set('projectId', projectId);
  if (assignedToId) filterParams.set('assignedToId', assignedToId);
  if (status) filterParams.set('status', status);
  if (priority) filterParams.set('priority', priority);
  if (type) filterParams.set('type', type);

  const queryString = filterParams.toString();

  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ['reports', 'overview'],
    queryFn: () =>
      apiFetch<{
        statusBreakdown: Array<{ status: string; count: number }>;
        priorityBreakdown: Array<{ priority: string; count: number }>;
        projectSummaries: ProjectRecord[];
      }>('/reports/overview'),
  });

  const { data: filteredTasks = [], isLoading: loadingTasks } = useQuery({
    queryKey: ['reports', 'tasks', queryString],
    queryFn: () =>
      apiFetch<TaskRecord[]>(
        `/reports/tasks${queryString ? `?${queryString}` : ''}`,
      ),
  });

  const { data: teamReport = [] } = useQuery({
    queryKey: ['reports', 'team'],
    queryFn: () =>
      apiFetch<
        Array<
          UserSummary & {
            completedTasks: number;
            dailyUpdatesCount: number;
          }
        >
      >('/reports/team'),
    enabled: isPrivileged,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiFetch<ProjectRecord[]>('/projects'),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<UserSummary[]>('/users'),
    enabled: isPrivileged,
  });

  const exportPath = `/reports/export.csv${
    queryString ? `?${queryString}` : ''
  }`;

  async function handleExportCsv() {
    try {
      await downloadWithAuth(exportPath, 'nexora-report.csv');
      toast({ title: 'CSV report exported', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-nexora-text">
            Reports &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-nexora-textSecondary">
            Filter project progress, task completion, overdue work, and team workload.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </Button>
          <Button variant="primary" size="sm" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-nexora-textMuted">
              Due After
            </label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-nexora-textMuted">
              Due Before
            </label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-nexora-textMuted">
              Project
            </label>
            <Select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-nexora-textMuted">
              Work Type
            </label>
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All Work Types</option>
              <option value="PROJECT">Project Tasks</option>
              <option value="INDEPENDENT">Independent Tasks</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-nexora-textMuted">
              Status
            </label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="IN_REVIEW">In Review</option>
              <option value="BLOCKED">Blocked</option>
              <option value="DONE">Done</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-nexora-textMuted">
              Priority
            </label>
            <Select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="">All Priorities</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
          </div>
          {isPrivileged && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-nexora-textMuted">
                Assignee
              </label>
              <Select
                value={assignedToId}
                onChange={(e) => setAssignedToId(e.target.value)}
              >
                <option value="">All Employees</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="flex items-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStartDate('');
                setEndDate('');
                setProjectId('');
                setAssignedToId('');
                setStatus('');
                setPriority('');
                setType('');
              }}
            >
              Reset Filters
            </Button>
          </div>
        </div>
      </Card>

      {loadingOverview ? (
        <Skeleton className="h-64" />
      ) : (
        overview && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-nexora-brightBlue" />
                    Tasks by Status
                  </CardTitle>
                  <CardDescription>Current distribution across workflow stages</CardDescription>
                </div>
              </CardHeader>
              <TaskStatusChart data={overview.statusBreakdown} />
            </Card>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Tasks by Priority</CardTitle>
                  <CardDescription>Urgency split across active work</CardDescription>
                </div>
              </CardHeader>
              <PriorityDonutChart data={overview.priorityBreakdown} />
            </Card>
          </div>
        )
      )}

      {/* Project Summary */}
      {overview && overview.projectSummaries.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Project Delivery Summary</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase text-nexora-textMuted">
                <tr>
                  <th className="py-2.5 pr-4">Project</th>
                  <th className="py-2.5 pr-4">Health</th>
                  <th className="py-2.5 pr-4">Tasks</th>
                  <th className="py-2.5 pr-4">Overdue</th>
                  <th className="py-2.5 min-w-[160px]">Completion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {overview.projectSummaries.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4 font-semibold text-nexora-text">
                      <Link
                        href={`/projects/${p.id}`}
                        className="hover:text-nexora-brightBlue"
                      >
                        {p.name}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">
                      <ProjectHealthBadge health={p.health} />
                    </td>
                    <td className="py-3 pr-4 text-xs text-nexora-textSecondary">
                      {p.stats?.completedTasks ?? 0}/{p.stats?.totalTasks ?? 0}
                    </td>
                    <td className="py-3 pr-4 text-xs text-amber-300">
                      {p.stats?.overdueTasks ?? 0}
                    </td>
                    <td className="py-3">
                      <ProgressBar value={p.progress} showLabel />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Team Delivery Report (Admin/Manager) */}
      {isPrivileged && teamReport.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Team Workload &amp; Updates</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase text-nexora-textMuted">
                <tr>
                  <th className="py-2.5 pr-4">Member</th>
                  <th className="py-2.5 pr-4">Open</th>
                  <th className="py-2.5 pr-4">Overdue</th>
                  <th className="py-2.5 pr-4">Completed</th>
                  <th className="py-2.5">Daily Updates Logged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {teamReport.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 pr-4 font-medium text-nexora-text">
                      {m.name}
                    </td>
                    <td className="py-3 pr-4 text-xs text-nexora-brightBlue">
                      {m.workload?.openTasks ?? 0}
                    </td>
                    <td className="py-3 pr-4 text-xs text-amber-300">
                      {m.workload?.overdueTasks ?? 0}
                    </td>
                    <td className="py-3 pr-4 text-xs text-emerald-300">
                      {m.completedTasks}
                    </td>
                    <td className="py-3 text-xs text-nexora-textSecondary">
                      {m.dailyUpdatesCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Filtered Task Table */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Filtered Task Results ({filteredTasks.length})</CardTitle>
            <CardDescription>Matches the criteria exported to CSV</CardDescription>
          </div>
        </CardHeader>
        {loadingTasks ? (
          <Skeleton className="h-44" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase text-nexora-textMuted">
                <tr>
                  <th className="py-2.5 pr-4">Title</th>
                  <th className="py-2.5 pr-4">Context</th>
                  <th className="py-2.5 pr-4">Assignee</th>
                  <th className="py-2.5 pr-4">Priority</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Progress</th>
                  <th className="py-2.5">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredTasks.map((t) => (
                  <tr key={t.id}>
                    <td className="py-3 pr-4 font-semibold text-nexora-text">
                      <Link
                        href={`/tasks/${t.id}`}
                        className="hover:text-nexora-brightBlue"
                      >
                        {t.title}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 text-xs text-nexora-textSecondary">
                      {t.project?.name ?? 'Independent'}
                    </td>
                    <td className="py-3 pr-4 text-xs text-nexora-textSecondary">
                      {t.assignedTo?.name ?? 'Unassigned'}
                    </td>
                    <td className="py-3 pr-4">
                      <TaskPriorityBadge priority={t.priority} />
                    </td>
                    <td className="py-3 pr-4">
                      <TaskStatusBadge status={t.status} />
                    </td>
                    <td className="py-3 pr-4 text-xs text-nexora-brightBlue font-semibold">
                      {t.progress}%
                    </td>
                    <td className="py-3 text-xs text-nexora-textSecondary">
                      {formatDate(t.dueDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
