import { Injectable, Logger } from '@nestjs/common';
import { Event } from '../../event/entities/event.entity';
import { IEventHandler } from '../interfaces/event-handler.interface';
import { ProviderResolver } from '../providers/provider.resolver';

@Injectable()
export class SmsEventHandler implements IEventHandler {
  private readonly logger = new Logger(SmsEventHandler.name);

  constructor(private readonly providerResolver: ProviderResolver) {}

  supports(categoryName: string): boolean {
    return categoryName?.toLowerCase().includes('sms');
  }

  async handle(event: Event, data: Record<string, any>): Promise<void> {
    this.logger.log(
      `Processing SMS event ${event.id} with code ${event.eventType.code}`,
    );

    let schema: object;
    try {
      schema = JSON.parse(event.eventType.dataSchema);
    } catch {
      throw new Error('Invalid JSON schema in eventType.dataSchema');
    }

    const { username, personnelCode, to, message } = data;

    const payload = {
      username,
      personnelCode,
      to,
      message,
      meta: {
        eventId: event.id,
        eventCode: event.eventType.code,
        sourceId: event.sourceId,
      },
    };

    const provider = this.providerResolver.resolve(
      event.eventType.eventCategory.name,
      event.eventType.providerKey ?? undefined,
    );

    await provider.send(payload);

    this.logger.log(`SMS sent successfully for event ${event.id}`);
  }
}
