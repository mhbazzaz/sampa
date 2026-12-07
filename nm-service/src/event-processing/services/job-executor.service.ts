import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { IEventHandler } from 'src/event-processing/interfaces/event-handler.interface';
import { Event } from '../../event/entities/event.entity';
import { EVENT_HANDLER } from '../event-processing.tokens';

@Injectable()
export class JobExecutorService {
  constructor(
    @Inject(EVENT_HANDLER)
    private readonly handlers: IEventHandler[],
    private readonly i18nService: I18nService,
  ) {}

  async execute(event: Event): Promise<void> {
    const eventTypeCode = event.eventType?.code;
    const categoryName = event.eventType?.eventCategory?.name;

    if (!eventTypeCode) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_EVENT_TYPE_CODE_MISSING', {
          args: { eventId: event.id },
        }),
      );
    }

    if (!categoryName) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_EVENT_CATEGORY_MISSING', {
          args: { eventId: event.id },
        }),
      );
    }

    const handler = this.handlers.find((h) => h.supports(categoryName));

    if (!handler) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_HANDLER_NOT_FOUND', {
          args: { category: categoryName },
        }),
      );
    }

    const data = JSON.parse(event.data);
    await handler.handle(event, data);
  }
}
