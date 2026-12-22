export type WorkspaceRole = 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
export type MembershipStatus = 'ACTIVE' | 'INACTIVE' | 'INVITED';

export type ProjectStatus =
  | 'PLANNING'
  | 'ACTIVE'
  | 'ON_HOLD'
  | 'COMPLETED'
  | 'ARCHIVED';

export type ProjectHealth = 'ON_TRACK' | 'AT_RISK' | 'OFF_TRACK';
export type ProjectRole = 'OWNER' | 'EDITOR' | 'VIEWER';

export type MilestoneStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'AT_RISK';

export type TaskType = 'PROJECT' | 'INDEPENDENT';
export type TaskStatus =
  | 'TODO'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'BLOCKED'
  | 'DONE'
  | 'CANCELLED';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type SubtaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type DailyUpdateReviewStatus =
  | 'PENDING'
  | 'ACKNOWLEDGED'
  | 'CLARIFICATION_REQUESTED';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  preferences: Record<string, unknown>;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  role: WorkspaceRole;
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  jobTitle?: string | null;
  role?: WorkspaceRole;
  status?: MembershipStatus;
  isActive?: boolean;
  workload?: {
    openTasks: number;
    overdueTasks: number;
    blockedTasks: number;
  };
}

export interface MilestoneRecord {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  startDate: string | null;
  dueDate: string | null;
  status: MilestoneStatus;
  computedProgress: number;
  totalTasks: number;
  completedTasks: number;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  managerId: string;
  manager: UserSummary;
  startDate: string | null;
  dueDate: string | null;
  status: ProjectStatus;
  progress: number;
  health?: ProjectHealth;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  members?: Array<{
    id: string;
    userId: string;
    projectRole: ProjectRole;
    user: UserSummary;
  }>;
  milestones?: MilestoneRecord[];
  _count?: {
    tasks: number;
    milestones: number;
    members: number;
  };
  stats?: {
    totalTasks: number;
    completedTasks: number;
    overdueTasks: number;
    blockedTasks: number;
    computedProgress: number;
  };
}

export interface SubtaskRecord {
  id: string;
  parentTaskId: string;
  title: string;
  status: SubtaskStatus;
  assigneeId: string | null;
  assignee?: UserSummary | null;
  dueDate: string | null;
  sortOrder: number;
}

export interface DailyWorkUpdateRecord {
  id: string;
  taskId: string;
  authorId: string;
  author: UserSummary;
  updateDate: string;
  progress: number;
  workCompleted: string;
  remainingWork: string;
  blockers: string | null;
  reviewStatus: DailyUpdateReviewStatus;
  reviewedById: string | null;
  reviewedBy?: UserSummary | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  correctionOfId: string | null;
  createdAt: string;
}

export interface CommentRecord {
  id: string;
  taskId: string | null;
  projectId: string | null;
  authorId: string;
  author: UserSummary;
  body: string;
  mentions: string[];
  createdAt: string;
}

export interface AttachmentRecord {
  id: string;
  taskId: string | null;
  projectId: string | null;
  uploaderId: string;
  uploader: UserSummary;
  filename: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

export interface TaskDependencyRecord {
  id: string;
  taskId: string;
  dependsOnTaskId: string;
  dependencyType: 'BLOCKS' | 'RELATES_TO';
  dependsOnTask?: {
    id: string;
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
  };
  task?: {
    id: string;
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
  };
}

export interface TaskRecord {
  id: string;
  workspaceId: string;
  projectId: string | null;
  milestoneId: string | null;
  taskType: TaskType;
  title: string;
  description: string | null;
  assignedById: string;
  assignedBy: UserSummary;
  assignedToId: string | null;
  assignedTo: UserSummary | null;
  project?: { id: string; name: string; status: ProjectStatus } | null;
  milestone?: { id: string; name: string; status: MilestoneStatus } | null;
  status: TaskStatus;
  priority: TaskPriority;
  startDate: string | null;
  dueDate: string | null;
  progress: number;
  createdAt: string;
  updatedAt: string;
  subtasks?: SubtaskRecord[];
  dailyUpdates?: DailyWorkUpdateRecord[];
  comments?: CommentRecord[];
  attachments?: AttachmentRecord[];
  dependencies?: TaskDependencyRecord[];
  dependents?: TaskDependencyRecord[];
  _count?: {
    subtasks: number;
    dailyUpdates: number;
    comments: number;
    attachments: number;
  };
}

export interface NotificationRecord {
  id: string;
  type: string;
  entityType: string;
  entityId: string;
  payload: {
    title?: string;
    message?: string;
    link?: string;
  };
  readAt: string | null;
  createdAt: string;
}

export interface ActivityLogRecord {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  beforeMetadata: Record<string, unknown> | null;
  afterMetadata: Record<string, unknown> | null;
  createdAt: string;
  actor: UserSummary | null;
}

export type MonitoringReportType = 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type MonitoringReportStatus = 'PENDING' | 'COMPLETED' | 'FALLBACK' | 'FAILED';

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

export interface AiMonitoringMetrics {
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

export interface AiMonitoringReportContent {
  meta: {
    scope: 'WORKSPACE' | 'SCOPED';
    analysisSource: 'OPENAI' | 'DETERMINISTIC_FALLBACK';
    model: string | null;
    generatedByName: string;
  };
  metrics: AiMonitoringMetrics;
  analysis: {
    executiveSummary: string;
    sections: Array<{ heading: string; items: string[] }>;
    highlights: string[];
    risksAndAttention: string[];
    recommendations: string[];
    analysisSource: 'OPENAI' | 'DETERMINISTIC_FALLBACK';
    model: string | null;
  };
}

export interface AiMonitoringReportRecord {
  id: string;
  workspaceId: string;
  reportType: MonitoringReportType;
  periodStart: string;
  periodEnd: string;
  content: AiMonitoringReportContent;
  summaryText: string;
  status: MonitoringReportStatus;
  triggerSource: 'MANUAL' | 'SCHEDULED';
  generatedById: string | null;
  generatedBy?: { id: string; name: string; email: string } | null;
  errorMessage: string | null;
  generatedAt: string;
}

export interface AiMonitoringStatusResponse {
  monitoringState: 'ACTIVE' | 'PAUSED';
  aiProviderConfigured: boolean;
  model: string;
  lastMonitoredAt: string | null;
  nextScheduledReport: {
    reportType: MonitoringReportType;
    scheduledFor: string;
  } | null;
  schedule: AiMonitoringScheduleSettings;
  liveMetrics: AiMonitoringMetrics;
  latestReport: AiMonitoringReportRecord | null;
  canGenerate: boolean;
  canEditSchedule: boolean;
}
