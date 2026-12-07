import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { I18nService } from 'nestjs-i18n';
import { AbstractRepository } from 'src/database/abstract.repository';
import { EventType } from 'src/event-type/entities/event-type.entity';
import { Repository } from 'typeorm';

@Injectable()
export class EventTypeRepository extends AbstractRepository<EventType> {
  constructor(
    @InjectRepository(EventType)
    private eventTypeRepository: Repository<EventType>,
    private readonly i18nService: I18nService,
  ) {
    super(eventTypeRepository, i18nService);
  }
}
