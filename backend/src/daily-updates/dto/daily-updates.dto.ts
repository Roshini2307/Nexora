import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DailyUpdateReviewStatus, TaskStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateDailyUpdateDto {
  @ApiPropertyOptional({ description: 'ISO date for the daily update; defaults to today' })
  @IsOptional()
  @IsDateString()
  updateDate?: string;

  @ApiProperty({ minimum: 0, maximum: 100, example: 70 })
  @IsInt()
  @Min(0)
  @Max(100)
  progress!: number;

  @ApiProperty({ example: 'Completed backend endpoints and integration tests.' })
  @IsString()
  @MinLength(3)
  @MaxLength(4000)
  workCompleted!: string;

  @ApiProperty({ example: 'Wire frontend components and responsive verification.' })
  @IsString()
  @MinLength(3)
  @MaxLength(4000)
  remainingWork!: string;

  @ApiPropertyOptional({ example: 'Waiting on staging DNS certificate.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  blockers?: string;

  @ApiPropertyOptional({ enum: TaskStatus })
  @IsOptional()
  @IsEnum(TaskStatus)
  nextStatus?: TaskStatus;
}

export class ReviewDailyUpdateDto {
  @ApiProperty({
    enum: [
      DailyUpdateReviewStatus.ACKNOWLEDGED,
      DailyUpdateReviewStatus.CLARIFICATION_REQUESTED,
    ],
  })
  @IsEnum(DailyUpdateReviewStatus)
  reviewStatus!: DailyUpdateReviewStatus;

  @ApiPropertyOptional({ example: 'Thanks, let us resolve the DNS blocker today.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reviewNote?: string;
}
