import { ConfigService } from '@nestjs/config';
import { MonitoringReportType } from '@prisma/client';
import { ActivityLogsService } from '../../activity-logs/activity-logs.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { AiMonitoringService } from './ai-monitoring.service';

describe('AiMonitoringService (unit)', () => {
  it('computes next scheduled report accurately across daily, weekly, and monthly settings', () => {
    const svc = new AiMonitoringService(
      {} as PrismaService,
      { get: () => undefined } as unknown as ConfigService,
      {} as ActivityLogsService,
      {} as RealtimeGateway,
    );

    const now = new Date('2026-12-22T10:00:00.000Z');
    const settings = svc.extractSettings({
      aiMonitoring: {
        enabled: true,
        dailyEnabled: true,
        dailyHourUtc: 18,
        weeklyEnabled: true,
        weeklyDayOfWeek: 5,
        weeklyHourUtc: 18,
        monthlyEnabled: true,
        monthlyDayOfMonth: 1,
        monthlyHourUtc: 9,
      },
    });

    const next = svc.computeNextScheduledReport(settings, now);
    expect(next?.reportType).toBe(MonitoringReportType.DAILY);
    expect(next?.scheduledFor).toBe('2026-12-22T18:00:00.000Z');

    const paused = svc.computeNextScheduledReport(
      { ...settings, enabled: false },
      now,
    );
    expect(paused).toBeNull();
  });

  it('calls OpenAI API when OPENAI_API_KEY is configured and stores COMPLETED analysis', async () => {
    const createdRecords: unknown[] = [];
    const mockPrisma = {
      project: { findMany: jest.fn().mockResolvedValue([]) },
      task: { findMany: jest.fn().mockResolvedValue([]) },
      dailyWorkUpdate: { findMany: jest.fn().mockResolvedValue([]) },
      activityLog: { findMany: jest.fn().mockResolvedValue([]) },
      aiMonitoringReport: {
        create: jest.fn().mockImplementation(async ({ data }) => {
          createdRecords.push(data);
          return { id: 'rep-1', ...data };
        }),
      },
      workspace: {
        findUnique: jest.fn().mockResolvedValue({ settings: {} }),
        update: jest.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;

    const mockConfig = {
      get: (key: string) => {
        if (key === 'OPENAI_API_KEY') return 'sk-test-key';
        if (key === 'OPENAI_MODEL') return 'gpt-4o-mini';
        return undefined;
      },
    } as unknown as ConfigService;

    const mockActivity = {
      record: jest.fn().mockResolvedValue({}),
    } as unknown as ActivityLogsService;

    const mockRealtime = {
      emitToWorkspace: jest.fn(),
    } as unknown as RealtimeGateway;

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                executiveSummary: 'No active tasks recorded in the test period.',
                sections: [{ heading: 'Summary', items: ['No recorded activity.'] }],
                highlights: ['Zero errors'],
                risksAndAttention: ['None'],
                recommendations: ['Add tasks to start tracking'],
              }),
            },
          },
        ],
      }),
    }) as typeof fetch;

    try {
      const svc = new AiMonitoringService(
        mockPrisma,
        mockConfig,
        mockActivity,
        mockRealtime,
      );
      const report = await svc.generateReport(
        'ws-1',
        { reportType: MonitoringReportType.DAILY },
        { triggerSource: 'MANUAL' },
      );

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(report.status).toBe('COMPLETED');
      expect((report.content as { meta: { analysisSource: string } }).meta.analysisSource).toBe(
        'OPENAI',
      );
      expect(mockActivity.record).toHaveBeenCalled();
      expect(mockRealtime.emitToWorkspace).toHaveBeenCalled();
    } finally {
      global.fetch = originalFetch;
    }
  });
});
