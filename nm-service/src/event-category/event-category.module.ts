import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CheckEventCategoryExistValidator } from 'src/common/validations/check-event-category-exists.validator';
import { EventCategory } from 'src/event-category/entities/event-category.entity';
import { EventTypeModule } from 'src/event-type/event-type.module';
import { EventCategoryController } from './event-category.controller';
import { EventCategoryRepository } from './event-category.repository';
import { EventCategoryService } from './event-category.service';

@Module({
  imports: [TypeOrmModule.forFeature([EventCategory]), EventTypeModule],
  controllers: [EventCategoryController],
  providers: [
    EventCategoryService,
    EventCategoryRepository,
    CheckEventCategoryExistValidator,
  ],
  exports: [EventCategoryRepository],
})
export class EventCategoryModule {}
