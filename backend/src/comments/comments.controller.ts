import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthContextUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/comments.dto';

@ApiTags('Comments')
@ApiBearerAuth()
@Controller()
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Get('tasks/:taskId/comments')
  @ApiOperation({ summary: 'List task comments' })
  async listTaskComments(
    @CurrentUser() user: AuthContextUser,
    @Param('taskId') taskId: string,
  ) {
    return this.commentsService.listTaskComments(user, taskId);
  }

  @Post('tasks/:taskId/comments')
  @ApiOperation({ summary: 'Post a comment with optional @mentions on a task' })
  async createTaskComment(
    @CurrentUser() user: AuthContextUser,
    @Param('taskId') taskId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.commentsService.createTaskComment(user, taskId, dto);
  }

  @Get('projects/:projectId/comments')
  @ApiOperation({ summary: 'List project comments' })
  async listProjectComments(
    @CurrentUser() user: AuthContextUser,
    @Param('projectId') projectId: string,
  ) {
    return this.commentsService.listProjectComments(user, projectId);
  }

  @Post('projects/:projectId/comments')
  @ApiOperation({ summary: 'Post a comment on a project' })
  async createProjectComment(
    @CurrentUser() user: AuthContextUser,
    @Param('projectId') projectId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.commentsService.createProjectComment(user, projectId, dto);
  }
}
