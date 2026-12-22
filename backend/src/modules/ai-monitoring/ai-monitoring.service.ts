import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MonitoringReportStatus,
  MonitoringReportType,
  MilestoneStatus,
  Prisma,
  ProjectStatus,
  TaskStatus,
  TaskType,
  WorkspaceRole,
} from '@prisma/client';
import { ActivityLogsService } from '../../activity-logs/activity-logs.service';
import { AuthContextUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import {
  GenerateMonitoringReportDto,
  UpdateMonitoringSettingsDto,
} from './ai-monitoring.dto';

export interface AiMonitoringScheduleSettings {
  enabled: boolean;
  dailyEnabled: boolean;
  dailyHourUtc: number;
  weeklyEnabled: boolean;
  weeklyDayOfWeek: number;
  weeklyHourUtc: number;
  monthlyEnabled: boolean;
  monthlyDayOfMonth: number;
  monthlyHourUtc: number;
  employeeCanView: boolean;
  lastMonitoredAt: string | null;
}

export const DEFAULT_MONITORING_SETTINGS: AiMonitoringScheduleSettings = {
  enabled: true,
  dailyEnabled: true,
  dailyHourUtc: 18,
  weeklyEnabled: true,
  weeklyDayOfWeek: 5,
  weeklyHourUtc: 18,
  monthlyEnabled: true,
  monthlyDayOfMonth: 1,
  monthlyHourUtc: 9,
  employeeCanView: false,
  lastMonitoredAt: null,
};

export interface MonitoringMetrics {
  totalTasks: number;
  projectTasksCount: number;
  independentTasksCount: number;
  completedCount: number;
  completedInPeriodCount: number;
  inProgressCount: number;
  pendingCount: number;
  overdueCount: number;
  blockedCount: number;
  createdInPeriodCount: number;
  statusChangesInPeriodCount: number;
  assignmentsInPeriodCount: number;
  dailyUpdatesInPeriodCount: number;
  blockersReportedCount: number;
  activeProjectsCount: number;
  totalProjectsCount: number;
  progressingProjectsCount: number;
  delayedMilestonesCount: number;
}

export interface MonitoringSnapshot {
  reportType: MonitoringReportType;
  scope: 'WORKSPACE' | 'SCOPED';
  periodStart: string;
  periodEnd: string;
  metrics: MonitoringMetrics;
  completedWork: Array<{
    id: string;
    title: string;
    taskType: TaskType;
    projectName: string | null;
    assigneeName: string | null;
    progress: number;
  }>;
  inProgressWork: Array<{
    id: string;
    title: string;
    taskType: TaskType;
    status: TaskStatus;
    projectName: string | null;
    assigneeName: string | null;
    progress: number;
    dueDate: string | null;
  }>;
  pendingWork: Array<{
    id: string;
    title: string;
    taskType: TaskType;
    projectName: string | null;
    assigneeName: string | null;
    dueDate: string | null;
  }>;
  overdueTasks: Array<{
    id: string;
    title: string;
    taskType: TaskType;
    status: TaskStatus;
    projectName: string | null;
    assigneeName: string | null;
    dueDate: string;
    progress: number;
  }>;
  blockedTasks: Array<{
    id: string;
    title: string;
    taskType: TaskType;
    projectName: string | null;
    assigneeName: string | null;
    progress: number;
    reportedBlockers: string[];
  }>;
  projectsSummary: Array<{
    id: string;
    name: string;
    status: ProjectStatus;
    progress: number;
    totalTasks: number;
    completedTasks: number;
    overdueTasks: number;
    blockedTasks: number;
  }>;
  delayedMilestones: Array<{
    id: string;
    name: string;
    projectId: string;
    projectName: string;
    dueDate: string;
    status: MilestoneStatus;
    computedProgress: number;
  }>;
  recentDailyUpdates: Array<{
    id: string;
    taskId: string;
    taskTitle: string;
    authorName: string;
    updateDate: string;
    progress: number;
    workCompleted: string;
    remainingWork: string;
    blockers: string | null;
    reviewStatus: string;
  }>;
  importantActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    actorName: string;
    createdAt: string;
  }>;
  teamActivitySummary: Array<{
    userId: string;
    name: string;
    completedTasks: number;
    inProgressTasks: number;
    overdueTasks: number;
    dailyUpdatesCount: number;
  }>;
  needsManagerAttention: string[];
}

export interface AiAnalysisOutput {
  executiveSummary: string;
  sections: Array<{
    heading: string;
    items: string[];
  }>;
  highlights: string[];
  risksAndAttention: string[];
  recommendations: string[];
  analysisSource: 'OPENAI' | 'DETERMINISTIC_FALLBACK';
  model: string | null;
}

export interface StoredMonitoringReportContent {
  meta: {
    scope: 'WORKSPACE' | 'SCOPED';
    analysisSource: 'OPENAI' | 'DETERMINISTIC_FALLBACK';
    model: string | null;
    generatedByName: string;
  };
  metrics: MonitoringMetrics;
  analysis: AiAnalysisOutput;
  snapshot: MonitoringSnapshot;
}

@Injectable()
export class AiMonitoringService {
  private readonly logger = new Logger(AiMonitoringService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly activityLogs: ActivityLogsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private getOpenAiConfig() {
    const apiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    const model = this.config.get<string>('OPENAI_MODEL')?.trim() || 'gpt-4o-mini';
    const baseUrl = (
      this.config.get<string>('OPENAI_BASE_URL')?.trim() ||
      'https://api.openai.com/v1'
    ).replace(/\/+$/, '');
    return { apiKey, model, baseUrl };
  }

  extractSettings(workspaceSettings: unknown): AiMonitoringScheduleSettings {
    const raw =
      workspaceSettings && typeof workspaceSettings === 'object'
        ? (workspaceSettings as Record<string, unknown>).aiMonitoring
        : undefined;
    const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    return {
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_MONITORING_SETTINGS.enabled,
      dailyEnabled:
        typeof obj.dailyEnabled === 'boolean'
          ? obj.dailyEnabled
          : DEFAULT_MONITORING_SETTINGS.dailyEnabled,
      dailyHourUtc:
        typeof obj.dailyHourUtc === 'number'
          ? obj.dailyHourUtc
          : DEFAULT_MONITORING_SETTINGS.dailyHourUtc,
      weeklyEnabled:
        typeof obj.weeklyEnabled === 'boolean'
          ? obj.weeklyEnabled
          : DEFAULT_MONITORING_SETTINGS.weeklyEnabled,
      weeklyDayOfWeek:
        typeof obj.weeklyDayOfWeek === 'number'
          ? obj.weeklyDayOfWeek
          : DEFAULT_MONITORING_SETTINGS.weeklyDayOfWeek,
      weeklyHourUtc:
        typeof obj.weeklyHourUtc === 'number'
          ? obj.weeklyHourUtc
          : DEFAULT_MONITORING_SETTINGS.weeklyHourUtc,
      monthlyEnabled:
        typeof obj.monthlyEnabled === 'boolean'
          ? obj.monthlyEnabled
          : DEFAULT_MONITORING_SETTINGS.monthlyEnabled,
      monthlyDayOfMonth:
        typeof obj.monthlyDayOfMonth === 'number'
          ? obj.monthlyDayOfMonth
          : DEFAULT_MONITORING_SETTINGS.monthlyDayOfMonth,
      monthlyHourUtc:
        typeof obj.monthlyHourUtc === 'number'
          ? obj.monthlyHourUtc
          : DEFAULT_MONITORING_SETTINGS.monthlyHourUtc,
      employeeCanView:
        typeof obj.employeeCanView === 'boolean'
          ? obj.employeeCanView
          : DEFAULT_MONITORING_SETTINGS.employeeCanView,
      lastMonitoredAt:
        typeof obj.lastMonitoredAt === 'string' ? obj.lastMonitoredAt : null,
    };
  }

  computeNextScheduledReport(
    settings: AiMonitoringScheduleSettings,
    now = new Date(),
  ): { reportType: MonitoringReportType; scheduledFor: string } | null {
    if (!settings.enabled) return null;

    const candidates: Array<{ reportType: MonitoringReportType; date: Date }> = [];

    if (settings.dailyEnabled) {
      const next = new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate(),
          settings.dailyHourUtc,
          0,
          0,
          0,
        ),
      );
      if (next.getTime() <= now.getTime()) {
        next.setUTCDate(next.getUTCDate() + 1);
      }
      candidates.push({ reportType: MonitoringReportType.DAILY, date: next });
    }

    if (settings.weeklyEnabled) {
      const next = new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate(),
          settings.weeklyHourUtc,
          0,
          0,
          0,
        ),
      );
      const dayDiff = (settings.weeklyDayOfWeek - next.getUTCDay() + 7) % 7;
      next.setUTCDate(next.getUTCDate() + dayDiff);
      if (next.getTime() <= now.getTime()) {
        next.setUTCDate(next.getUTCDate() + 7);
      }
      candidates.push({ reportType: MonitoringReportType.WEEKLY, date: next });
    }

    if (settings.monthlyEnabled) {
      const next = new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          settings.monthlyDayOfMonth,
          settings.monthlyHourUtc,
          0,
          0,
          0,
        ),
      );
      if (next.getTime() <= now.getTime()) {
        next.setUTCMonth(next.getUTCMonth() + 1);
      }
      candidates.push({ reportType: MonitoringReportType.MONTHLY, date: next });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.date.getTime() - b.date.getTime());
    return {
      reportType: candidates[0].reportType,
      scheduledFor: candidates[0].date.toISOString(),
    };
  }

  getPeriodBounds(reportType: MonitoringReportType, periodEndInput?: string) {
    const end = periodEndInput ? new Date(periodEndInput) : new Date();
    const start = new Date(end.getTime());
    if (reportType === MonitoringReportType.DAILY) {
      start.setTime(end.getTime() - 24 * 60 * 60 * 1000);
    } else if (reportType === MonitoringReportType.WEEKLY) {
      start.setTime(end.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else {
      start.setTime(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    }
    return { periodStart: start, periodEnd: end };
  }

  private async getWorkspaceSettings(workspaceId: string) {
    const ws = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, name: true, settings: true },
    });
    if (!ws) throw new NotFoundException('Workspace not found.');
    return {
      workspace: ws,
      settings: this.extractSettings(ws.settings),
    };
  }

  async assertReportAccess(user: AuthContextUser) {
    const { settings } = await this.getWorkspaceSettings(user.workspaceId);
    if (user.role === WorkspaceRole.EMPLOYEE && !settings.employeeCanView) {
      throw new ForbiddenException(
        'AI Monitoring reports are restricted to workspace administrators and managers.',
      );
    }
    return settings;
  }

  /**
   * Read-only collection of actual Nexora database records.
   * Never mutates tasks, assignments, deadlines, or employee records.
   */
  async collectMonitoringSnapshot(
    workspaceId: string,
    reportType: MonitoringReportType,
    periodStart: Date,
    periodEnd: Date,
    scopedToUser?: { id: string; role: WorkspaceRole },
  ): Promise<MonitoringSnapshot> {
    const isScopedManager = scopedToUser?.role === WorkspaceRole.MANAGER;
    const scope: 'WORKSPACE' | 'SCOPED' = isScopedManager ? 'SCOPED' : 'WORKSPACE';

    const projectWhere: Prisma.ProjectWhereInput = {
      workspaceId,
      archivedAt: null,
      ...(isScopedManager
        ? {
            OR: [
              { managerId: scopedToUser.id },
              { members: { some: { userId: scopedToUser.id } } },
            ],
          }
        : {}),
    };

    const taskWhere: Prisma.TaskWhereInput = {
      workspaceId,
      archivedAt: null,
      ...(isScopedManager
        ? {
            OR: [
              { assignedToId: scopedToUser.id },
              { assignedById: scopedToUser.id },
              {
                project: {
                  OR: [
                    { managerId: scopedToUser.id },
                    { members: { some: { userId: scopedToUser.id } } },
                  ],
                },
              },
            ],
          }
        : {}),
    };

    const [projects, tasks, dailyUpdates, activityLogs] = await Promise.all([
      this.prisma.project.findMany({
        where: projectWhere,
        include: {
          milestones: {
            include: {
              tasks: {
                where: { archivedAt: null },
                select: { id: true, status: true, progress: true },
              },
            },
          },
          tasks: {
            where: { archivedAt: null },
            select: { id: true, status: true, progress: true, dueDate: true },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.task.findMany({
        where: taskWhere,
        include: {
          project: { select: { id: true, name: true } },
          assignedTo: { select: { id: true, name: true } },
          dailyUpdates: {
            where: {
              updateDate: { gte: periodStart, lte: periodEnd },
            },
            select: { blockers: true, updateDate: true },
            orderBy: { updateDate: 'desc' },
          },
        },
        orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
      }),
      this.prisma.dailyWorkUpdate.findMany({
        where: {
          workspaceId,
          createdAt: { gte: periodStart, lte: periodEnd },
          ...(isScopedManager ? { task: taskWhere } : {}),
        },
        include: {
          author: { select: { id: true, name: true } },
          task: { select: { id: true, title: true, taskType: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.activityLog.findMany({
        where: {
          workspaceId,
          createdAt: { gte: periodStart, lte: periodEnd },
          ...(isScopedManager
            ? {
                entityType: {
                  in: ['TASK', 'DAILY_UPDATE', 'PROJECT', 'MILESTONE', 'SUBTASK'],
                },
                OR: [{ actorId: scopedToUser.id }],
              }
            : {}),
        },
        include: {
          actor: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
    ]);

    const nowMs = periodEnd.getTime();
    const activeTasks = tasks.filter((t) => t.status !== TaskStatus.CANCELLED);

    // Filter activities to scoped manager tasks/projects as well when scoped
    const permittedProjectIds = new Set(projects.map((p) => p.id));
    const permittedTaskIds = new Set(tasks.map((t) => t.id));
    const scopedActivities = isScopedManager
      ? activityLogs.filter(
          (a) =>
            (a.entityType === 'PROJECT' && permittedProjectIds.has(a.entityId)) ||
            (a.entityType === 'TASK' && permittedTaskIds.has(a.entityId)) ||
            a.actorId === scopedToUser.id,
        )
      : activityLogs;

    const projectTasks = activeTasks.filter((t) => t.taskType === TaskType.PROJECT);
    const independentTasks = activeTasks.filter(
      (t) => t.taskType === TaskType.INDEPENDENT,
    );

    const completedTasksAll = activeTasks.filter((t) => t.status === TaskStatus.DONE);
    const completedInPeriod = completedTasksAll.filter(
      (t) => t.updatedAt.getTime() >= periodStart.getTime() && t.updatedAt.getTime() <= nowMs,
    );
    const inProgressTasks = activeTasks.filter(
      (t) => t.status === TaskStatus.IN_PROGRESS || t.status === TaskStatus.IN_REVIEW,
    );
    const pendingTasks = activeTasks.filter((t) => t.status === TaskStatus.TODO);
    const overdueTasksList = activeTasks.filter(
      (t) =>
        t.dueDate &&
        t.dueDate.getTime() < nowMs &&
        t.status !== TaskStatus.DONE,
    );
    const blockedTasksList = activeTasks.filter(
      (t) =>
        t.status === TaskStatus.BLOCKED ||
        t.dailyUpdates.some((u) => Boolean(u.blockers?.trim())),
    );

    const createdInPeriodCount = activeTasks.filter(
      (t) =>
        t.createdAt.getTime() >= periodStart.getTime() &&
        t.createdAt.getTime() <= nowMs,
    ).length;

    const statusChangesInPeriodCount = scopedActivities.filter((a) => {
      if (a.action !== 'TASK_UPDATED') return false;
      const before = a.beforeMetadata as Record<string, unknown> | null;
      const after = a.afterMetadata as Record<string, unknown> | null;
      return before?.status !== undefined && after?.status !== undefined && before.status !== after.status;
    }).length;

    const assignmentsInPeriodCount = scopedActivities.filter(
      (a) => a.action === 'TASK_REASSIGNED' || a.action === 'TASK_CREATED',
    ).length;

    const blockersReportedCount = dailyUpdates.filter((u) =>
      Boolean(u.blockers?.trim()),
    ).length;

    const projectsSummary = projects.map((p) => {
      const pActive = p.tasks.filter((t) => t.status !== TaskStatus.CANCELLED);
      const total = pActive.length;
      const completed = pActive.filter((t) => t.status === TaskStatus.DONE).length;
      const overdue = pActive.filter(
        (t) => t.dueDate && t.dueDate.getTime() < nowMs && t.status !== TaskStatus.DONE,
      ).length;
      const blocked = pActive.filter((t) => t.status === TaskStatus.BLOCKED).length;
      const progress =
        total > 0
          ? Math.round(pActive.reduce((s, t) => s + t.progress, 0) / total)
          : p.progress;
      return {
        id: p.id,
        name: p.name,
        status: p.status,
        progress,
        totalTasks: total,
        completedTasks: completed,
        overdueTasks: overdue,
        blockedTasks: blocked,
      };
    });

    const delayedMilestones = projects.flatMap((p) =>
      p.milestones
        .filter(
          (m) =>
            m.dueDate &&
            m.dueDate.getTime() < nowMs &&
            m.status !== MilestoneStatus.COMPLETED,
        )
        .map((m) => {
          const mActive = m.tasks.filter((t) => t.status !== TaskStatus.CANCELLED);
          const computedProgress =
            mActive.length > 0
              ? Math.round(mActive.reduce((s, t) => s + t.progress, 0) / mActive.length)
              : 0;
          return {
            id: m.id,
            name: m.name,
            projectId: p.id,
            projectName: p.name,
            dueDate: m.dueDate!.toISOString().slice(0, 10),
            status: m.status,
            computedProgress,
          };
        }),
    );

    const activeProjectsCount = projects.filter(
      (p) => p.status === ProjectStatus.ACTIVE,
    ).length;
    const progressingProjectsCount = projectsSummary.filter(
      (p) => p.status === ProjectStatus.ACTIVE && p.progress > 0 && p.progress < 100,
    ).length;

    // Build exact per-member summary from observed task & update records only
    const memberMap = new Map<
      string,
      {
        userId: string;
        name: string;
        completedTasks: number;
        inProgressTasks: number;
        overdueTasks: number;
        dailyUpdatesCount: number;
      }
    >();

    for (const t of activeTasks) {
      if (!t.assignedTo) continue;
      const entry = memberMap.get(t.assignedTo.id) ?? {
        userId: t.assignedTo.id,
        name: t.assignedTo.name,
        completedTasks: 0,
        inProgressTasks: 0,
        overdueTasks: 0,
        dailyUpdatesCount: 0,
      };
      if (t.status === TaskStatus.DONE) entry.completedTasks += 1;
      if (t.status === TaskStatus.IN_PROGRESS || t.status === TaskStatus.IN_REVIEW) {
        entry.inProgressTasks += 1;
      }
      if (t.dueDate && t.dueDate.getTime() < nowMs && t.status !== TaskStatus.DONE) {
        entry.overdueTasks += 1;
      }
      memberMap.set(t.assignedTo.id, entry);
    }

    for (const u of dailyUpdates) {
      const entry = memberMap.get(u.author.id) ?? {
        userId: u.author.id,
        name: u.author.name,
        completedTasks: 0,
        inProgressTasks: 0,
        overdueTasks: 0,
        dailyUpdatesCount: 0,
      };
      entry.dailyUpdatesCount += 1;
      memberMap.set(u.author.id, entry);
    }

    const needsManagerAttention: string[] = [];
    for (const t of overdueTasksList.slice(0, 8)) {
      needsManagerAttention.push(
        `Overdue task: "${t.title}" (${t.project?.name ?? 'Independent'}, due ${t.dueDate!.toISOString().slice(0, 10)}, assignee: ${t.assignedTo?.name ?? 'Unassigned'}).`,
      );
    }
    for (const t of blockedTasksList.slice(0, 8)) {
      const blockerTexts = t.dailyUpdates
        .map((u) => u.blockers?.trim())
        .filter(Boolean) as string[];
      const suffix =
        blockerTexts.length > 0 ? ` — Reported blocker: "${blockerTexts[0]}"` : '';
      needsManagerAttention.push(
        `Blocked task: "${t.title}" (${t.project?.name ?? 'Independent'})${suffix}`,
      );
    }
    for (const m of delayedMilestones.slice(0, 5)) {
      needsManagerAttention.push(
        `Delayed milestone: "${m.name}" in ${m.projectName} (due ${m.dueDate}, ${m.computedProgress}% complete).`,
      );
    }

    const metrics: MonitoringMetrics = {
      totalTasks: activeTasks.length,
      projectTasksCount: projectTasks.length,
      independentTasksCount: independentTasks.length,
      completedCount: completedTasksAll.length,
      completedInPeriodCount: completedInPeriod.length,
      inProgressCount: inProgressTasks.length,
      pendingCount: pendingTasks.length,
      overdueCount: overdueTasksList.length,
      blockedCount: activeTasks.filter((t) => t.status === TaskStatus.BLOCKED).length,
      createdInPeriodCount,
      statusChangesInPeriodCount,
      assignmentsInPeriodCount,
      dailyUpdatesInPeriodCount: dailyUpdates.length,
      blockersReportedCount,
      activeProjectsCount,
      totalProjectsCount: projects.length,
      progressingProjectsCount,
      delayedMilestonesCount: delayedMilestones.length,
    };

    return {
      reportType,
      scope,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      metrics,
      completedWork: completedInPeriod.slice(0, 20).map((t) => ({
        id: t.id,
        title: t.title,
        taskType: t.taskType,
        projectName: t.project?.name ?? null,
        assigneeName: t.assignedTo?.name ?? null,
        progress: t.progress,
      })),
      inProgressWork: inProgressTasks.slice(0, 20).map((t) => ({
        id: t.id,
        title: t.title,
        taskType: t.taskType,
        status: t.status,
        projectName: t.project?.name ?? null,
        assigneeName: t.assignedTo?.name ?? null,
        progress: t.progress,
        dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
      })),
      pendingWork: pendingTasks.slice(0, 20).map((t) => ({
        id: t.id,
        title: t.title,
        taskType: t.taskType,
        projectName: t.project?.name ?? null,
        assigneeName: t.assignedTo?.name ?? null,
        dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
      })),
      overdueTasks: overdueTasksList.slice(0, 20).map((t) => ({
        id: t.id,
        title: t.title,
        taskType: t.taskType,
        status: t.status,
        projectName: t.project?.name ?? null,
        assigneeName: t.assignedTo?.name ?? null,
        dueDate: t.dueDate!.toISOString().slice(0, 10),
        progress: t.progress,
      })),
      blockedTasks: blockedTasksList.slice(0, 20).map((t) => ({
        id: t.id,
        title: t.title,
        taskType: t.taskType,
        projectName: t.project?.name ?? null,
        assigneeName: t.assignedTo?.name ?? null,
        progress: t.progress,
        reportedBlockers: t.dailyUpdates
          .map((u) => u.blockers?.trim())
          .filter(Boolean) as string[],
      })),
      projectsSummary: projectsSummary.slice(0, 20),
      delayedMilestones: delayedMilestones.slice(0, 15),
      recentDailyUpdates: dailyUpdates.slice(0, 25).map((u) => ({
        id: u.id,
        taskId: u.taskId,
        taskTitle: u.task.title,
        authorName: u.author.name,
        updateDate: u.updateDate.toISOString().slice(0, 10),
        progress: u.progress,
        workCompleted: u.workCompleted,
        remainingWork: u.remainingWork,
        blockers: u.blockers,
        reviewStatus: u.reviewStatus,
      })),
      importantActivities: scopedActivities.slice(0, 25).map((a) => ({
        id: a.id,
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        actorName: a.actor?.name ?? 'System',
        createdAt: a.createdAt.toISOString(),
      })),
      teamActivitySummary: Array.from(memberMap.values()).slice(0, 25),
      needsManagerAttention,
    };
  }

  private buildDeterministicAnalysis(
    snapshot: MonitoringSnapshot,
    reason?: string,
  ): AiAnalysisOutput {
    const m = snapshot.metrics;
    const periodLabel = `${snapshot.periodStart.slice(0, 10)} to ${snapshot.periodEnd.slice(0, 10)}`;
    const hasData =
      m.totalTasks > 0 || m.totalProjectsCount > 0 || m.dailyUpdatesInPeriodCount > 0;

    if (!hasData) {
      return {
        executiveSummary: `No active projects, tasks, or daily work updates were recorded for the ${snapshot.reportType.toLowerCase()} monitoring window (${periodLabel}).${reason ? ` (${reason})` : ''}`,
        sections: [
          {
            heading: 'Activity Summary',
            items: ['No recorded task, project, or daily update activity exists in this workspace yet.'],
          },
        ],
        highlights: ['Database monitoring completed successfully with zero active items.'],
        risksAndAttention: ['No overdue tasks or blockers recorded.'],
        recommendations: ['Create projects or independent tasks and log daily updates to populate monitoring reports.'],
        analysisSource: 'DETERMINISTIC_FALLBACK',
        model: null,
      };
    }

    const executiveSummary =
      `${snapshot.reportType} monitoring summary (${periodLabel}): ` +
      `${m.totalTasks} active tasks (${m.projectTasksCount} project, ${m.independentTasksCount} independent) across ${m.activeProjectsCount} active projects. ` +
      `${m.completedCount} completed (${m.completedInPeriodCount} updated to completed in period), ${m.inProgressCount} in progress, ${m.pendingCount} pending, ${m.overdueCount} overdue, and ${m.blockedCount} blocked. ` +
      `${m.dailyUpdatesInPeriodCount} daily employee updates logged with ${m.blockersReportedCount} blocker report(s).` +
      (reason ? ` [Generated from exact database records: ${reason}]` : '');

    const sections: Array<{ heading: string; items: string[] }> = [];

    if (snapshot.reportType === MonitoringReportType.DAILY) {
      sections.push(
        {
          heading: 'Daily Work Summary & Completed Tasks',
          items:
            snapshot.completedWork.length > 0
              ? snapshot.completedWork.map(
                  (t) =>
                    `${t.title} (${t.projectName ?? 'Independent'}) — ${t.assigneeName ?? 'Unassigned'}`,
                )
              : ['No tasks were marked completed during this daily window.'],
        },
        {
          heading: 'In Progress & Pending Work',
          items: [
            `${m.inProgressCount} task(s) currently in progress or in review.`,
            `${m.pendingCount} task(s) remaining pending (To Do).`,
            ...snapshot.inProgressWork
              .slice(0, 8)
              .map(
                (t) =>
                  `${t.title} (${t.progress}%, ${t.status}, ${t.projectName ?? 'Independent'})`,
              ),
          ],
        },
        {
          heading: 'Overdue Tasks & Reported Blockers',
          items: [
            ...(snapshot.overdueTasks.length > 0
              ? snapshot.overdueTasks.map(
                  (t) =>
                    `OVERDUE: ${t.title} — due ${t.dueDate} (${t.assigneeName ?? 'Unassigned'}, ${t.progress}%)`,
                )
              : ['No overdue tasks detected.']),
            ...(snapshot.blockedTasks.length > 0
              ? snapshot.blockedTasks.map(
                  (t) =>
                    `BLOCKED: ${t.title}${t.reportedBlockers[0] ? ` — "${t.reportedBlockers[0]}"` : ''}`,
                )
              : ['No blocked tasks detected.']),
          ],
        },
        {
          heading: 'Important Activity Changes',
          items:
            snapshot.importantActivities.length > 0
              ? snapshot.importantActivities
                  .slice(0, 10)
                  .map(
                    (a) =>
                      `${a.actorName}: ${a.action.replace(/_/g, ' ').toLowerCase()} (${a.entityType})`,
                  )
              : ['No activity log changes recorded in this period.'],
        },
      );
    } else if (snapshot.reportType === MonitoringReportType.WEEKLY) {
      sections.push(
        {
          heading: 'Weekly Project & Milestone Status',
          items:
            snapshot.projectsSummary.length > 0
              ? snapshot.projectsSummary.map(
                  (p) =>
                    `${p.name} — ${p.progress}% complete (${p.completedTasks}/${p.totalTasks} tasks done, ${p.overdueTasks} overdue, ${p.blockedTasks} blocked)`,
                )
              : ['No active projects recorded.'],
        },
        {
          heading: 'Weekly Task Completion & Delayed Work',
          items: [
            `${m.completedInPeriodCount} task(s) completed during the week; ${m.createdInPeriodCount} new task(s) created.`,
            `${m.delayedMilestonesCount} delayed milestone(s) and ${m.overdueCount} overdue task(s).`,
            ...snapshot.delayedMilestones.map(
              (ms) =>
                `Delayed milestone: ${ms.name} (${ms.projectName}) — due ${ms.dueDate}, ${ms.computedProgress}% complete`,
            ),
          ],
        },
        {
          heading: 'Team Activity Summary',
          items:
            snapshot.teamActivitySummary.length > 0
              ? snapshot.teamActivitySummary.map(
                  (tm) =>
                    `${tm.name}: ${tm.completedTasks} completed, ${tm.inProgressTasks} in progress, ${tm.overdueTasks} overdue, ${tm.dailyUpdatesCount} daily updates`,
                )
              : ['No assigned team activity recorded in this window.'],
        },
      );
    } else {
      sections.push(
        {
          heading: 'Monthly Project Delivery Status',
          items:
            snapshot.projectsSummary.length > 0
              ? snapshot.projectsSummary.map(
                  (p) =>
                    `${p.name} [${p.status}] — ${p.progress}% complete (${p.completedTasks}/${p.totalTasks} done, ${p.overdueTasks} overdue)`,
                )
              : ['No projects tracked in this workspace.'],
        },
        {
          heading: 'Completed vs Pending Work',
          items: [
            `Completed tasks: ${m.completedCount} (${m.completedInPeriodCount} in the last 30 days).`,
            `In progress: ${m.inProgressCount}; Pending (To Do): ${m.pendingCount}.`,
            `Project tasks: ${m.projectTasksCount}; Independent tasks: ${m.independentTasksCount}.`,
            `Daily progress updates recorded: ${m.dailyUpdatesInPeriodCount} (${m.blockersReportedCount} with blockers).`,
          ],
        },
        {
          heading: 'Observed Risks & Trends',
          items: [
            `${m.overdueCount} overdue task(s) and ${m.delayedMilestonesCount} delayed milestone(s) require tracking.`,
            `${m.blockedCount} blocked task(s) currently recorded.`,
            `${m.statusChangesInPeriodCount} status transition(s) and ${m.assignmentsInPeriodCount} assignment/creation events recorded.`,
          ],
        },
      );
    }

    const recommendations: string[] = [];
    if (m.overdueCount > 0) {
      recommendations.push(
        `Review ${m.overdueCount} overdue task(s) with assigned owners to confirm updated delivery plans.`,
      );
    }
    if (m.blockedCount > 0 || m.blockersReportedCount > 0) {
      recommendations.push(
        `Address ${m.blockedCount} blocked task(s) and review reported blockers in daily work updates.`,
      );
    }
    if (m.delayedMilestonesCount > 0) {
      recommendations.push(
        `Reassess scope or timelines for ${m.delayedMilestonesCount} delayed milestone(s).`,
      );
    }
    if (recommendations.length === 0) {
      recommendations.push(
        'All tracked tasks and milestones show no recorded overdue or blocker conditions in this period.',
      );
    }

    return {
      executiveSummary,
      sections,
      highlights: [
        `${m.completedInPeriodCount} task(s) completed in this period (${m.completedCount} total completed).`,
        `${m.progressingProjectsCount} of ${m.activeProjectsCount} active project(s) show recorded progress between 1% and 99%.`,
        `${m.dailyUpdatesInPeriodCount} daily work update(s) logged across project and independent tasks.`,
      ],
      risksAndAttention:
        snapshot.needsManagerAttention.length > 0
          ? snapshot.needsManagerAttention
          : ['No overdue tasks, blocked tasks, or delayed milestones detected in database records.'],
      recommendations,
      analysisSource: 'DETERMINISTIC_FALLBACK',
      model: null,
    };
  }

  private async callOpenAiAnalysis(
    snapshot: MonitoringSnapshot,
  ): Promise<{ analysis: AiAnalysisOutput; status: MonitoringReportStatus; errorMessage: string | null }> {
    const { apiKey, model, baseUrl } = this.getOpenAiConfig();

    if (!apiKey) {
      return {
        analysis: this.buildDeterministicAnalysis(
          snapshot,
          'OPENAI_API_KEY is not configured; report generated directly from exact Nexora database records.',
        ),
        status: MonitoringReportStatus.FALLBACK,
        errorMessage: 'OPENAI_API_KEY is not configured.',
      };
    }

    const systemPrompt =
      'You are the single Nexora AI Monitoring Agent. ' +
      'Analyze the provided factual JSON snapshot of Nexora project tasks, independent tasks, milestones, daily employee updates, blockers, and activity logs. ' +
      'CRITICAL RULES: Base every claim strictly on the supplied database records. Never invent employee activities, progress percentages, task names, or reasons for delays. ' +
      'If a section has no records, explicitly say no records exist for that period. ' +
      'Never suggest automatically changing assignments, deadlines, or employee records without manager review. ' +
      'Return valid JSON with keys: ' +
      'executiveSummary (string), ' +
      'sections (array of { heading: string, items: string[] }), ' +
      'highlights (string[]), ' +
      'risksAndAttention (string[]), ' +
      'recommendations (string[]).';

    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: `Generate a ${snapshot.reportType} monitoring report from this exact Nexora database snapshot:\n${JSON.stringify(snapshot)}`,
            },
          ],
        }),
        signal: AbortSignal.timeout(30_000),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`OpenAI API returned HTTP ${response.status}: ${errText.slice(0, 180)}`);
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = data.choices?.[0]?.message?.content;
      if (!rawContent) {
        throw new Error('OpenAI API returned an empty completion.');
      }

      const parsed = JSON.parse(rawContent) as Partial<AiAnalysisOutput>;
      if (!parsed.executiveSummary || !Array.isArray(parsed.sections)) {
        throw new Error('OpenAI API response did not match expected report schema.');
      }

      return {
        analysis: {
          executiveSummary: String(parsed.executiveSummary),
          sections: parsed.sections.map((s) => ({
            heading: String(s.heading ?? 'Summary'),
            items: Array.isArray(s.items) ? s.items.map(String) : [],
          })),
          highlights: Array.isArray(parsed.highlights)
            ? parsed.highlights.map(String)
            : [],
          risksAndAttention: Array.isArray(parsed.risksAndAttention)
            ? parsed.risksAndAttention.map(String)
            : [],
          recommendations: Array.isArray(parsed.recommendations)
            ? parsed.recommendations.map(String)
            : [],
          analysisSource: 'OPENAI',
          model,
        },
        status: MonitoringReportStatus.COMPLETED,
        errorMessage: null,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown OpenAI error';
      this.logger.warn(`OpenAI analysis failed, using factual DB fallback: ${msg}`);
      return {
        analysis: this.buildDeterministicAnalysis(
          snapshot,
          `OpenAI API unavailable (${msg}); generated directly from exact Nexora database records.`,
        ),
        status: MonitoringReportStatus.FALLBACK,
        errorMessage: msg,
      };
    }
  }

  async generateReport(
    workspaceId: string,
    dto: GenerateMonitoringReportDto,
    options: {
      triggerSource: 'MANUAL' | 'SCHEDULED';
      actor?: AuthContextUser;
    },
  ) {
    if (options.actor && options.actor.role === WorkspaceRole.EMPLOYEE) {
      throw new ForbiddenException(
        'Employees cannot trigger workspace AI monitoring reports.',
      );
    }

    const { periodStart, periodEnd } = this.getPeriodBounds(
      dto.reportType,
      dto.periodEnd,
    );

    const snapshot = await this.collectMonitoringSnapshot(
      workspaceId,
      dto.reportType,
      periodStart,
      periodEnd,
      options.actor ? { id: options.actor.id, role: options.actor.role } : undefined,
    );

    const { analysis, status, errorMessage } = await this.callOpenAiAnalysis(snapshot);

    const content: StoredMonitoringReportContent = {
      meta: {
        scope: snapshot.scope,
        analysisSource: analysis.analysisSource,
        model: analysis.model,
        generatedByName: options.actor?.name ?? 'Nexora AI Monitoring Scheduler',
      },
      metrics: snapshot.metrics,
      analysis,
      snapshot,
    };

    const generatedAt = new Date();

    const report = await this.prisma.aiMonitoringReport.create({
      data: {
        workspaceId,
        reportType: dto.reportType,
        periodStart,
        periodEnd,
        content: content as unknown as Prisma.InputJsonValue,
        summaryText: analysis.executiveSummary,
        status,
        triggerSource: options.triggerSource,
        generatedById: options.actor?.id ?? null,
        errorMessage,
        generatedAt,
      },
      include: {
        generatedBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    // Update lastMonitoredAt inside Workspace.settings.aiMonitoring
    const ws = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { settings: true },
    });
    const currentSettingsObj =
      ws?.settings && typeof ws.settings === 'object'
        ? (ws.settings as Record<string, unknown>)
        : {};
    const existingAi = this.extractSettings(currentSettingsObj);
    await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        settings: {
          ...currentSettingsObj,
          aiMonitoring: {
            ...existingAi,
            lastMonitoredAt: generatedAt.toISOString(),
          },
        } as unknown as Prisma.InputJsonValue,
      },
    });

    await this.activityLogs.record({
      workspaceId,
      actorId: options.actor?.id ?? null,
      entityType: 'AI_MONITORING_REPORT',
      entityId: report.id,
      action: 'AI_REPORT_GENERATED',
      afterMetadata: {
        reportType: report.reportType,
        triggerSource: options.triggerSource,
        status: report.status,
        analysisSource: analysis.analysisSource,
        totalTasks: snapshot.metrics.totalTasks,
      },
    });

    this.realtime.emitToWorkspace(workspaceId, 'workspace:refresh', {
      entity: 'AI_MONITORING_REPORT',
      id: report.id,
    });

    return report;
  }

  private sanitizeReportForEmployee<
    T extends { content: unknown; errorMessage?: string | null },
  >(report: T): T {
    const content = report.content as Partial<StoredMonitoringReportContent> | null;
    if (!content) return report;

    const sanitized: Partial<StoredMonitoringReportContent> = {
      meta: content.meta,
      metrics: content.metrics,
      analysis: content.analysis
        ? {
            executiveSummary: content.analysis.executiveSummary,
            sections: content.analysis.sections.filter(
              (s) => !/team activity|risks|manager/i.test(s.heading),
            ),
            highlights: content.analysis.highlights,
            risksAndAttention: [],
            recommendations: [],
            analysisSource: content.analysis.analysisSource,
            model: content.analysis.model,
          }
        : undefined,
    };

    return {
      ...report,
      errorMessage: null,
      content: sanitized,
    };
  }

  async listReports(
    user: AuthContextUser,
    filters?: { reportType?: MonitoringReportType; limit?: number },
  ) {
    await this.assertReportAccess(user);

    const where: Prisma.AiMonitoringReportWhereInput = {
      workspaceId: user.workspaceId,
      ...(filters?.reportType ? { reportType: filters.reportType } : {}),
      ...(user.role === WorkspaceRole.MANAGER
        ? {
            OR: [
              { generatedById: user.id },
              { triggerSource: 'SCHEDULED' },
            ],
          }
        : user.role === WorkspaceRole.EMPLOYEE
          ? { triggerSource: 'SCHEDULED' }
          : {}),
    };

    const reports = await this.prisma.aiMonitoringReport.findMany({
      where,
      include: {
        generatedBy: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { generatedAt: 'desc' },
      take: Math.min(filters?.limit ?? 30, 100),
    });

    if (user.role === WorkspaceRole.EMPLOYEE) {
      return reports.map((r) => this.sanitizeReportForEmployee(r));
    }

    if (user.role === WorkspaceRole.MANAGER) {
      return this.redactScheduledReportsForManager(user, reports);
    }

    return reports;
  }

  private async redactScheduledReportsForManager<
    T extends { triggerSource: string; generatedById: string | null; content: unknown },
  >(user: AuthContextUser, reports: T[]): Promise<T[]> {
    const hasForeignScheduled = reports.some(
      (r) => r.triggerSource === 'SCHEDULED' && r.generatedById !== user.id,
    );
    if (!hasForeignScheduled) return reports;

    const [permittedProjects, permittedTasks] = await Promise.all([
      this.prisma.project.findMany({
        where: {
          workspaceId: user.workspaceId,
          OR: [
            { managerId: user.id },
            { members: { some: { userId: user.id } } },
          ],
        },
        select: { id: true },
      }),
      this.prisma.task.findMany({
        where: {
          workspaceId: user.workspaceId,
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
        },
        select: { id: true },
      }),
    ]);

    const pIds = new Set(permittedProjects.map((p) => p.id));
    const tIds = new Set(permittedTasks.map((t) => t.id));

    return reports.map((r) => {
      if (r.generatedById === user.id || r.triggerSource !== 'SCHEDULED') {
        return r;
      }
      const c = r.content as StoredMonitoringReportContent | null;
      if (!c?.snapshot) return r;
      return {
        ...r,
        content: {
          ...c,
          snapshot: {
            ...c.snapshot,
            completedWork: c.snapshot.completedWork.filter((t) => tIds.has(t.id)),
            inProgressWork: c.snapshot.inProgressWork.filter((t) => tIds.has(t.id)),
            pendingWork: c.snapshot.pendingWork.filter((t) => tIds.has(t.id)),
            overdueTasks: c.snapshot.overdueTasks.filter((t) => tIds.has(t.id)),
            blockedTasks: c.snapshot.blockedTasks.filter((t) => tIds.has(t.id)),
            projectsSummary: c.snapshot.projectsSummary.filter((p) => pIds.has(p.id)),
            delayedMilestones: c.snapshot.delayedMilestones.filter((m) =>
              pIds.has(m.projectId),
            ),
            recentDailyUpdates: c.snapshot.recentDailyUpdates.filter((u) =>
              tIds.has(u.taskId),
            ),
          },
        },
      };
    });
  }

  async getReportById(user: AuthContextUser, id: string) {
    await this.assertReportAccess(user);

    const report = await this.prisma.aiMonitoringReport.findFirst({
      where: { id, workspaceId: user.workspaceId },
      include: {
        generatedBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });
    if (!report) {
      throw new NotFoundException('AI monitoring report not found.');
    }

    if (
      user.role === WorkspaceRole.MANAGER &&
      report.generatedById !== user.id &&
      report.triggerSource !== 'SCHEDULED'
    ) {
      throw new ForbiddenException(
        'You do not have permission to view another manager’s private report.',
      );
    }

    if (user.role === WorkspaceRole.EMPLOYEE) {
      if (report.triggerSource !== 'SCHEDULED') {
        throw new ForbiddenException('Employees can only access scheduled summary reports.');
      }
      return this.sanitizeReportForEmployee(report);
    }

    if (user.role === WorkspaceRole.MANAGER) {
      const [redacted] = await this.redactScheduledReportsForManager(user, [report]);
      return redacted;
    }

    return report;
  }

  async getMonitoringStatus(user: AuthContextUser) {
    const settings = await this.assertReportAccess(user);
    const { apiKey, model } = this.getOpenAiConfig();

    const { periodStart, periodEnd } = this.getPeriodBounds(MonitoringReportType.DAILY);
    const snapshot = await this.collectMonitoringSnapshot(
      user.workspaceId,
      MonitoringReportType.DAILY,
      periodStart,
      periodEnd,
      user.role === WorkspaceRole.ADMIN ? undefined : { id: user.id, role: user.role },
    );

    const reports = await this.listReports(user, { limit: 1 });
    const latestReport = reports[0] ?? null;

    return {
      monitoringState: settings.enabled ? 'ACTIVE' : 'PAUSED',
      aiProviderConfigured: Boolean(apiKey),
      model,
      lastMonitoredAt: settings.lastMonitoredAt ?? latestReport?.generatedAt ?? null,
      nextScheduledReport: this.computeNextScheduledReport(settings),
      schedule: settings,
      liveMetrics: snapshot.metrics,
      latestReport,
      canGenerate: user.role === WorkspaceRole.ADMIN || user.role === WorkspaceRole.MANAGER,
      canEditSchedule: user.role === WorkspaceRole.ADMIN,
    };
  }

  async updateSettings(actor: AuthContextUser, dto: UpdateMonitoringSettingsDto) {
    const ws = await this.prisma.workspace.findUnique({
      where: { id: actor.workspaceId },
      select: { settings: true },
    });
    if (!ws) throw new NotFoundException('Workspace not found.');

    const currentSettingsObj =
      ws.settings && typeof ws.settings === 'object'
        ? (ws.settings as Record<string, unknown>)
        : {};
    const current = this.extractSettings(currentSettingsObj);
    const next: AiMonitoringScheduleSettings = {
      ...current,
      ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
      ...(dto.dailyEnabled !== undefined ? { dailyEnabled: dto.dailyEnabled } : {}),
      ...(dto.dailyHourUtc !== undefined ? { dailyHourUtc: dto.dailyHourUtc } : {}),
      ...(dto.weeklyEnabled !== undefined ? { weeklyEnabled: dto.weeklyEnabled } : {}),
      ...(dto.weeklyDayOfWeek !== undefined
        ? { weeklyDayOfWeek: dto.weeklyDayOfWeek }
        : {}),
      ...(dto.weeklyHourUtc !== undefined ? { weeklyHourUtc: dto.weeklyHourUtc } : {}),
      ...(dto.monthlyEnabled !== undefined ? { monthlyEnabled: dto.monthlyEnabled } : {}),
      ...(dto.monthlyDayOfMonth !== undefined
        ? { monthlyDayOfMonth: dto.monthlyDayOfMonth }
        : {}),
      ...(dto.monthlyHourUtc !== undefined ? { monthlyHourUtc: dto.monthlyHourUtc } : {}),
      ...(dto.employeeCanView !== undefined
        ? { employeeCanView: dto.employeeCanView }
        : {}),
    };

    await this.prisma.workspace.update({
      where: { id: actor.workspaceId },
      data: {
        settings: {
          ...currentSettingsObj,
          aiMonitoring: next,
        } as unknown as Prisma.InputJsonValue,
      },
    });

    await this.activityLogs.record({
      workspaceId: actor.workspaceId,
      actorId: actor.id,
      entityType: 'AI_MONITORING_SETTINGS',
      entityId: actor.workspaceId,
      action: 'AI_MONITORING_SETTINGS_UPDATED',
      beforeMetadata: current as unknown as Record<string, unknown>,
      afterMetadata: next as unknown as Record<string, unknown>,
    });

    return {
      schedule: next,
      monitoringState: next.enabled ? 'ACTIVE' : 'PAUSED',
      nextScheduledReport: this.computeNextScheduledReport(next),
    };
  }
}
