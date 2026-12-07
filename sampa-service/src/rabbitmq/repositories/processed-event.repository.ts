import { AbstractRepository } from 'src/database/abstract.repository';
import { ProcessedEvent } from '../entities/processed-event.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { Repository } from 'typeorm';

@Injectable()
export class ProcessedEventRepository extends AbstractRepository<ProcessedEvent> {
  constructor(
    @InjectRepository(ProcessedEvent)
    private repository: Repository<ProcessedEvent>,
    private i18nService: I18nService,
  ) {
    super(repository, i18nService);
  }
}
