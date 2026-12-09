import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WorkspaceRole } from '@prisma/client';
import { Roles } from '../common/decorators/auth.decorator';
import { AuthContextUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { InviteUserDto, UpdateUserMembershipDto } from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List workspace users and workload' })
  async list(
    @CurrentUser() user: AuthContextUser,
    @Query('search') search?: string,
    @Query('role') role?: WorkspaceRole,
  ) {
    return this.usersService.listWorkspaceUsers(user.workspaceId, { search, role });
  }

  @Get('invitations')
  @Roles(WorkspaceRole.ADMIN)
  @ApiOperation({ summary: 'List pending workspace invitations (Admin only)' })
  async listInvitations(@CurrentUser() user: AuthContextUser) {
    return this.usersService.listPendingInvitations(user.workspaceId);
  }

  @Post('invite')
  @Roles(WorkspaceRole.ADMIN)
  @ApiOperation({ summary: 'Invite a user to the workspace (Admin only)' })
  async invite(@CurrentUser() user: AuthContextUser, @Body() dto: InviteUserDto) {
    return this.usersService.inviteUser(user, dto);
  }

  @Patch(':id')
  @Roles(WorkspaceRole.ADMIN)
  @ApiOperation({ summary: 'Update user role or active status (Admin only)' })
  async update(
    @CurrentUser() user: AuthContextUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserMembershipDto,
  ) {
    return this.usersService.updateUserMembership(user, id, dto);
  }
}
