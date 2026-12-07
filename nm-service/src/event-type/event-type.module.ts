import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CheckEventTypeExistValidator } from 'src/common/validations/check-event-type-exists.validator';
import { EventType } from 'src/event-type/entities/event-type.entity';
import { EventModule } from 'src/event/event.module';
import { EventTypeController } from './event-type.controller';
import { EventTypeRepository } from './event-type.repository';
import { EventTypeService } from './event-type.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([EventType]),
    forwardRef(() => EventModule),
  ],
  controllers: [EventTypeController],
  providers: [
    EventTypeService,
    EventTypeRepository,
    CheckEventTypeExistValidator,
  ],
  exports: [EventTypeRepository],
})
export class EventTypeModule {}
