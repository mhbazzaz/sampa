import { RequestStatusController } from './request-status.controller';
import { RequestLayerLookupService } from './request-layer-lookup.service';
import { AdminTasksController } from './admin-tasks.controller';
import { AdminTasksService } from './admin-tasks.service';
import { Module } from '@nestjs/common';

@Module({
  controllers: [AdminTasksController, RequestStatusController],
  providers: [AdminTasksService, RequestLayerLookupService],
})
export class AdminTasksModule {}
