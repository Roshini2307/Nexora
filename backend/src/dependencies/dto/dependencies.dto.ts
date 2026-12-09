import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DependencyType } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';

export class CreateDependencyDto {
  @ApiProperty({ description: 'ID of the prerequisite task' })
  @IsUUID()
  dependsOnTaskId!: string;

  @ApiPropertyOptional({ enum: DependencyType, default: DependencyType.BLOCKS })
  @IsOptional()
  @IsEnum(DependencyType)
  dependencyType?: DependencyType;
}
