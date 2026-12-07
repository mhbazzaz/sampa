import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { EventStatusEnum } from 'src/common/enums/event-status.enum';
import { Dotenv } from 'src/config/dotenv';
import { EventRepository } from 'src/event/event.repository';
import { Event } from '../../event/entities/event.entity';
import { JobExecutorService } from './job-executor.service';
import { RetryPolicyService } from './retry-policy.service';

@Injectable()
export class EventWorkerService {
  private readonly logger = new Logger(EventWorkerService.name);
  private readonly pollingIntervalMs: number;
  private readonly staleThresholdMs: number;
  private readonly batchSize: number;

  private isRunning = false;

  private metrics = {
    totalProcessed: 0,
    totalSucceeded: 0,
    totalFailed: 0,
    totalRecovered: 0,
    lastRunAt: null as Date | null,
  };

  constructor(
    private readonly eventRepository: EventRepository,
    private readonly jobExecutorService: JobExecutorService,
    private readonly retryPolicyService: RetryPolicyService,
  ) {
    this.pollingIntervalMs = Dotenv.instance.env.JOB_POLLING_INTERVAL_MS;
    this.staleThresholdMs = Dotenv.instance.env.JOB_STALE_THRESHOLD_MS;
    this.batchSize = Dotenv.instance.env.JOB_BATCH_SIZE;

    this.logger.log(
      `Worker initialized with polling interval: ${this.pollingIntervalMs}ms, stale threshold: ${this.staleThresholdMs}ms, batch size: ${this.batchSize}`,
    );
  }

  getMetrics() {
    return { ...this.metrics };
  }

  @Interval(Dotenv.instance.env.JOB_POLLING_INTERVAL_MS)
  async processTick(): Promise<void> {
    if (this.isRunning) {
      this.logger.debug('Worker already running, skipping tick');

      return;
    }

    this.isRunning = true;
    const startTime = Date.now();
    this.metrics.lastRunAt = new Date();

    try {
      await this.recoverStaleEvents();
      const events = await this.eventRepository.claimEvents(this.batchSize);

      if (events.length === 0) {
        return;
      }

      this.logger.log(`Claimed ${events.length} events for processing`);

      await this.processEvents(events);
      const duration = Date.now() - startTime;

      this.logger.log(`Worker tick completed in ${duration}ms`);
    } catch (error: any) {
      this.logger.error(`Worker tick failed: ${error.message}`, error.stack);
    } finally {
      this.metrics.lastRunAt = new Date();
      this.isRunning = false;
    }
  }

  private async processEvents(events: Event[]): Promise<void> {
    const concurrencyLimit = Math.min(10, events.length);

    let successCount = 0;
    let deadCount = 0;
    let retryCount = 0;

    for (let i = 0; i < events.length; i += concurrencyLimit) {
      const batch = events.slice(i, i + concurrencyLimit);

      const batchResults = await Promise.allSettled(
        batch.map((event) => this.processEvent(event)),
      );

      for (const result of batchResults) {
        if (result.status === 'fulfilled') {
          if (result.value.success) {
            successCount++;
          } else if (result.value.isDead) {
            deadCount++;
          } else {
            retryCount++;
          }
        }
      }
    }

    this.metrics.totalProcessed += events.length;
    this.metrics.totalSucceeded += successCount;
    this.metrics.totalFailed += deadCount + retryCount;

    this.logger.log(
      `Batch complete: ${successCount} succeeded, ${deadCount} failed (DEAD), ${retryCount} scheduled for retry`,
    );
  }

  private async recoverStaleEvents(): Promise<void> {
    const staleEvents = await this.eventRepository.findStaleProcessingEvents(
      this.staleThresholdMs,
      this.batchSize,
    );

    if (staleEvents.length === 0) {
      return;
    }

    this.logger.warn(`Found ${staleEvents.length} stale events, recovering...`);
    let recoveredCount = 0;
    let deadCount = 0;

    for (const event of staleEvents) {
      const maxRetry = await this.retryPolicyService.getMaxRetry(event);
      const newRetryAttempt = event.retryAttempt + 1;

      if (newRetryAttempt <= maxRetry) {
        const nextRetryAt = await this.retryPolicyService.calculateNextRetryAt(
          event,
          newRetryAttempt,
        );

        if (!nextRetryAt || isNaN(nextRetryAt.getTime())) {
          throw new Error(
            `Invalid retry date generated for stale event ${event.id}`,
          );
        }

        await this.eventRepository.updateEventStatus(
          event.id,
          EventStatusEnum.SCHEDULED,
          newRetryAttempt,
          nextRetryAt,
          null,
        );

        recoveredCount++;
      } else {
        await this.eventRepository.updateEventStatus(
          event.id,
          EventStatusEnum.DEAD,
          newRetryAttempt,
          null,
          null,
        );

        deadCount++;
      }
    }

    this.metrics.totalProcessed += staleEvents.length;
    this.metrics.totalRecovered += recoveredCount;
    this.metrics.totalFailed += staleEvents.length;

    this.logger.log(
      `Recovered ${recoveredCount} stale events, moved ${deadCount} to DEAD`,
    );
  }

  private extractFunctionNameFromStack(stack?: string): string {
    if (!stack) return '';

    const lines = stack.split('\n');

    for (let i = 1; i < lines.length; i++) {
      const match = lines[i].match(/^\s*at\s+(?:async\s+)?([^\s]+)\s+\(/);

      if (match && match[1]) {
        return match[1];
      }
    }

    return '';
  }

  private extractMeaningfulStep(
    error: any,
    functionName: string = 'processEvent',
  ): string {
    if (error.isAxiosError || error.constructor?.name === 'AxiosError') {
      const method = error.config?.method?.toUpperCase() || 'REQUEST';

      const status = error.response?.status;

      if (status) {
        return `EXECUTION::${functionName}::HTTP_${method}_${status}`;
      }

      return `EXECUTION::${functionName}::HTTP_${method}_FAILED`;
    }

    if (error.code) {
      const dbErrorMap: Record<string, string> = {
        '23505': 'DB_DUPLICATE_KEY',
        '23503': 'DB_FOREIGN_KEY_VIOLATION',
        '23502': 'DB_NOT_NULL_VIOLATION',
        '42P01': 'DB_TABLE_NOT_FOUND',
        '42703': 'DB_COLUMN_NOT_FOUND',
        '08006': 'DB_CONNECTION_FAILED',
        '57P03': 'DB_CONNECTION_UNAVAILABLE',
      };

      const errorType = dbErrorMap[error.code] || `DB_ERROR_${error.code}`;

      return `EXECUTION::${functionName}::${errorType}`;
    }

    if (error.name) {
      if (error.name.includes('QueryFailedError')) {
        return `EXECUTION::${functionName}::DB_QUERY_FAILED`;
      }

      if (error.name.includes('EntityNotFound')) {
        return `EXECUTION::${functionName}::DB_ENTITY_NOT_FOUND`;
      }

      if (error.name.includes('ConnectionError')) {
        return `EXECUTION::${functionName}::DB_CONNECTION_ERROR`;
      }
    }

    const funcName = this.extractFunctionNameFromStack(error.stack);

    if (
      funcName &&
      !funcName.includes('AxiosError') &&
      !funcName.includes('Function.')
    ) {
      return `EXECUTION::${functionName}::${funcName}`;
    }

    return `EXECUTION::${functionName}::UNKNOWN_ERROR`;
  }

  private async processEvent(event: Event): Promise<{
    success: boolean;
    isDead: boolean;
  }> {
    if (!event.eventType) {
      this.logger.warn(
        `Event ${event.id} has no associated event type, marking as DEAD`,
      );

      await this.eventRepository.updateEventStatus(
        event.id,
        EventStatusEnum.DEAD,
        event.retryAttempt,
        null,
        null,
        undefined,
        {
          isSuccess: false,
          errorMessage: 'No associated event type',
          step: 'VALIDATION::processEvent',
        },
      );

      return {
        success: false,
        isDead: true,
      };
    }

    if (event.eventType.isActive === false) {
      this.logger.warn(
        `Event ${event.id} has inactive event type, marking as DEAD`,
      );

      await this.eventRepository.updateEventStatus(
        event.id,
        EventStatusEnum.DEAD,
        event.retryAttempt,
        null,
        null,
        undefined,
        {
          isSuccess: false,
          errorMessage: 'Event type is inactive',
          step: 'VALIDATION::processEvent',
        },
      );

      return {
        success: false,
        isDead: true,
      };
    }

    let isSuccess = false;

    let executionErrorMessage: string | undefined;

    let executionStep: string | undefined;

    try {
      await this.jobExecutorService.execute(event);

      isSuccess = true;

      executionStep = 'EXECUTION::jobExecutorService.execute';

      this.logger.debug(`Event ${event.id} processed successfully`);
    } catch (error: any) {
      executionErrorMessage = error.message || String(error);

      executionStep = this.extractMeaningfulStep(error, 'processEvent');

      this.logger.error(
        `Job execution failed for ${event.id}: ${error.message}`,
        error.stack,
      );
    }

    const isDead = await this.finalizeEvent(
      event,
      isSuccess,
      executionErrorMessage,
      executionStep,
    );

    return {
      success: isSuccess,
      isDead,
    };
  }

  private async finalizeEvent(
    event: Event,
    isSuccess: boolean,
    errorMessage?: string,
    step?: string,
  ): Promise<boolean> {
    const maxRetry = await this.retryPolicyService.getMaxRetry(event);

    const newRetryAttempt = isSuccess ? 0 : event.retryAttempt + 1;

    if (isSuccess) {
      const isRecurring = event.crons?.length > 0;

      if (isRecurring) {
        const nextScheduledAt = this.eventRepository.getNextCronDate(
          event.crons,
          new Date(),
        );

        if (nextScheduledAt) {
          this.logger.debug(
            `Event ${event.id} rescheduled for UTC ${nextScheduledAt.toISOString()}`,
          );

          await this.eventRepository.updateEventStatus(
            event.id,
            EventStatusEnum.SCHEDULED,
            newRetryAttempt,
            null,
            new Date(),
            nextScheduledAt,
            {
              isSuccess: true,
              step,
            },
          );

          return false;
        }
      }

      await this.eventRepository.updateEventStatus(
        event.id,
        EventStatusEnum.PROCESSED,
        newRetryAttempt,
        null,
        new Date(),
        undefined,
        {
          isSuccess: true,
          step,
        },
      );

      return false;
    } else {
      if (newRetryAttempt <= maxRetry) {
        const nextRetryAt = await this.retryPolicyService.calculateNextRetryAt(
          event,
          newRetryAttempt,
        );

        if (!nextRetryAt || isNaN(nextRetryAt.getTime())) {
          throw new Error(`Invalid retry date generated for event ${event.id}`);
        }

        this.logger.debug(
          `Event ${event.id} scheduled for retry ${newRetryAttempt}/${maxRetry} at ${
            nextRetryAt ? nextRetryAt.toISOString() : 'NULL'
          }`,
        );

        await this.eventRepository.updateEventStatus(
          event.id,
          EventStatusEnum.SCHEDULED,
          newRetryAttempt,
          nextRetryAt,
          null,
          undefined,
          {
            isSuccess: false,
            errorMessage,
            step,
          },
        );

        return false;
      } else {
        this.logger.warn(
          `Event ${event.id} exceeded max retries (${maxRetry}), moving to DEAD`,
        );

        await this.eventRepository.updateEventStatus(
          event.id,
          EventStatusEnum.DEAD,
          newRetryAttempt,
          null,
          null,
          undefined,
          {
            isSuccess: false,
            errorMessage,
            step,
          },
        );

        return true;
      }
    }
  }
}
