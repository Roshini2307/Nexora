import React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  Flame,
  PauseCircle,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  DailyUpdateReviewStatus,
  MilestoneStatus,
  ProjectHealth,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
  WorkspaceRole,
} from '@/types/nexora';

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const map: Record<
    TaskStatus,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    TODO: {
      label: 'To Do',
      classes: 'bg-slate-900/75 text-slate-200 border-blue-300/20',
      icon: <Circle className="h-3 w-3" />,
    },
    IN_PROGRESS: {
      label: 'In Progress',
      classes: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
      icon: <Clock className="h-3 w-3" />,
    },
    IN_REVIEW: {
      label: 'In Review',
      classes: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
      icon: <Eye className="h-3 w-3" />,
    },
    BLOCKED: {
      label: 'Blocked',
      classes: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
      icon: <ShieldAlert className="h-3 w-3" />,
    },
    DONE: {
      label: 'Done',
      classes: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    CANCELLED: {
      label: 'Cancelled',
      classes: 'bg-slate-800/70 text-slate-400 border-slate-600/35',
      icon: <XCircle className="h-3 w-3" />,
    },
  };
  const item = map[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        item.classes,
      )}
    >
      {item.icon}
      {item.label}
    </span>
  );
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  const map: Record<
    TaskPriority,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    LOW: {
      label: 'Low',
      classes: 'bg-[#071433]/80 text-emerald-300 border-blue-400/25',
      icon: <ArrowDown className="h-3 w-3" />,
    },
    MEDIUM: {
      label: 'Medium',
      classes: 'bg-[#0A1C47]/80 text-blue-200 border-blue-400/35',
      icon: <ArrowRight className="h-3 w-3" />,
    },
    HIGH: {
      label: 'High',
      classes: 'bg-[#1D1732]/80 text-amber-300 border-amber-400/40',
      icon: <ArrowUp className="h-3 w-3" />,
    },
    URGENT: {
      label: 'Urgent',
      classes: 'bg-rose-950/75 text-rose-200 border-rose-400/45',
      icon: <Flame className="h-3 w-3" />,
    },
  };
  const item = map[priority];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        item.classes,
      )}
    >
      {item.icon}
      {item.label}
    </span>
  );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus | MilestoneStatus }) {
  const map: Record<string, { label: string; classes: string; icon: React.ReactNode }> = {
    PLANNING: {
      label: 'Planning',
      classes: 'bg-slate-900/75 text-slate-200 border-blue-300/25',
      icon: <Circle className="h-3 w-3" />,
    },
    PLANNED: {
      label: 'Planned',
      classes: 'bg-slate-900/75 text-slate-200 border-blue-300/25',
      icon: <Circle className="h-3 w-3" />,
    },
    ACTIVE: {
      label: 'Active',
      classes: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
      icon: <Clock className="h-3 w-3" />,
    },
    IN_PROGRESS: {
      label: 'In Progress',
      classes: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
      icon: <Clock className="h-3 w-3" />,
    },
    ON_HOLD: {
      label: 'On Hold',
      classes: 'bg-amber-500/15 text-amber-200 border-amber-400/35',
      icon: <PauseCircle className="h-3 w-3" />,
    },
    AT_RISK: {
      label: 'At Risk',
      classes: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
      icon: <AlertTriangle className="h-3 w-3" />,
    },
    COMPLETED: {
      label: 'Completed',
      classes: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    ARCHIVED: {
      label: 'Archived',
      classes: 'bg-slate-800/70 text-slate-400 border-slate-600/35',
      icon: <XCircle className="h-3 w-3" />,
    },
  };
  const item = map[status] ?? map.PLANNING;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        item.classes,
      )}
    >
      {item.icon}
      {item.label}
    </span>
  );
}

export function ProjectHealthBadge({ health }: { health?: ProjectHealth }) {
  if (!health) return null;
  const map: Record<ProjectHealth, { label: string; classes: string; icon: React.ReactNode }> = {
    ON_TRACK: {
      label: 'On Track',
      classes: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35',
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    AT_RISK: {
      label: 'At Risk',
      classes: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
      icon: <AlertTriangle className="h-3 w-3" />,
    },
    OFF_TRACK: {
      label: 'Critical',
      classes: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
      icon: <ShieldAlert className="h-3 w-3" />,
    },
  };
  const item = map[health];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        item.classes,
      )}
    >
      {item.icon}
      {item.label}
    </span>
  );
}

export function ReviewStatusBadge({ status }: { status: DailyUpdateReviewStatus }) {
  const map: Record<
    DailyUpdateReviewStatus,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    PENDING: {
      label: 'Pending Review',
      classes: 'bg-blue-500/15 text-blue-200 border-blue-400/30',
      icon: <Clock className="h-3 w-3" />,
    },
    ACKNOWLEDGED: {
      label: 'Acknowledged',
      classes: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    CLARIFICATION_REQUESTED: {
      label: 'Clarification Requested',
      classes: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
      icon: <AlertTriangle className="h-3 w-3" />,
    },
  };
  const item = map[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        item.classes,
      )}
    >
      {item.icon}
      {item.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: WorkspaceRole }) {
  const label =
    role === 'ADMIN'
      ? 'Admin'
      : role === 'MANAGER'
        ? 'Project Manager'
        : 'Employee';
  const classes =
    role === 'ADMIN'
      ? 'bg-blue-500/25 text-blue-100 border-blue-400/45'
      : role === 'MANAGER'
        ? 'bg-indigo-500/20 text-blue-200 border-blue-400/35'
        : 'bg-slate-800/70 text-nexora-textSecondary border-blue-300/20';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        classes,
      )}
    >
      {label}
    </span>
  );
}
