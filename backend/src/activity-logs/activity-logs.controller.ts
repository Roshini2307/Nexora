import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, AuthContextUser } from '../common/decorators/current-user.decorator';
import { ActivityLogsService } from './activity-logs.service';

@ApiTags('Activity Logs')
@ApiBearerAuth()
@Controller('activity-logs')
export class ActivityLogsController {
  constructor(private readonly activityLogs: ActivityLogsService) {}

  @Get()
  @ApiOperation({ summary: 'List permitted workspace audit activity logs' })
  async list(
    @CurrentUser() user: AuthContextUser,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.activityLogs.listForUser(user, {
      entityType,
      entityId,
      limit: limit ? Number(limit) : undefined,
    });
  }
}
