import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ValidationService } from 'src/common/validations/schema-validation.service';
import { EventTypeModule } from 'src/event-type/event-type.module';
import { EventExecutionHistory } from './entities/event-execution-history.entity';
import { Event } from './entities/event.entity';
import { EventController } from './event.controller';
import { EventRepository } from './event.repository';
import { EventService } from './event.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Event, EventExecutionHistory]),
    forwardRef(() => EventTypeModule),
  ],
  controllers: [EventController],
  providers: [EventService, EventRepository, ValidationService],
  exports: [EventRepository, ValidationService],
})
export class EventModule {}
