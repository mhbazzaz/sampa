import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { I18nService } from 'nestjs-i18n';
import { AbstractRepository } from 'src/database/abstract.repository';
import { EventCategory } from 'src/event-category/entities/event-category.entity';
import { Repository } from 'typeorm';

@Injectable()
export class EventCategoryRepository extends AbstractRepository<EventCategory> {
  constructor(
    @InjectRepository(EventCategory)
    private eventCategoryRepository: Repository<EventCategory>,
    private readonly i18nService: I18nService,
  ) {
    super(eventCategoryRepository, i18nService);
  }
}
