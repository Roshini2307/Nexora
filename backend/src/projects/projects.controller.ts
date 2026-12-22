import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectStatus, WorkspaceRole } from '@prisma/client';
import { Roles } from '../common/decorators/auth.decorator';
import { AuthContextUser, CurrentUser } from '../common/decorators/current-user.decorator';
import {
  AddProjectMemberDto,
  CreateProjectDto,
  UpdateProjectDto,
} from './dto/projects.dto';
import { ProjectsService } from './projects.service';

@ApiTags('Projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  @ApiOperation({ summary: 'List permitted workspace projects' })
  async list(
    @CurrentUser() user: AuthContextUser,
    @Query('status') status?: ProjectStatus,
    @Query('search') search?: string,
    @Query('includeArchived') includeArchived?: string,
    @Query('sortBy') sortBy?: 'name' | 'dueDate' | 'updatedAt' | 'createdAt',
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.projectsService.list(user, {
      status,
      search,
      includeArchived: includeArchived === 'true',
      sortBy,
      sortOrder,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post()
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Create a project (Admin/Manager)' })
  async create(
    @CurrentUser() user: AuthContextUser,
    @Body() dto: CreateProjectDto,
  ) {
    return this.projectsService.create(user, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get project overview, health, members and milestones' })
  async getById(@CurrentUser() user: AuthContextUser, @Param('id') id: string) {
    return this.projectsService.getById(user, id);
  }

  @Patch(':id')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Update project metadata (Admin/Manager)' })
  async update(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectsService.update(user, id, dto);
  }

  @Post(':id/archive')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Archive project (Admin/Manager)' })
  async archive(@CurrentUser() user: AuthContextUser, @Param('id') id: string) {
    return this.projectsService.archive(user, id);
  }

  @Post(':id/members')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Add or update project member role (Admin/Manager)' })
  async addMember(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Body() dto: AddProjectMemberDto,
  ) {
    return this.projectsService.addMember(user, id, dto);
  }

  @Delete(':id/members/:userId')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Remove project member (Admin/Manager)' })
  async removeMember(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Param('userId') userId: string,
  ) {
    return this.projectsService.removeMember(user, id, userId);
  }
}
