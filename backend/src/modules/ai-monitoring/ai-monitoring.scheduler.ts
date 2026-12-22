import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { MonitoringReportType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AiMonitoringService } from './ai-monitoring.service';

@Injectable()
export class AiMonitoringScheduler {
  private readonly logger = new Logger(AiMonitoringScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly monitoringService: AiMonitoringService,
  ) {}

  /**
   * Runs hourly on the hour (UTC) and checks each workspace's schedule settings.
   * Avoids external queue/Redis infrastructure while supporting Daily, Weekly & Monthly reports.
   */
  @Cron('0 * * * *')
  async handleScheduledReports(): Promise<void> {
    const now = new Date();
    const utcHour = now.getUTCHours();
    const utcDay = now.getUTCDay();
    const utcDate = now.getUTCDate();

    const workspaces = await this.prisma.workspace.findMany({
      select: { id: true, name: true, settings: true },
    });

    for (const ws of workspaces) {
      try {
        const settings = this.monitoringService.extractSettings(ws.settings);
        if (!settings.enabled) continue;

        if (settings.dailyEnabled && utcHour === settings.dailyHourUtc) {
          await this.runIfNotRecent(
            ws.id,
            MonitoringReportType.DAILY,
            20 * 60 * 60 * 1000,
            now,
          );
        }

        if (
          settings.weeklyEnabled &&
          utcDay === settings.weeklyDayOfWeek &&
          utcHour === settings.weeklyHourUtc
        ) {
          await this.runIfNotRecent(
            ws.id,
            MonitoringReportType.WEEKLY,
            6 * 24 * 60 * 60 * 1000,
            now,
          );
        }

        if (
          settings.monthlyEnabled &&
          utcDate === settings.monthlyDayOfMonth &&
          utcHour === settings.monthlyHourUtc
        ) {
          await this.runIfNotRecent(
            ws.id,
            MonitoringReportType.MONTHLY,
            25 * 24 * 60 * 60 * 1000,
            now,
          );
        }
      } catch (err) {
        this.logger.error(
          `Scheduled AI monitoring failed for workspace ${ws.id}: ${(err as Error).message}`,
        );
      }
    }
  }

  private async runIfNotRecent(
    workspaceId: string,
    reportType: MonitoringReportType,
    minIntervalMs: number,
    now: Date,
  ): Promise<void> {
    const recent = await this.prisma.aiMonitoringReport.findFirst({
      where: {
        workspaceId,
        reportType,
        triggerSource: 'SCHEDULED',
        generatedAt: { gte: new Date(now.getTime() - minIntervalMs) },
      },
      select: { id: true },
    });
    if (recent) return;

    this.logger.log(
      `Generating scheduled ${reportType} AI monitoring report for workspace ${workspaceId}`,
    );
    await this.monitoringService.generateReport(
      workspaceId,
      { reportType },
      { triggerSource: 'SCHEDULED' },
    );
  }
}
