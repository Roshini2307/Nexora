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
import { TaskPriority, TaskStatus, TaskType, WorkspaceRole } from '@prisma/client';
import { Roles } from '../common/decorators/auth.decorator';
import { AuthContextUser, CurrentUser } from '../common/decorators/current-user.decorator';
import {
  AssignTaskDto,
  CreateSubtaskDto,
  CreateTaskDto,
  UpdateSubtaskDto,
  UpdateTaskDto,
  UpdateTaskStatusDto,
} from './dto/tasks.dto';
import { TasksService } from './tasks.service';

@ApiTags('Tasks')
@ApiBearerAuth()
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  @ApiOperation({ summary: 'List permitted project and/or independent tasks' })
  async list(
    @CurrentUser() user: AuthContextUser,
    @Query('type') type?: TaskType,
    @Query('projectId') projectId?: string,
    @Query('milestoneId') milestoneId?: string,
    @Query('status') status?: TaskStatus,
    @Query('priority') priority?: TaskPriority,
    @Query('assignedToId') assignedToId?: string,
    @Query('mine') mine?: string,
    @Query('overdue') overdue?: string,
    @Query('search') search?: string,
    @Query('sortBy')
    sortBy?:
      | 'dueDate'
      | 'priority'
      | 'status'
      | 'progress'
      | 'updatedAt'
      | 'createdAt'
      | 'title',
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.tasksService.list(user, {
      type,
      projectId,
      milestoneId,
      status,
      priority,
      assignedToId,
      mine: mine === 'true',
      overdue: overdue === 'true',
      search,
      sortBy,
      sortOrder,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post()
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Create a project task or independent task (Admin/Manager)' })
  async create(
    @CurrentUser() user: AuthContextUser,
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasksService.create(user, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get task details, subtasks, updates, comments, attachments and dependencies' })
  async getById(@CurrentUser() user: AuthContextUser, @Param('id') id: string) {
    return this.tasksService.getById(user, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update task details or progress' })
  async update(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.update(user, id, dto);
  }

  @Patch(':id/assign')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Assign or reassign a task (Admin/Manager)' })
  async assign(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Body() dto: AssignTaskDto,
  ) {
    return this.tasksService.assign(user, id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update task status and progress' })
  async updateStatus(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Body() dto: UpdateTaskStatusDto,
  ) {
    return this.tasksService.updateStatus(user, id, dto);
  }

  @Delete(':id')
  @Roles(WorkspaceRole.ADMIN, WorkspaceRole.MANAGER)
  @ApiOperation({ summary: 'Archive a task (Admin/Manager)' })
  async archive(@CurrentUser() user: AuthContextUser, @Param('id') id: string) {
    return this.tasksService.archive(user, id);
  }

  @Post(':id/subtasks')
  @ApiOperation({ summary: 'Add subtask to task' })
  async addSubtask(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Body() dto: CreateSubtaskDto,
  ) {
    return this.tasksService.addSubtask(user, id, dto);
  }

  @Patch('subtasks/:subtaskId')
  @ApiOperation({ summary: 'Update subtask' })
  async updateSubtask(
    @CurrentUser() user: AuthContextUser,
    @Param('subtaskId') subtaskId: string,
    @Body() dto: UpdateSubtaskDto,
  ) {
    return this.tasksService.updateSubtask(user, subtaskId, dto);
  }

  @Delete('subtasks/:subtaskId')
  @ApiOperation({ summary: 'Delete subtask' })
  async deleteSubtask(
    @CurrentUser() user: AuthContextUser,
    @Param('subtaskId') subtaskId: string,
  ) {
    return this.tasksService.deleteSubtask(user, subtaskId);
  }
}
