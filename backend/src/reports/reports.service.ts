import { Injectable } from '@nestjs/common';
import {
  DailyUpdateReviewStatus,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
  TaskType,
  WorkspaceRole,
} from '@prisma/client';
import { AuthContextUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { computeProjectMetrics } from '../projects/projects.service';
import { UsersService } from '../users/users.service';

export interface ReportFilter {
  startDate?: string;
  endDate?: string;
  projectId?: string;
  assignedToId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  type?: TaskType;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  async getOverview(user: AuthContextUser) {
    const isAdminSide =
      user.role === WorkspaceRole.ADMIN || user.role === WorkspaceRole.MANAGER;
    const isOrgAdmin = user.role === WorkspaceRole.ADMIN;
    const now = new Date();
    const inSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const taskWhere = {
      workspaceId: user.workspaceId,
      archivedAt: null,
      ...(isOrgAdmin
        ? {}
        : user.role === WorkspaceRole.MANAGER
          ? {
              OR: [
                { assignedToId: user.id },
                { assignedById: user.id },
                {
                  project: {
                    OR: [
                      { managerId: user.id },
                      { members: { some: { userId: user.id } } },
                    ],
                  },
                },
              ],
            }
          : { assignedToId: user.id }),
    };

    const [tasks, projects, recentUpdates, recentActivity] = await Promise.all([
      this.prisma.task.findMany({
        where: taskWhere,
        include: {
          project: { select: { id: true, name: true } },
          assignedTo: { select: { id: true, name: true, avatarUrl: true } },
        },
        orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
      }),
      this.prisma.project.findMany({
        where: {
          workspaceId: user.workspaceId,
          archivedAt: null,
          ...(!isOrgAdmin
            ? {
                OR: [
                  { managerId: user.id },
                  { members: { some: { userId: user.id } } },
                  { tasks: { some: { assignedToId: user.id, archivedAt: null } } },
                ],
              }
            : {}),
        },
        include: {
          manager: { select: { id: true, name: true } },
          tasks: {
            where: { archivedAt: null },
            select: { status: true, dueDate: true, progress: true },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.dailyWorkUpdate.findMany({
        where: {
          workspaceId: user.workspaceId,
          ...(!isAdminSide ? { authorId: user.id } : {}),
        },
        include: {
          author: { select: { id: true, name: true, avatarUrl: true } },
          task: { select: { id: true, title: true, taskType: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.activityLog.findMany({
        where: { workspaceId: user.workspaceId },
        include: {
          actor: { select: { id: true, name: true, avatarUrl: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
    ]);

    const activeTasks = tasks.filter((t) => t.status !== TaskStatus.CANCELLED);
    const openTasks = activeTasks.filter((t) => t.status !== TaskStatus.DONE).length;
    const inProgressTasks = activeTasks.filter(
      (t) => t.status === TaskStatus.IN_PROGRESS,
    ).length;
    const inReviewTasks = activeTasks.filter(
      (t) => t.status === TaskStatus.IN_REVIEW,
    ).length;
    const completedTasks = activeTasks.filter(
      (t) => t.status === TaskStatus.DONE,
    ).length;
    const blockedTasks = activeTasks.filter(
      (t) => t.status === TaskStatus.BLOCKED,
    ).length;
    const overdueTasks = activeTasks.filter(
      (t) =>
        t.dueDate &&
        t.dueDate.getTime() < now.getTime() &&
        t.status !== TaskStatus.DONE,
    ).length;

    const averageProgress =
      activeTasks.length > 0
        ? Math.round(
            activeTasks.reduce((sum, t) => sum + t.progress, 0) / activeTasks.length,
          )
        : 0;

    const statusCounts: Record<string, number> = {
      TODO: 0,
      IN_PROGRESS: 0,
      IN_REVIEW: 0,
      BLOCKED: 0,
      DONE: 0,
    };
    const priorityCounts: Record<string, number> = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
      URGENT: 0,
    };
    for (const t of activeTasks) {
      if (t.status in statusCounts) statusCounts[t.status] += 1;
      if (t.priority in priorityCounts) priorityCounts[t.priority] += 1;
    }

    const projectSummaries = projects.map((p) => {
      const { health, stats } = computeProjectMetrics(p, p.tasks);
      return {
        id: p.id,
        name: p.name,
        status: p.status,
        dueDate: p.dueDate,
        manager: p.manager,
        progress: stats.computedProgress,
        health,
        stats,
      };
    });

    const upcomingDeadlines = activeTasks
      .filter(
        (t) =>
          t.status !== TaskStatus.DONE &&
          t.dueDate &&
          t.dueDate.getTime() <= inSevenDays.getTime(),
      )
      .slice(0, 8);

    const activeBlockers = activeTasks
      .filter((t) => t.status === TaskStatus.BLOCKED)
      .slice(0, 6);

    const awaitingReviewCount = await this.prisma.dailyWorkUpdate.count({
      where: {
        workspaceId: user.workspaceId,
        reviewStatus: DailyUpdateReviewStatus.PENDING,
        ...(!isAdminSide ? { authorId: user.id } : {}),
      },
    });

    const teamWorkload = isAdminSide
      ? await this.usersService.listWorkspaceUsers(user.workspaceId)
      : [];

    const teamPerformance = isAdminSide ? await this.getTeamReport(user) : [];

    // 7-day activity velocity series for FlowBuilder-style velocity area chart
    const velocitySeries = Array.from({ length: 7 }, (_, idx) => {
      const day = new Date(now.getTime() - (6 - idx) * 24 * 60 * 60 * 1000);
      const dayKey = day.toISOString().slice(0, 10);
      const label = day.toLocaleDateString('en-US', { weekday: 'short' });
      const count =
        recentUpdates.filter(
          (u) => u.updateDate.toISOString().slice(0, 10) === dayKey,
        ).length +
        activeTasks.filter(
          (t) => t.updatedAt.toISOString().slice(0, 10) === dayKey,
        ).length;
      return { label, count };
    });

    return {
      roleView: isAdminSide ? 'ADMIN' : 'EMPLOYEE',
      kpis: {
        activeProjects: projects.filter((p) => p.status === ProjectStatus.ACTIVE).length,
        totalProjects: projects.length,
        totalTasks: activeTasks.length,
        openTasks,
        inProgressTasks,
        inReviewTasks,
        completedTasks,
        overdueTasks,
        blockedTasks,
        projectTasksCount: activeTasks.filter((t) => t.taskType === TaskType.PROJECT)
          .length,
        independentTasksCount: activeTasks.filter(
          (t) => t.taskType === TaskType.INDEPENDENT,
        ).length,
        averageProgress,
        awaitingReviewCount,
      },
      statusBreakdown: Object.entries(statusCounts).map(([status, count]) => ({
        status,
        count,
      })),
      priorityBreakdown: Object.entries(priorityCounts).map(([priority, count]) => ({
        priority,
        count,
      })),
      velocitySeries,
      projectSummaries,
      upcomingDeadlines,
      activeBlockers,
      recentUpdates,
      recentActivity,
      teamWorkload,
      teamPerformance,
    };
  }

  async getProjectsReport(user: AuthContextUser) {
    const overview = await this.getOverview(user);
    return overview.projectSummaries;
  }

  async getTeamReport(user: AuthContextUser) {
    const members = await this.usersService.listWorkspaceUsers(user.workspaceId);
    const [completedCounts, updateCounts] = await Promise.all([
      this.prisma.task.groupBy({
        by: ['assignedToId'],
        where: {
          workspaceId: user.workspaceId,
          archivedAt: null,
          status: TaskStatus.DONE,
          assignedToId: { not: null },
        },
        _count: { id: true },
      }),
      this.prisma.dailyWorkUpdate.groupBy({
        by: ['authorId'],
        where: { workspaceId: user.workspaceId },
        _count: { id: true },
      }),
    ]);

    const completedMap = new Map(
      completedCounts.map((c) => [c.assignedToId!, c._count.id]),
    );
    const updatesMap = new Map(updateCounts.map((u) => [u.authorId, u._count.id]));

    return members.map((m) => ({
      ...m,
      completedTasks: completedMap.get(m.id) ?? 0,
      dailyUpdatesCount: updatesMap.get(m.id) ?? 0,
    }));
  }

  async getFilteredTasks(user: AuthContextUser, filter: ReportFilter) {
    const isAdmin = user.role === WorkspaceRole.ADMIN;
    const isManager = user.role === WorkspaceRole.MANAGER;

    return this.prisma.task.findMany({
      where: {
        workspaceId: user.workspaceId,
        archivedAt: null,
        ...(filter.projectId ? { projectId: filter.projectId } : {}),
        ...(filter.assignedToId
          ? { assignedToId: filter.assignedToId }
          : !isAdmin && !isManager
            ? { assignedToId: user.id }
            : {}),
        ...(isManager
          ? {
              OR: [
                { assignedToId: user.id },
                { assignedById: user.id },
                {
                  project: {
                    OR: [
                      { managerId: user.id },
                      { members: { some: { userId: user.id } } },
                    ],
                  },
                },
              ],
            }
          : {}),
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.priority ? { priority: filter.priority } : {}),
        ...(filter.type ? { taskType: filter.type } : {}),
        ...(filter.startDate || filter.endDate
          ? {
              dueDate: {
                ...(filter.startDate ? { gte: new Date(filter.startDate) } : {}),
                ...(filter.endDate ? { lte: new Date(filter.endDate) } : {}),
              },
            }
          : {}),
      },
      include: {
        project: { select: { id: true, name: true } },
        milestone: { select: { id: true, name: true } },
        assignedTo: { select: { id: true, name: true, email: true } },
        assignedBy: { select: { id: true, name: true } },
      },
      orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
    });
  }

  async exportTasksCsv(user: AuthContextUser, filter: ReportFilter): Promise<string> {
    const tasks = await this.getFilteredTasks(user, filter);
    const escape = (val: unknown) => {
      const s = val === null || val === undefined ? '' : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };

    const headers = [
      'ID',
      'Title',
      'Type',
      'Project',
      'Milestone',
      'Assignee',
      'Status',
      'Priority',
      'Progress (%)',
      'Due Date',
      'Updated At',
    ];

    const rows = tasks.map((t) => [
      escape(t.id),
      escape(t.title),
      escape(t.taskType),
      escape(t.project?.name ?? 'Independent'),
      escape(t.milestone?.name ?? ''),
      escape(t.assignedTo?.name ?? 'Unassigned'),
      escape(t.status),
      escape(t.priority),
      escape(t.progress),
      escape(t.dueDate ? t.dueDate.toISOString().slice(0, 10) : ''),
      escape(t.updatedAt.toISOString()),
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }
}
