import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Event } from '../../event/entities/event.entity';
import { IEventHandler } from '../interfaces/event-handler.interface';
import { EmailPayload } from '../providers/base-email.provider';
import { ProviderResolver } from '../providers/provider.resolver';
import { EmailTemplateService } from '../services/email-template.service';

type EmailPriority = 'low' | 'normal' | 'high';

interface EmailSchemaDefaults {
  subject?: string;
  priority?: EmailPriority;
  from?: string;
}

@Injectable()
export class EmailEventHandler implements IEventHandler {
  private readonly logger = new Logger(EmailEventHandler.name);

  constructor(
    private readonly providerResolver: ProviderResolver,
    private readonly emailTemplateService: EmailTemplateService,
  ) {}

  //------------------------------
  supports(categoryName: string): boolean {
    return categoryName?.toLowerCase().includes('email');
  }

  //------------------------------
  private getSchemaEmailDefaults(dataSchema: string): EmailSchemaDefaults {
    try {
      if (!dataSchema || typeof dataSchema !== 'string') {
        return {};
      }

      const schema = JSON.parse(dataSchema);

      return {
        subject: schema?.properties?.Email?.properties?.Subject?.default,
        priority: schema?.properties?.Email?.properties?.Priority?.default,
        from: schema?.properties?.Email?.properties?.From?.default,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.warn(
        `Failed to extract email defaults from schema: ${message}`,
      );

      return {};
    }
  }

  //------------------------------
  async handle(event: Event, data: Record<string, any>): Promise<void> {
    const eventCode = event.eventType.code;

    this.logger.log(
      `Processing Email event ${event.id} with code ${eventCode}`,
    );

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new BadRequestException(
        `Invalid email event data for event ${event.id}`,
      );
    }

    const email = data.Email ?? data;
    const templateData = data.Template_Data ?? data;

    if (!email || typeof email !== 'object' || Array.isArray(email)) {
      throw new BadRequestException(
        `Invalid email configuration for event ${event.id}`,
      );
    }

    const recipients = email.To ?? email.to;

    if (
      !recipients ||
      (Array.isArray(recipients) && recipients.length === 0) ||
      (typeof recipients !== 'string' && !Array.isArray(recipients)) ||
      (Array.isArray(recipients) &&
        !recipients.every(
          (recipient) =>
            typeof recipient === 'string' && recipient.trim().length > 0,
        ))
    ) {
      throw new BadRequestException(
        `No valid email recipients defined for event ${event.id}`,
      );
    }

    const schemaDefaults = this.getSchemaEmailDefaults(
      event.eventType.dataSchema,
    );

    const subject = email.Subject ?? email.subject ?? schemaDefaults.subject;

    if (typeof subject !== 'string' || !subject.trim()) {
      throw new BadRequestException(
        `Email subject not defined for event ${event.id}`,
      );
    }

    const priority =
      email.Priority ?? email.priority ?? schemaDefaults.priority ?? 'normal';

    if (!['low', 'normal', 'high'].includes(priority)) {
      throw new BadRequestException(
        `Invalid email priority "${priority}" for event ${event.id}`,
      );
    }

    if (
      !templateData ||
      typeof templateData !== 'object' ||
      Array.isArray(templateData)
    ) {
      throw new BadRequestException(
        `Email template data not defined for event ${event.id}`,
      );
    }

    const templateFromEvent = email.Template ?? email.template;

    const template =
      templateFromEvent ??
      this.emailTemplateService.extractTemplateFromSchema(
        event.eventType.dataSchema,
      );

    if (typeof template !== 'string' || !template.trim()) {
      this.logger.error(
        `Email template is missing or invalid. EventId=${event.id}, EventCode=${eventCode}, TemplateType=${typeof template}`,
      );

      throw new BadRequestException(
        `Email template not found or invalid for event type ${eventCode}`,
      );
    }

    this.logger.debug(
      `Email template resolved. EventId=${event.id}, EventCode=${eventCode}, TemplateLength=${template.length}, TemplateDataKeys=${Object.keys(templateData).join(', ')}`,
    );

    const renderedHtml = this.emailTemplateService.render(
      template,
      templateData,
    );

    const from = email.From ?? email.from ?? schemaDefaults.from;

    const payload: EmailPayload = {
      to: recipients,
      subject,
      body: email.Body ?? email.body,
      html: renderedHtml,
      from,
      cc: email.Cc ?? email.cc,
      bcc: email.Bcc ?? email.bcc,
      replyTo: email.ReplyTo ?? email.replyTo,
      priority,
      attachments: email.Attachments ?? email.attachments ?? [],
      meta: {
        eventId: event.id,
        eventCode,
        sourceId: event.sourceId,
      },
    };

    this.logger.debug(
      `Resolved email payload for event ${event.id}: from=${payload.from ?? '(SMTP default)'}, to=${Array.isArray(payload.to) ? payload.to.join(',') : payload.to}`,
    );

    const provider = this.providerResolver.resolve(
      event.eventType.eventCategory.name,
      event.eventType.providerKey ?? undefined,
    );

    await provider.send(payload);

    this.logger.log(
      `Email sent successfully for event ${event.id} (${eventCode})`,
    );
  }
}
