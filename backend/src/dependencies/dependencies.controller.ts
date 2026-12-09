import { Body, Controller, Delete, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WorkspaceRole } from '@prisma/client';
import { Roles } from '../common/decorators/auth.decorator';
import { AuthContextUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { DependenciesService } from './dependencies.service';
import { CreateDependencyDto } from './dto/dependencies.dto';

@ApiTags('Dependencies')
@ApiBearerAuth()
@Controller()
export class DependenciesController {
  constructor(private readonly dependenciesService: DependenciesService) {}

  @Post('tasks/:taskId/dependencies')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Add task dependency (Admin/Manager)' })
  async add(
    @CurrentUser() user: AuthContextUser,
    @Param('taskId') taskId: string,
    @Body() dto: CreateDependencyDto,
  ) {
    return this.dependenciesService.addDependency(user, taskId, dto);
  }

  @Delete('dependencies/:id')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Remove task dependency (Admin/Manager)' })
  async remove(@CurrentUser() user: AuthContextUser, @Param('id') id: string) {
    return this.dependenciesService.removeDependency(user, id);
  }
}
