import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { I18nService } from 'nestjs-i18n';
import { AbstractRepository } from 'src/database/abstract.repository';
import { EventType } from 'src/event-type/entities/event-type.entity';
import { FindOptionsWhere, Repository } from 'typeorm';

@Injectable()
export class EventTypeRepository extends AbstractRepository<EventType> {
  constructor(
    @InjectRepository(EventType)
    private eventTypeRepository: Repository<EventType>,
    private readonly i18nService: I18nService,
  ) {
    super(eventTypeRepository, i18nService);
  }

  async updateAtVersion(
    where: FindOptionsWhere<EventType>,
    changes: Partial<EventType>,
    expectedVersion: number,
  ): Promise<EventType> {
    return this.eventTypeRepository.manager.transaction(async (manager) => {
      const record = await manager.findOne(EventType, {
        where,
        lock: { mode: 'pessimistic_write' },
      });
      if (!record) {
        throw new NotFoundException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_RECORD'),
        );
      }
      if (record._v !== expectedVersion) {
        throw new ConflictException(
          'This event type has changed. Reload it before saving.',
        );
      }
      return manager.save(EventType, { ...record, ...changes });
    });
  }
}
