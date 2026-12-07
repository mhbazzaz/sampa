import { BadRequestException, Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { EventCategory } from 'src/event-category/entities/event-category.entity';
import { EventTypeRepository } from 'src/event-type/event-type.repository';
import {
  FindOneOptions,
  FindOptionsOrder,
  FindOptionsRelations,
  FindOptionsWhere,
  ILike,
} from 'typeorm';
import { CreateEventCategoryDto } from './dto/request/create-event-category.dto';
import { FindFilteredEventCategoryDto } from './dto/request/find-filtered-category.dto';
import { EventCategoryRepository } from './event-category.repository';

@Injectable()
export class EventCategoryService {
  constructor(
    private readonly eventCategoryRepository: EventCategoryRepository,
    private readonly eventTypeRepository: EventTypeRepository,
    private readonly i18nService: I18nService,
  ) {}

  //------------------------------
  async create(data: CreateEventCategoryDto): Promise<EventCategory> {
    return this.eventCategoryRepository.save(data);
  }

  //------------------------------
  async findOne(
    data: FindOneOptions<EventCategory>,
  ): Promise<EventCategory | null> {
    return this.eventCategoryRepository.findOne(data);
  }

  //------------------------------
  async findAll() {
    return this.eventCategoryRepository.findAll();
  }

  //------------------------------
  async update(
    data: FindOptionsWhere<EventCategory>,
    updateCategory: Partial<EventCategory>,
  ) {
    return this.eventCategoryRepository.update(data, updateCategory);
  }

  //------------------------------
  async remove(id: string) {
    const eventType = await this.eventTypeRepository.findOne({
      where: { eventCategoryId: id },
    });
    if (eventType) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_HAS_RELATION', {
          args: { property: this.i18nService.t('objects.event type') },
        }),
      );
    }
    return this.eventCategoryRepository.findAndDelete({ id });
  }

  //------------------------------
  async findAllPagination(query: FindFilteredEventCategoryDto) {
    const options: {
      where?: FindOptionsWhere<EventCategory>;
      relations?: FindOptionsRelations<EventCategory>;
      order: FindOptionsOrder<EventCategory>;
    } = {
      where: {
        name: query.name ? ILike(`%${query.name}%`) : undefined,
        nameFa: query.nameFa ? ILike(`%${query.nameFa}%`) : undefined,
      },
      relations: { eventTypes: true },
      order: { createdAt: 'DESC' },
    };

    if (query.skip !== undefined && query.take !== undefined) {
      return this.eventCategoryRepository.findAllPagination(
        query.skip,
        query.take,
        options,
      );
    }

    const data = await this.eventCategoryRepository.findAll(options);
    return [data, data.length];
  }
}
