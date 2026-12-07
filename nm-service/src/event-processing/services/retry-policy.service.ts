import { Injectable } from '@nestjs/common';
import { Dotenv } from 'src/config/dotenv';
import { Event } from 'src/event/entities/event.entity';
import { ProviderConfigService } from './provider-config.service';

@Injectable()
export class RetryPolicyService {
  constructor(private readonly providerConfigService: ProviderConfigService) {}

  async getMaxRetry(event: Event): Promise<number> {
    return this.providerConfigService.getMaxRetry(
      event.eventType?.eventCategory?.name ?? '',
      event.eventType?.providerKey ?? undefined,
      event.maxRetryCount,
    );
  }

  async calculateNextRetryAt(event: Event, retryCount: number): Promise<Date> {
    const categoryName = event.eventType?.eventCategory?.name ?? '';
    const providerKey = event.eventType?.providerKey ?? undefined;

    const baseDelayMs = await this.providerConfigService.getBaseDelayMs(
      categoryName,
      providerKey,
    );
    const retryMarginMs = await this.providerConfigService.getRetryMarginMs(
      categoryName,
      providerKey,
    );

    const delay = baseDelayMs * Math.pow(2, retryCount) + retryMarginMs;
    return new Date(Date.now() + delay);
  }
}
