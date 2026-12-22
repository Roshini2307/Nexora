import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MonitoringReportType } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

export class GenerateMonitoringReportDto {
  @ApiProperty({ enum: MonitoringReportType, default: MonitoringReportType.DAILY })
  @IsEnum(MonitoringReportType)
  reportType!: MonitoringReportType;

  @ApiPropertyOptional({ description: 'Optional ISO end date/time for report period' })
  @IsOptional()
  @IsDateString()
  periodEnd?: string;
}

export class UpdateMonitoringSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  dailyEnabled?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 23 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  dailyHourUtc?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  weeklyEnabled?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 6, description: '0 = Sunday, 6 = Saturday' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  weeklyDayOfWeek?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 23 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  weeklyHourUtc?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  monthlyEnabled?: boolean;

  @ApiPropertyOptional({ minimum: 1, maximum: 28 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(28)
  monthlyDayOfMonth?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 23 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  monthlyHourUtc?: number;

  @ApiPropertyOptional({
    description: 'Allow employees to view sanitized non-confidential monitoring summaries',
  })
  @IsOptional()
  @IsBoolean()
  employeeCanView?: boolean;
}
