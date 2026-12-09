'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  FolderKanban,
  Layers,
  Plus,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  PriorityDonutChart,
  TaskStatusChart,
  WorkVelocityAreaChart,
} from '@/components/charts/workspace-charts';
import { CreateTaskModal } from '@/components/tasks/create-task-modal';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ProgressBar, Skeleton, UserAvatar } from '@/components/ui/feedback';
import {
  ProjectHealthBadge,
  ReviewStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from '@/components/ui/status-badge';
import { useAuth } from '@/hooks/use-auth';
import { apiFetch } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/utils';
import type {
  ActivityLogRecord,
  DailyWorkUpdateRecord,
  ProjectRecord,
  TaskRecord,
  UserSummary,
} from '@/types/nexora';

interface DashboardOverview {
  roleView: 'ADMIN' | 'EMPLOYEE';
  kpis: {
    activeProjects: number;
    totalProjects: number;
    totalTasks: number;
    openTasks: number;
    inProgressTasks: number;
    inReviewTasks: number;
    completedTasks: number;
    overdueTasks: number;
    blockedTasks: number;
    projectTasksCount: number;
    independentTasksCount: number;
    averageProgress: number;
    awaitingReviewCount: number;
  };
  statusBreakdown: Array<{ status: string; count: number }>;
  priorityBreakdown: Array<{ priority: string; count: number }>;
  velocitySeries: Array<{ label: string; count: number }>;
  projectSummaries: ProjectRecord[];
  upcomingDeadlines: TaskRecord[];
  activeBlockers: TaskRecord[];
  recentUpdates: Array<
    DailyWorkUpdateRecord & {
      task: { id: string; title: string; taskType: string };
    }
  >;
  recentActivity: ActivityLogRecord[];
  teamWorkload: UserSummary[];
  teamPerformance: Array<
    UserSummary & {
      completedTasks: number;
      dailyUpdatesCount: number;
    }
  >;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [taskModalOpen, setTaskModalOpen] = useState(false);

  const isOrgAdmin = user?.role === 'ADMIN';
  const isAdminSide = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const { data: overview, isLoading } = useQuery({
    queryKey: ['dashboard', 'overview'],
    queryFn: () => apiFetch<DashboardOverview>('/reports/overview'),
  });

  if (isLoading || !overview) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-80" />
      </div>
    );
  }

  const isAdminView = overview.roleView === 'ADMIN';

  const totalForCapsule = Math.max(overview.kpis.totalTasks, 1);
  const completedPct = Math.round((overview.kpis.completedTasks / totalForCapsule) * 100);
  const activePct = Math.round((overview.kpis.inProgressTasks / totalForCapsule) * 100);
  const reviewPct = Math.round((overview.kpis.inReviewTasks / totalForCapsule) * 100);
  const blockedPct = Math.max(0, 100 - completedPct - activePct - reviewPct);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/35 bg-[#0D265C]/70 px-3.5 py-1 text-[11px] font-semibold text-blue-100 mb-2">
            {isAdminView
              ? isOrgAdmin
                ? 'Organization Admin Command Center'
                : 'Management & Delivery Overview'
              : 'Personal Execution Hub'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Welcome back, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-nexora-textSecondary">
            {isAdminView
              ? `${user?.workspaceName} — ${
                  isOrgAdmin
                    ? 'Organization-wide project delivery, team performance, workload, and daily progress reviews.'
                    : 'Projects, team workload, deadlines, and progress updates assigned to your responsibility.'
                }`
              : `${user?.workspaceName} — Your assigned tasks, upcoming deadlines, and recent progress updates.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdminView ? (
            <>
              <Link href="/projects">
                <Button variant="outline" size="sm">
                  <FolderKanban className="h-4 w-4" />
                  Projects
                </Button>
              </Link>
              {isOrgAdmin && (
                <Link href="/team">
                  <Button variant="glass" size="sm">
                    <Users className="h-4 w-4" />
                    Manage Team
                  </Button>
                </Link>
              )}
              {isAdminSide && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setTaskModalOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                  Assign Task
                </Button>
              )}
            </>
          ) : (
            <Link href="/my-tasks">
              <Button variant="primary" size="sm">
                My Tasks
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      {isAdminView ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          <Card glass>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-nexora-textSecondary">
                Active Projects
              </p>
              <FolderKanban className="h-4 w-4 text-nexora-brightBlue" />
            </div>
            <p className="mt-2 text-3xl font-bold text-white tabular-nums">
              {overview.kpis.activeProjects}
            </p>
            <p className="mt-1 text-xs text-blue-200">
              {overview.kpis.totalProjects} total projects
            </p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-nexora-textSecondary">
                Total Tasks
              </p>
              <ClipboardList className="h-4 w-4 text-nexora-brightBlue" />
            </div>
            <p className="mt-2 text-3xl font-bold text-white tabular-nums">
              {overview.kpis.totalTasks}
            </p>
            <p className="mt-1 text-xs text-nexora-textSecondary">
              {overview.kpis.projectTasksCount} project &bull;{' '}
              {overview.kpis.independentTasksCount} independent
            </p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-nexora-textSecondary">
                In Progress
              </p>
              <Clock className="h-4 w-4 text-blue-300" />
            </div>
            <p className="mt-2 text-3xl font-bold text-blue-200 tabular-nums">
              {overview.kpis.inProgressTasks}
            </p>
            <p className="mt-1 text-xs text-nexora-textSecondary">
              {overview.kpis.inReviewTasks} awaiting review
            </p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-nexora-textSecondary">
                Completed Tasks
              </p>
              <CheckCircle2 className="h-4 w-4 text-[#2AD88B]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#2AD88B] tabular-nums">
              {overview.kpis.completedTasks}
            </p>
            <p className="mt-1 text-xs text-nexora-textSecondary">
              {overview.kpis.averageProgress}% average progress
            </p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-nexora-textSecondary">
                Overdue Tasks
              </p>
              <AlertTriangle className="h-4 w-4 text-rose-400" />
            </div>
            <p className="mt-2 text-3xl font-bold text-rose-300 tabular-nums">
              {overview.kpis.overdueTasks}
            </p>
            <p className="mt-1 text-xs text-amber-300">
              {overview.kpis.blockedTasks} blocked &bull;{' '}
              {overview.kpis.awaitingReviewCount} pending reviews
            </p>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <Card glass>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-nexora-textSecondary">
                Assigned Open Tasks
              </p>
              <ClipboardList className="h-4 w-4 text-nexora-brightBlue" />
            </div>
            <p className="mt-2 text-3xl font-bold text-white tabular-nums">
              {overview.kpis.openTasks}
            </p>
            <p className="mt-1 text-xs text-blue-200">
              {overview.kpis.inProgressTasks} currently in progress
            </p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-nexora-textSecondary">
                Due / Overdue
              </p>
              <CalendarClock className="h-4 w-4 text-amber-300" />
            </div>
            <p className="mt-2 text-3xl font-bold text-amber-300 tabular-nums">
              {overview.kpis.overdueTasks}
            </p>
            <p className="mt-1 text-xs text-nexora-textSecondary">
              {overview.upcomingDeadlines.length} upcoming in 7 days
            </p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-nexora-textSecondary">
                Updates Awaiting Review
              </p>
              <Layers className="h-4 w-4 text-indigo-300" />
            </div>
            <p className="mt-2 text-3xl font-bold text-indigo-200 tabular-nums">
              {overview.kpis.awaitingReviewCount}
            </p>
            <p className="mt-1 text-xs text-nexora-textSecondary">
              {overview.kpis.inReviewTasks} tasks in review
            </p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-nexora-textSecondary">
                Completed &amp; Progress
              </p>
              <CheckCircle2 className="h-4 w-4 text-[#2AD88B]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#2AD88B] tabular-nums">
              {overview.kpis.averageProgress}%
            </p>
            <p className="mt-1 text-xs text-nexora-textSecondary">
              {overview.kpis.completedTasks} tasks completed
            </p>
          </Card>
        </div>
      )}

      {/* FlowBuilder-inspired Work Progress Capsule + Velocity + Status Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Work Progress &amp; Status Distribution</CardTitle>
              <CardDescription>
                Real-time breakdown across workflow stages
              </CardDescription>
            </div>
            <Link
              href="/reports"
              className="text-xs font-semibold text-nexora-brightBlue hover:text-white"
            >
              Full Reports &rarr;
            </Link>
          </CardHeader>

          {/* Segmented Work Progress Capsule Bar */}
          <div className="mb-5 rounded-2xl border border-blue-400/20 bg-[#040B1F]/70 p-4">
            <div className="flex h-4 w-full overflow-hidden rounded-full bg-blue-950/80 gap-1 p-0.5">
              {completedPct > 0 && (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300"
                  style={{ width: `${completedPct}%` }}
                  title={`Completed: ${completedPct}%`}
                />
              )}
              {activePct > 0 && (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#5484FF] to-[#3964F2]"
                  style={{ width: `${activePct}%` }}
                  title={`In Progress: ${activePct}%`}
                />
              )}
              {reviewPct > 0 && (
                <div
                  className="h-full rounded-full bg-indigo-400"
                  style={{ width: `${reviewPct}%` }}
                  title={`In Review: ${reviewPct}%`}
                />
              )}
              {blockedPct > 0 && (
                <div
                  className="h-full rounded-full bg-slate-600/70"
                  style={{ width: `${blockedPct}%` }}
                  title={`Pending / Blocked: ${blockedPct}%`}
                />
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-nexora-textSecondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#2AD88B]" />
                Completed ({overview.kpis.completedTasks})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#4B7BF5]" />
                In Progress ({overview.kpis.inProgressTasks})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-400" />
                In Review ({overview.kpis.inReviewTasks})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-400" />
                Blocked ({overview.kpis.blockedTasks})
              </span>
            </div>
          </div>

          <TaskStatusChart data={overview.statusBreakdown} />
        </Card>

        <div className="space-y-6">
          <Card glass>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-nexora-brightBlue" />
                  Timeline Velocity
                </CardTitle>
                <CardDescription>7-day task &amp; update momentum</CardDescription>
              </div>
              <span className="rounded-full bg-[#2AD88B]/20 border border-[#2AD88B]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#6EE7B7]">
                {overview.kpis.averageProgress}% Avg
              </span>
            </CardHeader>
            <WorkVelocityAreaChart data={overview.velocitySeries ?? []} />
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Priority Split</CardTitle>
                <CardDescription>Active work urgency balance</CardDescription>
              </div>
            </CardHeader>
            <PriorityDonutChart data={overview.priorityBreakdown} />
          </Card>
        </div>
      </div>

      {/* Project Progress + Upcoming Deadlines & Active Blockers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>
                {isAdminView ? 'Project Progress & Health' : 'Your Project Context'}
              </CardTitle>
              <CardDescription>
                Live completion computed from project tasks
              </CardDescription>
            </div>
            <Link
              href="/projects"
              className="text-xs font-semibold text-nexora-brightBlue hover:text-white"
            >
              All Projects &rarr;
            </Link>
          </CardHeader>

          <div className="space-y-3">
            {overview.projectSummaries.length === 0 ? (
              <p className="text-xs text-nexora-textMuted">No active projects.</p>
            ) : (
              overview.projectSummaries.slice(0, 5).map((p) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className="block rounded-2xl border border-blue-400/20 bg-[#050E26]/75 p-3.5 transition hover:border-blue-300/45 hover:bg-[#09183D]/80"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-sm font-semibold text-white">
                      {p.name}
                    </span>
                    <ProjectHealthBadge health={p.health} />
                  </div>
                  <ProgressBar value={p.progress} showLabel />
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-400" />
                Upcoming Deadlines &amp; Blockers
              </CardTitle>
              <CardDescription>
                Items due soon or blocked across active work
              </CardDescription>
            </div>
          </CardHeader>

          <div className="space-y-2.5">
            {overview.activeBlockers.map((t) => (
              <Link
                key={`blk-${t.id}`}
                href={`/tasks/${t.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2.5 text-xs hover:bg-rose-500/20 transition"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-rose-100">{t.title}</p>
                  <p className="text-[11px] text-rose-200/80">
                    {t.project?.name ?? 'Independent'} &bull;{' '}
                    {t.assignedTo?.name ?? 'Unassigned'}
                  </p>
                </div>
                <TaskStatusBadge status={t.status} />
              </Link>
            ))}

            {overview.upcomingDeadlines.slice(0, 5).map((t) => (
              <Link
                key={`due-${t.id}`}
                href={`/tasks/${t.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-blue-400/20 bg-[#050E26]/75 px-3.5 py-2.5 text-xs hover:border-blue-300/45 transition"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">{t.title}</p>
                  <p className="text-[11px] text-nexora-textMuted">
                    Due {formatDate(t.dueDate)} &bull;{' '}
                    {t.project?.name ?? 'Independent'}
                  </p>
                </div>
                <TaskPriorityBadge priority={t.priority} />
              </Link>
            ))}

            {overview.activeBlockers.length === 0 &&
              overview.upcomingDeadlines.length === 0 && (
                <p className="text-xs text-nexora-textMuted">
                  No active blockers or imminent deadlines.
                </p>
              )}
          </div>
        </Card>
      </div>

      {/* Unified Admin Employee Workload & Team Performance + Recent Activity */}
      {isAdminView && overview.teamPerformance.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Employee Workload &amp; Team Performance</CardTitle>
              <CardDescription>
                Active assignments, overdue items, completed tasks, and daily updates logged
              </CardDescription>
            </div>
            <Link
              href="/team"
              className="text-xs font-semibold text-nexora-brightBlue hover:text-white"
            >
              Team Directory &rarr;
            </Link>
          </CardHeader>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-blue-400/20 text-xs uppercase text-nexora-textMuted">
                <tr>
                  <th className="py-2.5 pr-4">Team Member</th>
                  <th className="py-2.5 pr-4">Open Workload</th>
                  <th className="py-2.5 pr-4">Overdue</th>
                  <th className="py-2.5 pr-4">Blocked</th>
                  <th className="py-2.5 pr-4">Completed</th>
                  <th className="py-2.5">Daily Updates</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-400/10">
                {overview.teamPerformance.map((m) => (
                  <tr key={m.id} className="hover:bg-blue-500/[0.06]">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          name={m.name}
                          avatarUrl={m.avatarUrl}
                          size="sm"
                        />
                        <div>
                          <p className="text-xs font-semibold text-white">
                            {m.name}
                          </p>
                          <p className="text-[11px] text-nexora-textMuted">
                            {m.jobTitle ?? m.role}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs font-semibold text-nexora-brightBlue">
                      {m.workload?.openTasks ?? 0}
                    </td>
                    <td className="py-3 pr-4 text-xs font-semibold text-amber-300">
                      {m.workload?.overdueTasks ?? 0}
                    </td>
                    <td className="py-3 pr-4 text-xs font-semibold text-rose-300">
                      {m.workload?.blockedTasks ?? 0}
                    </td>
                    <td className="py-3 pr-4 text-xs font-semibold text-[#2AD88B]">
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

      {/* Recent Daily Updates + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Daily Work Updates</CardTitle>
              <CardDescription>
                Dated progress logged on active tasks
              </CardDescription>
            </div>
          </CardHeader>
          <div className="space-y-3">
            {overview.recentUpdates.length === 0 ? (
              <p className="text-xs text-nexora-textMuted">
                No daily updates logged yet.
              </p>
            ) : (
              overview.recentUpdates.slice(0, 5).map((u) => (
                <Link
                  key={u.id}
                  href={`/tasks/${u.taskId}`}
                  className="block rounded-2xl border border-blue-400/20 bg-[#050E26]/75 p-3 hover:border-blue-300/45 transition"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-white truncate">
                      {u.task.title}
                    </span>
                    <ReviewStatusBadge status={u.reviewStatus} />
                  </div>
                  <p className="text-xs text-nexora-textSecondary line-clamp-1">
                    {u.workCompleted}
                  </p>
                  <p className="mt-1 text-[11px] text-nexora-textMuted">
                    {u.author.name} &bull; {u.progress}% &bull;{' '}
                    {formatDate(u.updateDate)}
                  </p>
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-nexora-brightBlue" />
                Recent Activity
              </CardTitle>
              <CardDescription>
                Workspace audit stream across projects and tasks
              </CardDescription>
            </div>
          </CardHeader>

          <div className="space-y-2.5 max-h-72 overflow-y-auto">
            {overview.recentActivity.slice(0, 8).map((act) => (
              <div
                key={act.id}
                className="flex items-center justify-between gap-2 border-l-2 border-blue-400/40 pl-3 py-0.5 text-xs"
              >
                <p className="text-nexora-textSecondary truncate">
                  <span className="font-semibold text-white">
                    {act.actor?.name ?? 'System'}
                  </span>{' '}
                  {act.action.replace(/_/g, ' ').toLowerCase()}
                </p>
                <span className="text-[11px] text-nexora-textMuted shrink-0">
                  {formatDateTime(act.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <CreateTaskModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
      />
    </div>
  );
}
