import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WorkspaceRole } from '@prisma/client';
import { Roles } from '../common/decorators/auth.decorator';
import { AuthContextUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { DailyUpdatesService } from './daily-updates.service';
import {
  CreateDailyUpdateDto,
  ReviewDailyUpdateDto,
} from './dto/daily-updates.dto';

@ApiTags('Daily Updates')
@ApiBearerAuth()
@Controller()
export class DailyUpdatesController {
  constructor(private readonly dailyUpdatesService: DailyUpdatesService) {}

  @Get('tasks/:taskId/updates')
  @ApiOperation({ summary: 'List dated daily work updates for an existing task' })
  async listByTask(
    @CurrentUser() user: AuthContextUser,
    @Param('taskId') taskId: string,
  ) {
    return this.dailyUpdatesService.listByTask(user, taskId);
  }

  @Post('tasks/:taskId/updates')
  @ApiOperation({ summary: 'Submit a dated daily work update for an existing task' })
  async createForTask(
    @CurrentUser() user: AuthContextUser,
    @Param('taskId') taskId: string,
    @Body() dto: CreateDailyUpdateDto,
  ) {
    return this.dailyUpdatesService.createForTask(user, taskId, dto);
  }

  @Post('updates/:id/correct')
  @ApiOperation({ summary: 'Submit an auditable correction to a daily update' })
  async correct(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Body() dto: CreateDailyUpdateDto,
  ) {
    return this.dailyUpdatesService.correctUpdate(user, id, dto);
  }

  @Patch('updates/:id/review')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Acknowledge or request clarification on a daily update (Admin/Manager)' })
  async review(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Body() dto: ReviewDailyUpdateDto,
  ) {
    return this.dailyUpdatesService.reviewUpdate(user, id, dto);
  }
}
