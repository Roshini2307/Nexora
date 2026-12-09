import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WorkspaceRole } from '@prisma/client';
import { Roles } from '../common/decorators/auth.decorator';
import { AuthContextUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateMilestoneDto, UpdateMilestoneDto } from './dto/milestones.dto';
import { MilestonesService } from './milestones.service';

@ApiTags('Milestones')
@ApiBearerAuth()
@Controller()
export class MilestonesController {
  constructor(private readonly milestonesService: MilestonesService) {}

  @Get('projects/:projectId/milestones')
  @ApiOperation({ summary: 'List milestones with computed completion for a project' })
  async list(
    @CurrentUser() user: AuthContextUser,
    @Param('projectId') projectId: string,
  ) {
    return this.milestonesService.listByProject(user, projectId);
  }

  @Post('projects/:projectId/milestones')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Create milestone in a project (Admin/Manager)' })
  async create(
    @CurrentUser() user: AuthContextUser,
    @Param('projectId') projectId: string,
    @Body() dto: CreateMilestoneDto,
  ) {
    return this.milestonesService.create(user, projectId, dto);
  }

  @Patch('milestones/:id')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Update milestone (Admin/Manager)' })
  async update(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Body() dto: UpdateMilestoneDto,
  ) {
    return this.milestonesService.update(user, id, dto);
  }

  @Delete('milestones/:id')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Delete milestone (Admin/Manager)' })
  async delete(@CurrentUser() user: AuthContextUser, @Param('id') id: string) {
    return this.milestonesService.delete(user, id);
  }
}
