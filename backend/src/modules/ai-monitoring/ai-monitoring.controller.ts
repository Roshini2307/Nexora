import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MonitoringReportType, WorkspaceRole } from '@prisma/client';
import { Roles } from '../../common/decorators/auth.decorator';
import {
  AuthContextUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import {
  GenerateMonitoringReportDto,
  UpdateMonitoringSettingsDto,
} from './ai-monitoring.dto';
import { AiMonitoringService } from './ai-monitoring.service';

@ApiTags('AI Monitoring')
@ApiBearerAuth()
@Controller('ai-monitoring')
export class AiMonitoringController {
  constructor(private readonly monitoringService: AiMonitoringService) {}

  @Get('status')
  @ApiOperation({
    summary: 'Get AI monitoring agent status, schedule, live metrics, and latest report',
  })
  async getStatus(@CurrentUser() user: AuthContextUser) {
    return this.monitoringService.getMonitoringStatus(user);
  }

  @Get('reports')
  @ApiOperation({ summary: 'List permitted AI monitoring report history' })
  async listReports(
    @CurrentUser() user: AuthContextUser,
    @Query('reportType') reportType?: MonitoringReportType,
    @Query('limit') limit?: string,
  ) {
    return this.monitoringService.listReports(user, {
      reportType,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('reports/:id')
  @ApiOperation({ summary: 'Get a single AI monitoring report by ID' })
  async getReportById(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
  ) {
    return this.monitoringService.getReportById(user, id);
  }

  @Post('reports/generate')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({
    summary: 'Manually generate a Daily, Weekly, or Monthly AI monitoring report (Admin/Manager)',
  })
  async generateReport(
    @CurrentUser() user: AuthContextUser,
    @Body() dto: GenerateMonitoringReportDto,
  ) {
    return this.monitoringService.generateReport(user.workspaceId, dto, {
      triggerSource: 'MANUAL',
      actor: user,
    });
  }

  @Patch('settings')
  @Roles(WorkspaceRole.ADMIN)
  @ApiOperation({
    summary: 'Update AI monitoring schedule and access settings (Admin only)',
  })
  async updateSettings(
    @CurrentUser() user: AuthContextUser,
    @Body() dto: UpdateMonitoringSettingsDto,
  ) {
    return this.monitoringService.updateSettings(user, dto);
  }
}
