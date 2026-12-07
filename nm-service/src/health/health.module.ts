import { Module } from '@nestjs/common';
import { EventProcessingModule } from 'src/event-processing/event-processing.module';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

@Module({
  imports: [EventProcessingModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
