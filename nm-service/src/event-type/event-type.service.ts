import { BadRequestException, Injectable } from '@nestjs/common';
import { ValidationService } from 'src/common/validations/schema-validation.service';
import { I18nService } from 'nestjs-i18n';
import { EventRepository } from 'src/event/event.repository';
import { FindOneOptions, FindOptionsWhere, ILike } from 'typeorm';
import { CreateEventTypeDto } from './dto/request/create-event-type.dto';
import { FindFilteredEventTypeUserScopeDto } from './dto/request/find-filtered-type-user-scope.dto';
import { FindFilteredEventTypeDto } from './dto/request/find-filtered-type.dto';
import { UpdateEventTypeDto } from './dto/request/update-event-type.dto';
import { EventType } from './entities/event-type.entity';
import { EventTypeRepository } from './event-type.repository';

@Injectable()
export class EventTypeService {
  constructor(
    private readonly eventTypeRepository: EventTypeRepository,
    private readonly eventRepository: EventRepository,
    private readonly validationService: ValidationService,
    private readonly i18nService: I18nService,
  ) {}

  //------------------------------
  private async validateDataSchema(dataSchema: string): Promise<void> {
    try {
      const parsedSchema = JSON.parse(dataSchema);
      await this.validationService.validateSchema(parsedSchema);
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }

      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_INVALID_JSON_SCHEMA'),
      );
    }
  }

  //------------------------------
  async create(data: CreateEventTypeDto): Promise<EventType> {
    // await this.validateDataSchema(data.dataSchema);
    return this.eventTypeRepository.save(data);
  }

  //------------------------------
  async findOne(data: FindOneOptions<EventType>): Promise<EventType | null> {
    return this.eventTypeRepository.findOne({
      ...data,
      relations: { eventCategory: true },
    });
  }

  //------------------------------
  async findAll() {
    return this.eventTypeRepository.findAll();
  }

  //------------------------------
  async update(where: FindOptionsWhere<EventType>, body: UpdateEventTypeDto) {
    // if (body.dataSchema !== undefined) {
    //   await this.validateDataSchema(body.dataSchema);
    // }

    return this.eventTypeRepository.update(where, body);
  }

  //------------------------------
  async remove(id: string) {
    const event = await this.eventRepository.findOne({
      where: { eventTypeId: id },
    });
    if (event) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_HAS_RELATION', {
          args: { property: this.i18nService.t('objects.event type') },
        }),
      );
    }
    return this.eventTypeRepository.findAndDelete({ id });
  }

  //------------------------------
  async findUserScope(query: FindFilteredEventTypeUserScopeDto) {
    return this.eventTypeRepository.findOne({
      where: {
        code: query.code ?? undefined,
      },
      relations: { events: true },
      order: { createdAt: 'DESC' },
    });
  }

  //------------------------------
  async findAllPagination(query: FindFilteredEventTypeDto) {
    return this.eventTypeRepository.findAllPagination(query.skip, query.take, {
      where: {
        name: query.name ? ILike(`%${query.name}%`) : undefined,
        nameFa: query.nameFa ? ILike(`%${query.nameFa}%`) : undefined,
        code: query.code ? ILike(`%${query.code}%`) : undefined,
      },
      relations: { events: true },
      order: { createdAt: 'DESC' },
    });
  }
}
