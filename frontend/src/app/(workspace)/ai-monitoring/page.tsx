'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  History,
  ListChecks,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/hooks/use-toast';
import { ApiError, apiFetch } from '@/lib/api';
import { cn, formatDate, formatDateTime } from '@/lib/utils';
import type {
  AiMonitoringReportRecord,
  AiMonitoringScheduleSettings,
  AiMonitoringStatusResponse,
  MonitoringReportType,
} from '@/types/nexora';

const DAYS_OF_WEEK = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function StatusPill({ status }: { status: AiMonitoringReportRecord['status'] }) {
  const map: Record<
    AiMonitoringReportRecord['status'],
    { label: string; classes: string }
  > = {
    COMPLETED: {
      label: 'AI Analysis',
      classes: 'bg-[#2AD88B]/20 text-[#6EE7B7] border-[#2AD88B]/40',
    },
    FALLBACK: {
      label: 'DB Verified Summary',
      classes: 'bg-blue-500/20 text-blue-100 border-blue-400/40',
    },
    PENDING: {
      label: 'Pending',
      classes: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    },
    FAILED: {
      label: 'Failed',
      classes: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
    },
  };
  const item = map[status];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        item.classes,
      )}
    >
      {item.label}
    </span>
  );
}

export default function AiMonitoringPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [reportTypeToGenerate, setReportTypeToGenerate] =
    useState<MonitoringReportType>('DAILY');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | MonitoringReportType>('ALL');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [formSettings, setFormSettings] = useState<AiMonitoringScheduleSettings>({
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
  });

  const {
    data: status,
    isLoading: loadingStatus,
    error: statusError,
  } = useQuery({
    queryKey: ['ai-monitoring', 'status'],
    queryFn: () => apiFetch<AiMonitoringStatusResponse>('/ai-monitoring/status'),
    retry: false,
  });

  const { data: reports = [], isLoading: loadingReports } = useQuery({
    queryKey: ['ai-monitoring', 'reports', historyFilter],
    queryFn: () =>
      apiFetch<AiMonitoringReportRecord[]>(
        `/ai-monitoring/reports${
          historyFilter !== 'ALL' ? `?reportType=${historyFilter}` : ''
        }`,
      ),
    enabled: Boolean(status),
  });

  useEffect(() => {
    if (status?.schedule) {
      setFormSettings(status.schedule);
    }
  }, [status?.schedule]);

  const activeReport =
    (selectedReportId
      ? reports.find((r) => r.id === selectedReportId)
      : null) ??
    status?.latestReport ??
    reports[0] ??
    null;

  const generateMutation = useMutation({
    mutationFn: (reportType: MonitoringReportType) =>
      apiFetch<AiMonitoringReportRecord>('/ai-monitoring/reports/generate', {
        method: 'POST',
        body: JSON.stringify({ reportType }),
      }),
    onSuccess: (created) => {
      setSelectedReportId(created.id);
      queryClient.invalidateQueries({ queryKey: ['ai-monitoring'] });
      toast({
        title: `${created.reportType} report generated`,
        description:
          created.status === 'COMPLETED'
            ? 'Analyzed by OpenAI using live workspace data.'
            : 'Generated from exact database records.',
        variant: 'success',
      });
    },
    onError: (err) => {
      toast({
        title: 'Report generation failed',
        description: err instanceof Error ? err.message : 'Unable to generate report.',
        variant: 'error',
      });
    },
  });

  const settingsMutation = useMutation({
    mutationFn: (payload: Partial<AiMonitoringScheduleSettings>) =>
      apiFetch('/ai-monitoring/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          enabled: payload.enabled,
          dailyEnabled: payload.dailyEnabled,
          dailyHourUtc: Number(payload.dailyHourUtc),
          weeklyEnabled: payload.weeklyEnabled,
          weeklyDayOfWeek: Number(payload.weeklyDayOfWeek),
          weeklyHourUtc: Number(payload.weeklyHourUtc),
          monthlyEnabled: payload.monthlyEnabled,
          monthlyDayOfMonth: Number(payload.monthlyDayOfMonth),
          monthlyHourUtc: Number(payload.monthlyHourUtc),
          employeeCanView: payload.employeeCanView,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-monitoring'] });
      setSettingsOpen(false);
      toast({
        title: 'Monitoring schedule saved',
        description: 'Automated report timing updated for this workspace.',
        variant: 'success',
      });
    },
    onError: (err) => {
      toast({
        title: 'Could not save schedule',
        description: err instanceof Error ? err.message : 'Error updating settings.',
        variant: 'error',
      });
    },
  });

  if (loadingStatus) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (statusError) {
    const isForbidden = statusError instanceof ApiError && statusError.status === 403;
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6" />}
        title={isForbidden ? 'Access Restricted' : 'Unable to Load AI Monitoring'}
        description={
          isForbidden
            ? 'Workspace AI Monitoring reports are currently restricted to Admins and authorized Managers.'
            : statusError instanceof Error
              ? statusError.message
              : 'An unexpected error occurred.'
        }
      />
    );
  }

  if (!status) return null;

  const m = status.liveMetrics;
  const content = activeReport?.content;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold',
                status.monitoringState === 'ACTIVE'
                  ? 'border-[#2AD88B]/40 bg-[#2AD88B]/15 text-[#6EE7B7]'
                  : 'border-amber-400/40 bg-amber-500/15 text-amber-200',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  status.monitoringState === 'ACTIVE'
                    ? 'bg-[#2AD88B]'
                    : 'bg-amber-300',
                )}
              />
              Monitoring {status.monitoringState === 'ACTIVE' ? 'Active' : 'Paused'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/35 bg-[#0D265C]/70 px-3 py-1 text-[11px] font-medium text-blue-100">
              <Bot className="h-3 w-3 text-nexora-brightBlue" />
              {status.aiProviderConfigured
                ? `OpenAI (${status.model})`
                : 'Database-Verified Mode (No OpenAI Key)'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            AI Monitoring Agent
          </h1>
          <p className="mt-1 text-sm text-nexora-textSecondary">
            Single unified agent monitoring project tasks, independent tasks, daily updates, milestones, blockers, and activity logs. Read-only — never modifies assignments or deadlines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSettingsOpen(true)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Schedule Settings
          </Button>

          {status.canGenerate && (
            <div className="flex items-center gap-2 rounded-full border border-blue-400/25 bg-[#040C24]/90 p-1 pl-3">
              <Select
                aria-label="Report type to generate"
                value={reportTypeToGenerate}
                onChange={(e) =>
                  setReportTypeToGenerate(e.target.value as MonitoringReportType)
                }
                className="h-8 w-28 border-0 bg-transparent text-xs focus-visible:ring-0"
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
              </Select>
              <Button
                variant="primary"
                size="sm"
                disabled={generateMutation.isPending}
                onClick={() => generateMutation.mutate(reportTypeToGenerate)}
              >
                {generateMutation.isPending ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {generateMutation.isPending ? 'Generating...' : 'Generate Report'}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Status & Timing Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card glass className="flex items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 border border-blue-400/35 text-nexora-brightBlue">
              <Clock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-nexora-textSecondary">Last Monitoring Run</p>
              <p className="text-sm font-semibold text-white truncate">
                {status.lastMonitoredAt
                  ? formatDateTime(status.lastMonitoredAt)
                  : 'No report generated yet'}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-blue-200 shrink-0">
            {m.dailyUpdatesInPeriodCount} updates (24h)
          </span>
        </Card>

        <Card className="flex items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 border border-blue-400/30 text-nexora-brightBlue">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-nexora-textSecondary">
                Next Scheduled Report
              </p>
              <p className="text-sm font-semibold text-white truncate">
                {status.nextScheduledReport
                  ? `${status.nextScheduledReport.reportType} — ${formatDateTime(
                      status.nextScheduledReport.scheduledFor,
                    )}`
                  : 'Automated schedule paused'}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-nexora-textMuted shrink-0">
            UTC scheduler
          </span>
        </Card>
      </div>

      {/* Live Monitored Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-nexora-textSecondary">
              Completed Tasks
            </p>
            <CheckCircle2 className="h-4 w-4 text-[#2AD88B]" />
          </div>
          <p className="mt-2 text-3xl font-bold text-[#2AD88B] tabular-nums">
            {m.completedCount}
          </p>
          <p className="mt-1 text-xs text-nexora-textSecondary">
            {m.completedInPeriodCount} completed in last 24h
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-nexora-textSecondary">
              Pending Tasks
            </p>
            <ListChecks className="h-4 w-4 text-nexora-brightBlue" />
          </div>
          <p className="mt-2 text-3xl font-bold text-white tabular-nums">
            {m.pendingCount}
          </p>
          <p className="mt-1 text-xs text-nexora-textSecondary">
            {m.inProgressCount} in progress &bull; {m.totalTasks} total active
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-nexora-textSecondary">
              Overdue Tasks
            </p>
            <AlertTriangle className="h-4 w-4 text-amber-300" />
          </div>
          <p className="mt-2 text-3xl font-bold text-amber-300 tabular-nums">
            {m.overdueCount}
          </p>
          <p className="mt-1 text-xs text-nexora-textSecondary">
            {m.delayedMilestonesCount} delayed milestone(s)
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-nexora-textSecondary">
              Blocked Tasks
            </p>
            <ShieldAlert className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-rose-300 tabular-nums">
            {m.blockedCount}
          </p>
          <p className="mt-1 text-xs text-nexora-textSecondary">
            {m.blockersReportedCount} blocker report(s) in 24h
          </p>
        </Card>
      </div>

      {/* Overall Activity Summary Bar */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <p className="font-semibold text-white">Overall Activity Summary (Last 24 Hours)</p>
            <p className="mt-0.5 text-nexora-textSecondary">
              Monitoring {m.projectTasksCount} project tasks and {m.independentTasksCount} independent tasks across {m.activeProjectsCount} active projects.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-blue-400/25 bg-[#050E26]/80 px-3 py-1 text-blue-100">
              {m.createdInPeriodCount} created
            </span>
            <span className="rounded-full border border-blue-400/25 bg-[#050E26]/80 px-3 py-1 text-blue-100">
              {m.statusChangesInPeriodCount} status changes
            </span>
            <span className="rounded-full border border-blue-400/25 bg-[#050E26]/80 px-3 py-1 text-blue-100">
              {m.assignmentsInPeriodCount} assignments
            </span>
            <span className="rounded-full border border-blue-400/25 bg-[#050E26]/80 px-3 py-1 text-blue-100">
              {m.dailyUpdatesInPeriodCount} daily updates
            </span>
          </div>
        </div>
      </Card>

      {/* Main Content Grid: Latest/Selected Report + History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {!activeReport || !content ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title="No monitoring reports generated yet"
              description="Click Generate Report to analyze live project tasks, independent tasks, daily updates, milestones, and blockers."
              action={
                status.canGenerate ? (
                  <Button
                    variant="primary"
                    onClick={() => generateMutation.mutate('DAILY')}
                    disabled={generateMutation.isPending}
                  >
                    <Sparkles className="h-4 w-4" />
                    Generate First Daily Report
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="space-y-6">
              <CardHeader className="mb-0 pb-4 border-b border-blue-400/15">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-blue-500/25 border border-blue-400/45 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {activeReport.reportType} Report
                    </span>
                    <StatusPill status={activeReport.status} />
                    <span className="rounded-full border border-blue-400/20 bg-[#040C24] px-2.5 py-0.5 text-[11px] text-nexora-textSecondary">
                      {activeReport.triggerSource}
                    </span>
                    {content.meta?.scope && (
                      <span className="rounded-full border border-blue-400/20 bg-[#040C24] px-2.5 py-0.5 text-[11px] text-nexora-textMuted">
                        {content.meta.scope === 'WORKSPACE'
                          ? 'Workspace-Wide'
                          : 'Manager-Scoped'}
                      </span>
                    )}
                  </div>
                  <CardTitle className="text-lg">
                    Period: {formatDate(activeReport.periodStart)} &ndash;{' '}
                    {formatDate(activeReport.periodEnd)}
                  </CardTitle>
                  <CardDescription>
                    Generated {formatDateTime(activeReport.generatedAt)} by{' '}
                    {content.meta?.generatedByName ?? 'Nexora AI Monitoring Agent'}
                  </CardDescription>
                </div>
              </CardHeader>

              {/* Executive Summary */}
              <div className="rounded-2xl border border-blue-400/25 bg-[#061438]/75 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-nexora-brightBlue mb-1.5">
                  Executive Summary
                </h3>
                <p className="text-sm leading-relaxed text-white">
                  {content.analysis.executiveSummary}
                </p>
              </div>

              {/* Structured Sections */}
              <div className="space-y-4">
                {content.analysis.sections.map((section) => (
                  <div
                    key={section.heading}
                    className="rounded-2xl border border-blue-400/15 bg-[#040C24]/75 p-4"
                  >
                    <h4 className="text-sm font-semibold text-white mb-2">
                      {section.heading}
                    </h4>
                    <ul className="space-y-1.5 text-xs text-nexora-textSecondary list-disc pl-4">
                      {section.items.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {/* Highlights, Risks & Recommendations */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {content.analysis.highlights.length > 0 && (
                  <div className="rounded-2xl border border-[#2AD88B]/30 bg-[#2AD88B]/10 p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#6EE7B7] mb-2">
                      Key Highlights
                    </h4>
                    <ul className="space-y-1.5 text-xs text-emerald-100 list-disc pl-4">
                      {content.analysis.highlights.map((h, idx) => (
                        <li key={idx}>{h}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {content.analysis.risksAndAttention.length > 0 && (
                  <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-200 mb-2">
                      Needs Manager Attention
                    </h4>
                    <ul className="space-y-1.5 text-xs text-amber-100 list-disc pl-4">
                      {content.analysis.risksAndAttention.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {content.analysis.recommendations.length > 0 && (
                <div className="rounded-2xl border border-blue-400/25 bg-[#0A1F4D]/55 p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-nexora-brightBlue mb-2">
                    Recommendations (Human Review Required)
                  </h4>
                  <ul className="space-y-1.5 text-xs text-blue-100 list-disc pl-4">
                    {content.analysis.recommendations.map((rec, idx) => (
                      <li key={idx}>{rec}</li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Report History Column */}
        <Card className="h-fit">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-nexora-brightBlue" />
                Report History
              </CardTitle>
              <CardDescription>Previously generated reports</CardDescription>
            </div>
          </CardHeader>

          <div className="mb-4 flex items-center gap-1 rounded-full border border-blue-400/25 bg-[#040C24] p-1">
            {(['ALL', 'DAILY', 'WEEKLY', 'MONTHLY'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setHistoryFilter(t)}
                className={cn(
                  'flex-1 rounded-full py-1 text-[11px] font-semibold transition',
                  historyFilter === t
                    ? 'bg-nexora-blue text-white'
                    : 'text-nexora-textSecondary hover:text-white',
                )}
              >
                {t === 'ALL' ? 'All' : t[0] + t.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          {loadingReports ? (
            <Skeleton className="h-48" />
          ) : reports.length === 0 ? (
            <p className="py-6 text-center text-xs text-nexora-textMuted">
              No reports stored for this filter.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
              {reports.map((rep) => {
                const isSelected = activeReport?.id === rep.id;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setSelectedReportId(rep.id)}
                    className={cn(
                      'w-full text-left rounded-2xl border p-3.5 transition',
                      isSelected
                        ? 'border-blue-400/55 bg-[#0F2B6B]/75 shadow-[0_8px_22px_-10px_rgba(59,130,246,0.55)]'
                        : 'border-blue-400/15 bg-[#050E26]/75 hover:border-blue-400/35',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold text-white">
                        {rep.reportType} Report
                      </span>
                      <StatusPill status={rep.status} />
                    </div>
                    <p className="text-[11px] text-nexora-textSecondary line-clamp-2">
                      {rep.summaryText}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-nexora-textMuted">
                      <span>{formatDateTime(rep.generatedAt)}</span>
                      <span>{rep.triggerSource}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Monitoring Schedule Settings Modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="AI Monitoring Schedule Settings"
        description={
          status.canEditSchedule
            ? 'Configure automatic UTC report generation and employee visibility.'
            : 'Read-only view. Only workspace Admins can modify monitoring schedules.'
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (status.canEditSchedule) {
              settingsMutation.mutate(formSettings);
            }
          }}
          className="space-y-4"
        >
          <label className="flex items-center justify-between rounded-xl border border-blue-400/20 bg-[#040C24]/85 p-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-white">Enable Automated Monitoring</p>
              <p className="text-xs text-nexora-textSecondary">
                Run scheduled Daily, Weekly, and Monthly checks
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!status.canEditSchedule}
              checked={formSettings.enabled}
              onChange={(e) =>
                setFormSettings((s) => ({ ...s, enabled: e.target.checked }))
              }
              className="h-4 w-4 accent-nexora-blue"
            />
          </label>

          <div className="rounded-xl border border-blue-400/15 bg-[#040C24]/65 p-3.5 space-y-3">
            <label className="flex items-center justify-between text-xs font-semibold text-white">
              <span>Daily Report</span>
              <input
                type="checkbox"
                disabled={!status.canEditSchedule}
                checked={formSettings.dailyEnabled}
                onChange={(e) =>
                  setFormSettings((s) => ({ ...s, dailyEnabled: e.target.checked }))
                }
                className="accent-nexora-blue"
              />
            </label>
            <div className="flex items-center justify-between gap-3 text-xs text-nexora-textSecondary">
              <span>Run Hour (UTC, 0–23)</span>
              <Input
                type="number"
                min={0}
                max={23}
                disabled={!status.canEditSchedule}
                value={formSettings.dailyHourUtc}
                onChange={(e) =>
                  setFormSettings((s) => ({
                    ...s,
                    dailyHourUtc: Number(e.target.value),
                  }))
                }
                className="w-24 h-8"
              />
            </div>
          </div>

          <div className="rounded-xl border border-blue-400/15 bg-[#040C24]/65 p-3.5 space-y-3">
            <label className="flex items-center justify-between text-xs font-semibold text-white">
              <span>Weekly Report</span>
              <input
                type="checkbox"
                disabled={!status.canEditSchedule}
                checked={formSettings.weeklyEnabled}
                onChange={(e) =>
                  setFormSettings((s) => ({ ...s, weeklyEnabled: e.target.checked }))
                }
                className="accent-nexora-blue"
              />
            </label>
            <div className="grid grid-cols-2 gap-3 text-xs text-nexora-textSecondary">
              <Select
                disabled={!status.canEditSchedule}
                value={formSettings.weeklyDayOfWeek}
                onChange={(e) =>
                  setFormSettings((s) => ({
                    ...s,
                    weeklyDayOfWeek: Number(e.target.value),
                  }))
                }
                className="h-8 text-xs"
              >
                {DAYS_OF_WEEK.map((d, idx) => (
                  <option key={d} value={idx}>
                    {d}
                  </option>
                ))}
              </Select>
              <Input
                type="number"
                min={0}
                max={23}
                disabled={!status.canEditSchedule}
                value={formSettings.weeklyHourUtc}
                onChange={(e) =>
                  setFormSettings((s) => ({
                    ...s,
                    weeklyHourUtc: Number(e.target.value),
                  }))
                }
                className="h-8"
              />
            </div>
          </div>

          <div className="rounded-xl border border-blue-400/15 bg-[#040C24]/65 p-3.5 space-y-3">
            <label className="flex items-center justify-between text-xs font-semibold text-white">
              <span>Monthly Report</span>
              <input
                type="checkbox"
                disabled={!status.canEditSchedule}
                checked={formSettings.monthlyEnabled}
                onChange={(e) =>
                  setFormSettings((s) => ({ ...s, monthlyEnabled: e.target.checked }))
                }
                className="accent-nexora-blue"
              />
            </label>
            <div className="grid grid-cols-2 gap-3 text-xs text-nexora-textSecondary">
              <div>
                <span className="block mb-1 text-[11px]">Day of Month (1–28)</span>
                <Input
                  type="number"
                  min={1}
                  max={28}
                  disabled={!status.canEditSchedule}
                  value={formSettings.monthlyDayOfMonth}
                  onChange={(e) =>
                    setFormSettings((s) => ({
                      ...s,
                      monthlyDayOfMonth: Number(e.target.value),
                    }))
                  }
                  className="h-8"
                />
              </div>
              <div>
                <span className="block mb-1 text-[11px]">Hour (UTC, 0–23)</span>
                <Input
                  type="number"
                  min={0}
                  max={23}
                  disabled={!status.canEditSchedule}
                  value={formSettings.monthlyHourUtc}
                  onChange={(e) =>
                    setFormSettings((s) => ({
                      ...s,
                      monthlyHourUtc: Number(e.target.value),
                    }))
                  }
                  className="h-8"
                />
              </div>
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-blue-400/20 bg-[#040C24]/85 p-3 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-white">
                Allow Employees to View Scheduled Summaries
              </p>
              <p className="text-[11px] text-nexora-textSecondary">
                Off by default. Sensitive risks and team details stay hidden.
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!status.canEditSchedule}
              checked={formSettings.employeeCanView}
              onChange={(e) =>
                setFormSettings((s) => ({
                  ...s,
                  employeeCanView: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-nexora-blue"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setSettingsOpen(false)}>
              Close
            </Button>
            {status.canEditSchedule && (
              <Button
                type="submit"
                variant="primary"
                disabled={settingsMutation.isPending}
              >
                {settingsMutation.isPending ? 'Saving...' : 'Save Schedule'}
              </Button>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
}
