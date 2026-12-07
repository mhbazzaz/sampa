import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CronTime } from 'cron';
import { I18nService } from 'nestjs-i18n';
import { EventStatusEnum } from 'src/common/enums/event-status.enum';
import { ValidationService } from 'src/common/validations/schema-validation.service';
import { AbstractRepository } from 'src/database/abstract.repository';
import { EventType } from 'src/event-type/entities/event-type.entity';
import {
  DataSource,
  DeepPartial,
  EntityManager,
  FindOptionsWhere,
  Repository,
} from 'typeorm';
import {
  EventCreateItemDto,
  ScheduleDto,
} from './dto/request/create-event.dto';
import { FindAllAccessibleEventQueryDto } from './dto/request/find-all-event-dashboard.dto';
import { FindAllExecutionHistoryQueryDto } from './dto/request/find-all-event-execution-history-query.dto';
import { UpdateEventDto } from './dto/request/update-event.dto';
import { EventExecutionHistory } from './entities/event-execution-history.entity';
import { Event } from './entities/event.entity';

@Injectable()
export class EventRepository extends AbstractRepository<Event> {
  private readonly logger = new Logger(EventRepository.name);

  constructor(
    @InjectRepository(Event)
    private eventRepository: Repository<Event>,
    private readonly dataSource: DataSource,
    private readonly validationService: ValidationService,
    private readonly i18nService: I18nService,
  ) {
    super(eventRepository, i18nService);
  }

  //------------------------------
  private processCronDefinition(cronDef: ScheduleDto): string {
    const minute = cronDef?.minute ?? '*';
    const hour = cronDef?.hour ?? '*';
    const dayOfMonth = cronDef?.dayOfMonth ?? '*';
    const month = cronDef?.month ?? '*';
    const dayOfWeek = cronDef?.dayOfWeek ?? '*';

    return `${minute} ${hour} ${dayOfMonth} ${month} ${dayOfWeek}`.trim();
  }

  //------------------------------
  private buildCronWithSeconds(cron: string): string {
    return `0 ${cron}`.trim();
  }

  //------------------------------
  private validateCronExpression(cron: string): void {
    try {
      new CronTime(this.buildCronWithSeconds(cron), 'Asia/Tehran');
    } catch (error) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_INVALID_CRON_EXPRESSION', {
          args: { value: cron },
        }),
      );
    }
  }

  //------------------------------
  getNextCronDate(crons: string[], from: Date): Date | null {
    let nextDate: Date | null = null;

    for (const cron of crons) {
      try {
        const cronTime = new CronTime(
          this.buildCronWithSeconds(cron),
          'Asia/Tehran',
        );
        const date = cronTime.getNextDateFrom(from).toJSDate();

        if (!nextDate || date < nextDate) {
          nextDate = date;
        }
      } catch (error) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_INVALID_CRON_EXPRESSION', {
            args: { value: cron },
          }),
        );
      }
    }

    return nextDate;
  }

  //------------------------------
  async createEventsInTransaction(
    sourceId: string,
    events: EventCreateItemDto[],
  ): Promise<Event[]> {
    if (!sourceId || typeof sourceId !== 'string' || sourceId.trim() === '') {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_SOURCE_ID_REQUIRED'),
      );
    }

    if (!Array.isArray(events) || events.length === 0) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_EVENTS_ARRAY_REQUIRED'),
      );
    }

    for (const [index, item] of events.entries()) {
      if (item.crons?.length) {
        const cronExpressions = item.crons.map((cronDef: any) =>
          this.processCronDefinition(cronDef),
        );

        try {
          cronExpressions.forEach((cron) => this.validateCronExpression(cron));
        } catch (error) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_INVALID_CRON_AT_INDEX', {
              args: { index, cron: cronExpressions.join(',') },
            }),
          );
        }
      }
    }

    return await this.dataSource.transaction(async (manager: EntityManager) => {
      const createdEvents: Event[] = [];

      for (const [index, item] of events.entries()) {
        try {
          const eventType = await manager.findOne(EventType, {
            where: { id: item.eventTypeId },
          });

          if (!eventType) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_EVENT_TYPE_NOT_FOUND', {
                args: { eventTypeId: item.eventTypeId },
              }),
            );
          }

          if (!eventType.isActive) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_EVENT_TYPE_NOT_ACTIVE', {
                args: { eventTypeId: item.eventTypeId },
              }),
            );
          }

          if (!eventType.dataSchema) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_SCHEMA_IS_NOT_DEFINED', {
                args: { eventTypeId: item.eventTypeId },
              }),
            );
          }

          await this.validationService.validate(
            JSON.parse(eventType.dataSchema),
            item.data,
          );

          const cronExpressions = item.crons?.length
            ? item.crons.map((cronDef: any) =>
                this.processCronDefinition(cronDef),
              )
            : [];

          let scheduledAt: Date | null;

          if (item.scheduledAt) {
            scheduledAt = new Date(item.scheduledAt);

            if (isNaN(scheduledAt.getTime())) {
              throw new BadRequestException(
                this.i18nService.t('messages.ERROR_INVALID_SCHEDULED_AT'),
              );
            }
          } else if (cronExpressions.length) {
            const nextCronDate = this.getNextCronDate(
              cronExpressions,
              new Date(),
            );

            scheduledAt = nextCronDate ?? null;
          } else {
            const delayMs = Math.max(0, eventType.defaultDelaySeconds) * 1000;
            scheduledAt = new Date(Date.now() + delayMs);
          }

          if (cronExpressions.length && !scheduledAt) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_INVALID_CRON_EXPRESSION', {
                args: { value: cronExpressions.join(',') },
              }),
            );
          }

          const maxRetryCount = item.maxRetryCount ?? 3;

          if (maxRetryCount < 0) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_INVALID_MAX_RETRY_COUNT', {
                args: { maxRetryCount },
              }),
            );
          }

          const eventPlain: DeepPartial<Event> = {
            data: JSON.stringify(item.data),
            sourceId: sourceId.trim(),
            identifier: item.identifier,
            eventTypeId: item.eventTypeId,
            status: item.status ?? EventStatusEnum.SCHEDULED,
            scope: item.scope,
            crons: cronExpressions,
            maxRetryCount,
            retryAttempt: 0,
            scheduledAt,
            processedAt: null,
            nextRetryAt: null,
          };

          const event = manager.create(Event, eventPlain);
          event.eventType = eventType;
          const saved = await manager.save(event);

          createdEvents.push(saved);
        } catch (error) {
          if (
            error instanceof BadRequestException ||
            error.name === 'ValidationError'
          ) {
            throw error;
          }

          throw new InternalServerErrorException(
            this.i18nService.t('messages.ERROR_CREATING_EVENT'),
          );
        }
      }

      return createdEvents;
    });
  }

  //------------------------------
  async updateEventsInTransaction(
    where: FindOptionsWhere<Event>,
    updateBody: UpdateEventDto,
  ): Promise<Event> {
    const eventId = (where as any).id;

    return await this.dataSource.transaction(async (manager: EntityManager) => {
      try {
        const existingEvent = await manager.findOne(Event, {
          where: { id: eventId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!existingEvent) {
          throw new NotFoundException(
            this.i18nService.t('messages.ERROR_EVENT_NOT_FOUND'),
          );
        }

        const validationEventTypeId =
          updateBody.eventTypeId ?? existingEvent.eventTypeId;

        const eventType = await manager.findOne(EventType, {
          where: { id: validationEventTypeId },
        });

        if (!eventType) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_EVENT_TYPE_NOT_FOUND', {
              args: { eventTypeId: validationEventTypeId },
            }),
          );
        }

        if (!eventType.dataSchema) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_SCHEMA_IS_NOT_DEFINED', {
              args: { eventTypeId: validationEventTypeId },
            }),
          );
        }

        if (updateBody.data !== undefined) {
          await this.validationService.validate(
            JSON.parse(eventType.dataSchema),
            updateBody.data,
          );
        }

        let processedCrons: string[] | undefined;

        if (updateBody.crons !== undefined) {
          if (!Array.isArray(updateBody.crons)) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_INVALID_CRON_FIELD'),
            );
          }

          processedCrons = updateBody.crons.map((cronDef) =>
            this.processCronDefinition(cronDef),
          );

          processedCrons.forEach((cron) => this.validateCronExpression(cron));
        }

        const payload: DeepPartial<Event> = {};
        if (updateBody.data !== undefined) {
          payload.data = JSON.stringify(updateBody.data);
        }

        if (processedCrons !== undefined) {
          payload.crons = processedCrons;
        }

        if (updateBody.status !== undefined) {
          payload.status = updateBody.status;
        }

        if (updateBody.scope !== undefined) {
          payload.scope = updateBody.scope;
        }

        if (updateBody.identifier !== undefined) {
          payload.identifier = updateBody.identifier;
        }

        if (updateBody.maxRetryCount !== undefined) {
          if (updateBody.maxRetryCount < 0) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_INVALID_MAX_RETRY_COUNT', {
                args: {
                  maxRetryCount: updateBody.maxRetryCount,
                },
              }),
            );
          }

          payload.maxRetryCount = updateBody.maxRetryCount;
        }

        if (updateBody.sourceId !== undefined) {
          payload.sourceId = updateBody.sourceId;
        }

        if (updateBody.nextRetryAt !== undefined) {
          const nextRetryAt = new Date(updateBody.nextRetryAt);

          if (isNaN(nextRetryAt.getTime())) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_INVALID_NEXT_RETRY_AT'),
            );
          }

          payload.nextRetryAt = nextRetryAt;
        }

        if (updateBody.scheduledAt !== undefined) {
          const scheduledAt = new Date(updateBody.scheduledAt);

          if (isNaN(scheduledAt.getTime())) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_INVALID_SCHEDULED_AT'),
            );
          }

          payload.scheduledAt = scheduledAt;
        } else if (processedCrons !== undefined) {
          const nextCronDate = processedCrons.length
            ? this.getNextCronDate(processedCrons, new Date())
            : null;

          payload.scheduledAt = nextCronDate ?? null;

          if (processedCrons.length && !payload.scheduledAt) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_INVALID_CRON_EXPRESSION', {
                args: {
                  value: processedCrons.join(','),
                },
              }),
            );
          }
        }

        if (updateBody.eventTypeId !== undefined) {
          payload.eventTypeId = updateBody.eventTypeId;
        }

        await manager.update(Event, { id: eventId }, payload);

        const updatedEvent = await manager.findOne(Event, {
          where: { id: eventId },
          relations: {
            eventType: true,
          },
        });

        if (!updatedEvent) {
          throw new InternalServerErrorException(
            this.i18nService.t('messages.ERROR_EVENT_UPDATE_FAILED'),
          );
        }

        return updatedEvent;
      } catch (error) {
        if (
          error instanceof NotFoundException ||
          error instanceof BadRequestException
        ) {
          throw error;
        }

        throw new InternalServerErrorException(
          this.i18nService.t('messages.ERROR_EVENT_UPDATE_FAILED'),
        );
      }
    });
  }

  async findFilteredEvents(query: FindAllExecutionHistoryQueryDto) {
    const qb = this.eventRepository.createQueryBuilder('event').setFindOptions({
      where: {
        id: query.eventId,
        sourceId: query.sourceId,
        identifier: query.identifier,
        eventTypeId: query.eventTypeId,
        eventType: query.eventTypeCode ? { code: query.eventTypeCode } : undefined,
        scope: query.scope,
        status: query.status,
      },
      relations: { eventType: true, executionHistory: true },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: query.skip,
      take: query.take,
    });

    if (query.search) {
      // Use literal substring matching so '%' and '_' are treated as text.
      const payload = `(CASE WHEN event."data" IS JSON THEN event."data"::json ELSE NULL END)`;
      qb.andWhere(
        `(
          strpos(lower(event."sourceId"), lower(:search)) > 0 OR
          strpos(lower(event."identifier"), lower(:search)) > 0 OR
          strpos(lower(${payload} #>> '{Email,To}'), lower(:search)) > 0 OR
          strpos(lower(${payload} #>> '{Template_Data,RequestNumber}'), lower(:search)) > 0 OR
          strpos(lower(${payload} #>> '{Template_Data,ApplicantName}'), lower(:search)) > 0
        )`,
        { search: query.search },
      );
    }

    return qb.getManyAndCount();
  }

  //------------------------------
  async findAllEventDashboard(query: FindAllAccessibleEventQueryDto) {
    const qb = this.eventRepository
      .createQueryBuilder('event')
      .leftJoinAndSelect('event.eventType', 'eventType')
      .leftJoinAndSelect('event.executionHistory', 'executionHistory');

    if (query.sourceIds?.length) {
      qb.andWhere('event.sourceId IN (:...sourceIds)', {
        sourceIds: query.sourceIds,
      });
    } else if (query.sourceId) {
      qb.andWhere('event.sourceId = :sourceId', {
        sourceId: query.sourceId,
      });
    }

    if (query.identifier) {
      qb.andWhere('event.identifier = :identifier', {
        identifier: query.identifier,
      });
    }

    if (query.eventTypeId) {
      qb.andWhere('event.eventTypeId = :eventTypeId', {
        eventTypeId: query.eventTypeId,
      });
    }

    if (query.eventTypeCode) {
      qb.andWhere('eventType.code = :eventTypeCode', {
        eventTypeCode: query.eventTypeCode,
      });
    }

    if (query.scope) {
      qb.andWhere('event.scope = :scope', {
        scope: query.scope,
      });
    }

    if (query.scheduledAtFrom) {
      qb.andWhere('event.scheduledAt >= :scheduledAtFrom', {
        scheduledAtFrom: new Date(query.scheduledAtFrom),
      });
    }

    if (query.scheduledAtTo) {
      qb.andWhere('event.scheduledAt <= :scheduledAtTo', {
        scheduledAtTo: new Date(query.scheduledAtTo),
      });
    }

    if (query.processedAtFrom) {
      qb.andWhere('event.processedAt >= :processedAtFrom', {
        processedAtFrom: new Date(query.processedAtFrom),
      });
    }

    if (query.processedAtTo) {
      qb.andWhere('event.processedAt <= :processedAtTo', {
        processedAtTo: new Date(query.processedAtTo),
      });
    }

    if (query.isSuccess !== undefined) {
      qb.andWhere((subQuery) => {
        const existsQuery = subQuery
          .subQuery()
          .select('1')
          .from(EventExecutionHistory, 'history')
          .where('history.eventId = event.id')
          .andWhere('history.isSuccess = :isSuccess')
          .getQuery();

        return `EXISTS ${existsQuery}`;
      });

      qb.setParameter('isSuccess', query.isSuccess);
    }

    qb.orderBy('event.createdAt', 'DESC').skip(query.skip).take(query.take);

    const [events, total] = await qb.getManyAndCount();

    if (query.sourceIds?.length) {
      const grouped = events.reduce(
        (
          acc: Record<
            string,
            {
              sourceId: string;
              events: Event[];
            }
          >,
          event: Event,
        ) => {
          const key = event.sourceId || 'unknown';

          if (!acc[key]) {
            acc[key] = {
              sourceId: key,
              events: [],
            };
          }

          acc[key].events.push(event);

          return acc;
        },
        {},
      );

      return [Object.values(grouped), total];
    }

    return [events, total];
  }

  //------------------------------
  async resetStaleProcessingEvents(staleThresholdMs: number): Promise<void> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const staleDate = new Date(Date.now() - staleThresholdMs);

      await queryRunner.manager
        .createQueryBuilder()
        .update(Event)
        .set({
          status: EventStatusEnum.SCHEDULED,
          nextRetryAt: new Date(),
          updatedAt: new Date(),
        })
        .where('status = :status', {
          status: EventStatusEnum.PROCESSING,
        })
        .andWhere('updatedAt < :staleDate', {
          staleDate,
        })
        .execute();

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  //------------------------------
  async findStaleProcessingEvents(
    staleThresholdMs: number,
    batchSize: number,
  ): Promise<Event[]> {
    const staleDate = new Date(Date.now() - staleThresholdMs);

    return this.eventRepository
      .createQueryBuilder('event')
      .leftJoinAndSelect('event.eventType', 'eventType')
      .where('event.status = :status', {
        status: EventStatusEnum.PROCESSING,
      })
      .andWhere('event.updatedAt < :staleDate', {
        staleDate,
      })
      .andWhere('event.deletedAt IS NULL')
      .orderBy('event.updatedAt', 'ASC')
      .take(batchSize)
      .getMany();
  }

  //------------------------------
  async claimEvents(batchSize: number): Promise<Event[]> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const now = new Date();

      const events = await queryRunner.manager
        .createQueryBuilder(Event, 'event')
        .innerJoinAndSelect('event.eventType', 'eventType')
        .innerJoinAndSelect('eventType.eventCategory', 'eventCategory')
        .where('event.status = :status', {
          status: EventStatusEnum.SCHEDULED,
        })
        .andWhere(
          '(event.nextRetryAt IS NULL OR event.nextRetryAt <= CURRENT_TIMESTAMP)',
        )
        .andWhere(
          '(event.scheduledAt IS NULL OR event.scheduledAt <= CURRENT_TIMESTAMP)',
        )
        .andWhere('event.deletedAt IS NULL')
        .orderBy('event.createdAt', 'ASC')
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .take(batchSize)
        .getMany();

      if (events.length === 0) {
        await queryRunner.commitTransaction();
        return [];
      }

      const eventIds = events.map((event: Event) => event.id);

      await queryRunner.manager
        .createQueryBuilder()
        .update(Event)
        .set({
          status: EventStatusEnum.PROCESSING,
          updatedAt: new Date(),
        })
        .where('id IN (:...eventIds)', {
          eventIds,
        })
        .execute();

      await queryRunner.commitTransaction();

      return events;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
  //------------------------------
  async updateEventStatus(
    eventId: string,
    status: EventStatusEnum,
    retryAttempt: number,
    nextRetryAt: Date | null,
    processedAt: Date | null,
    scheduledAt?: Date | null,
    historyLog?: {
      isSuccess: boolean;
      errorMessage?: string;
      step?: string;
    },
  ): Promise<void> {
    const queryRunner = this.dataSource.createQueryRunner();

    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const normalizedNextRetryAt = nextRetryAt ? new Date(nextRetryAt) : null;

      const normalizedProcessedAt = processedAt ? new Date(processedAt) : null;

      const normalizedScheduledAt =
        scheduledAt !== undefined
          ? scheduledAt
            ? new Date(scheduledAt)
            : null
          : undefined;

      const payload: DeepPartial<Event> = {
        status,
        retryAttempt,
        nextRetryAt: normalizedNextRetryAt,
        processedAt: normalizedProcessedAt,
        updatedAt: new Date(),
      };

      if (normalizedScheduledAt !== undefined) {
        payload.scheduledAt = normalizedScheduledAt;
      }

      await queryRunner.manager
        .createQueryBuilder()
        .update(Event)
        .set(payload)
        .where('id = :id', {
          id: eventId,
        })
        .execute();

      if (historyLog) {
        const historyRecord = queryRunner.manager.create(
          EventExecutionHistory,
          {
            eventId,
            isSuccess: historyLog.isSuccess,
            retryAttempt,
            executedAt: new Date(),
            errorMessage: historyLog.errorMessage,
            step: historyLog.step,
          },
        );

        await queryRunner.manager.save(historyRecord);
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  //------------------------------
  async deleteEvent(where: FindOptionsWhere<Event>) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await queryRunner.manager
        .createQueryBuilder()
        .update(Event)
        .set({ status: EventStatusEnum.DEAD })
        .where(where)
        .execute();

      const result = await queryRunner.manager.softDelete(Event, where);

      await queryRunner.commitTransaction();
      return result;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
