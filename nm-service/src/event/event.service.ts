import { BadRequestException, Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { ValidationService } from 'src/common/validations/schema-validation.service';
import { EventTypeRepository } from 'src/event-type/event-type.repository';
import { FindOneOptions, FindOptionsWhere } from 'typeorm';
import { BulkCreateEventsDto } from './dto/request/create-event.dto';
import { FindAllAccessibleEventQueryDto } from './dto/request/find-all-event-dashboard.dto';
import { FindAllExecutionHistoryQueryDto } from './dto/request/find-all-event-execution-history-query.dto';
import { FindAllEventQueryDto } from './dto/request/find-all-event-query.dto';
import { UpdateEventDto } from './dto/request/update-event.dto';
import { Event } from './entities/event.entity';
import { EventRepository } from './event.repository';

@Injectable()
export class EventService {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly eventTypeRepository: EventTypeRepository,
    private readonly validationService: ValidationService,
    private readonly i18nService: I18nService,
  ) {}

  //------------------------------
  async create(data: BulkCreateEventsDto): Promise<Event[]> {
    const { sourceId, events } = data;

    return await this.eventRepository.createEventsInTransaction(
      sourceId,
      events,
    );
  }

  //------------------------------
  async findOne(data: FindOneOptions<Event>): Promise<Event | null> {
    return this.eventRepository.findOne(data);
  }

  //------------------------------
  async findAll() {
    return this.eventRepository.findAll();
  }

  //------------------------------
  async update(
    where: FindOptionsWhere<Event>,
    updateBody: UpdateEventDto,
  ): Promise<Event> {
    if (!where || !(where as any).id) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_EVENT_ID_REQUIRED'),
      );
    }

    return await this.eventRepository.updateEventsInTransaction(
      where,
      updateBody,
    );
  }

  //------------------------------
  async remove(id: string) {
    return this.eventRepository.deleteEvent({ id });
  }

  //------------------------------
  async findAllPagination(query: FindAllEventQueryDto) {
    const where: FindOptionsWhere<Event> = {};

    if (query.sourceId) {
      where.sourceId = query.sourceId;
    }

    if (query.identifier) {
      where.identifier = query.identifier;
    }

    if (query.eventTypeId) {
      where.eventTypeId = query.eventTypeId;
    }

    if (query.eventTypeCode) {
      where.eventType = {
        ...(where.eventType as object),
        code: query.eventTypeCode,
      };
    }

    if (query.scope) {
      where.scope = query.scope;
    }

    return this.eventRepository.findAllPagination(query.skip, query.take, {
      where,
      relations: { eventType: true, executionHistory: true },
      order: { createdAt: 'DESC' },
    });
  }

  //------------------------------
  async findAllAccessibleEvents(query: FindAllAccessibleEventQueryDto) {
    return this.eventRepository.findAllEventDashboard(query);
  }

  //------------------------------
  async findAllWithExecutionHistories(query: FindAllExecutionHistoryQueryDto) {
    const where: FindOptionsWhere<Event> = {};

    if (query.eventId) {
      where.id = query.eventId;
    }

    if (query.sourceId) {
      where.sourceId = query.sourceId;
    }

    if (query.identifier) {
      where.identifier = query.identifier;
    }

    if (query.eventTypeId) {
      where.eventTypeId = query.eventTypeId;
    }

    if (query.eventTypeCode) {
      where.eventType = {
        ...(where.eventType as object),
        code: query.eventTypeCode,
      };
    }

    if (query.scope) {
      where.scope = query.scope;
    }

    return this.eventRepository.findAllPagination(query.skip, query.take, {
      where,
      relations: { eventType: true, executionHistory: true },
      order: { createdAt: 'DESC' },
    });
  }
}
