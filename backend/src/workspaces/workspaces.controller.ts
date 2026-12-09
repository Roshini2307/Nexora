import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WorkspaceRole } from '@prisma/client';
import { Roles } from '../common/decorators/auth.decorator';
import { AuthContextUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { UpdateWorkspaceDto } from './dto/workspaces.dto';
import { WorkspacesService } from './workspaces.service';

@ApiTags('Workspaces')
@ApiBearerAuth()
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  @Get('current')
  @ApiOperation({ summary: 'Get current workspace details' })
  async getCurrent(@CurrentUser() user: AuthContextUser) {
    return this.workspacesService.getCurrent(user.workspaceId);
  }

  @Patch('current')
  @Roles(WorkspaceRole.ADMIN)
  @ApiOperation({ summary: 'Update current workspace settings (Admin only)' })
  async updateCurrent(
    @CurrentUser() user: AuthContextUser,
    @Body() dto: UpdateWorkspaceDto,
  ) {
    return this.workspacesService.updateCurrent(user, dto);
  }

  @Get('current/members')
  @ApiOperation({ summary: 'List active members of current workspace' })
  async getMembers(@CurrentUser() user: AuthContextUser) {
    return this.workspacesService.getCurrentMembers(user.workspaceId);
  }
}
