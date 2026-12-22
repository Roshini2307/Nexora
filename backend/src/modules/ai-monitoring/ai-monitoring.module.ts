import { Module } from '@nestjs/common';
import { AiMonitoringController } from './ai-monitoring.controller';
import { AiMonitoringScheduler } from './ai-monitoring.scheduler';
import { AiMonitoringService } from './ai-monitoring.service';

@Module({
  controllers: [AiMonitoringController],
  providers: [AiMonitoringService, AiMonitoringScheduler],
  exports: [AiMonitoringService],
})
export class AiMonitoringModule {}
