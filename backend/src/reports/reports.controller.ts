import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TaskPriority, TaskStatus, TaskType, WorkspaceRole } from '@prisma/client';
import { Response } from 'express';
import { Roles } from '../common/decorators/auth.decorator';
import { AuthContextUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Role-specific dashboard KPIs, charts, blockers and recent activity' })
  async overview(@CurrentUser() user: AuthContextUser) {
    return this.reportsService.getOverview(user);
  }

  @Get('projects')
  @ApiOperation({ summary: 'Project progress and health report' })
  async projects(@CurrentUser() user: AuthContextUser) {
    return this.reportsService.getProjectsReport(user);
  }

  @Get('team')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Team workload and delivery report (Admin/Manager)' })
  async team(@CurrentUser() user: AuthContextUser) {
    return this.reportsService.getTeamReport(user);
  }

  @Get('tasks')
  @ApiOperation({ summary: 'Filterable task report' })
  async tasks(
    @CurrentUser() user: AuthContextUser,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('projectId') projectId?: string,
    @Query('assignedToId') assignedToId?: string,
    @Query('status') status?: TaskStatus,
    @Query('priority') priority?: TaskPriority,
    @Query('type') type?: TaskType,
  ) {
    return this.reportsService.getFilteredTasks(user, {
      startDate,
      endDate,
      projectId,
      assignedToId,
      status,
      priority,
      type,
    });
  }

  @Get('export.csv')
  @ApiOperation({ summary: 'Export filtered task report as CSV' })
  async exportCsv(
    @CurrentUser() user: AuthContextUser,
    @Res() res: Response,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('projectId') projectId?: string,
    @Query('assignedToId') assignedToId?: string,
    @Query('status') status?: TaskStatus,
    @Query('priority') priority?: TaskPriority,
    @Query('type') type?: TaskType,
  ) {
    const csv = await this.reportsService.exportTasksCsv(user, {
      startDate,
      endDate,
      projectId,
      assignedToId,
      status,
      priority,
      type,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="nexora-report.csv"');
    res.send(csv);
  }
}
