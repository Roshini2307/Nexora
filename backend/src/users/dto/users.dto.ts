import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MembershipStatus, WorkspaceRole } from '@prisma/client';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class InviteUserDto {
  @ApiProperty({ example: 'new.hire@nexora.local' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: 'Taylor Lin' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiProperty({ enum: WorkspaceRole, default: WorkspaceRole.EMPLOYEE })
  @IsEnum(WorkspaceRole)
  role!: WorkspaceRole;
}

export class UpdateUserMembershipDto {
  @ApiPropertyOptional({ enum: WorkspaceRole })
  @IsOptional()
  @IsEnum(WorkspaceRole)
  role?: WorkspaceRole;

  @ApiPropertyOptional({ enum: MembershipStatus })
  @IsOptional()
  @IsEnum(MembershipStatus)
  status?: MembershipStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  jobTitle?: string;
}
