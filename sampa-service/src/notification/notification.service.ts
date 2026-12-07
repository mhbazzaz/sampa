import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { AxiosError } from 'axios';
import { EventScopeEnum } from 'src/common/enums/event-scope.enum';
import httpClient from 'src/common/helpers/http-client';
import { Dotenv } from 'src/config/dotenv';
import { Vault } from 'src/vault/vault';
import { FindAccessibleNotificationsQueryDto } from './dto/find-accessible-notifications.dto';
import { GetEventTypeQueryDto } from './dto/get-notifications-query.dto';
import { SendNotificationDto } from './dto/send-notification.dto';

export interface NotificationsResponse<T = unknown> {
  statusCode: number;
  message: string;
  data: {
    data: T[];
    count: number;
  };
}

export interface NotificationEvent {
  id: string;
  code: string;
  name: string;
}

export interface GetEventTypeResponse<T> {
  message: string;
  data: T;
  statusCode: number;
}

interface EmailNotificationDto {
  To?: string[];
  Cc?: string[];
  Bcc?: string[];
  ReplyTo?: string;
  Subject?: string;
  From?: string;
  Priority?: string;
  Template?: string;
}

const NOTIFICATION_TIMEOUT_MS = 15_000;

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  isEnabled(): boolean {
    return Dotenv.instance.env.IS_ACTIVE_NOTIFICATION;
  }

  async sendNotification(notification: SendNotificationDto): Promise<void> {
    const {
      sourceId,
      eventTypeId,
      data,
      identifier,
      scheduledAt,
      maxRetryCount,
    } = notification;

    if (!this.isEnabled()) {
      this.logger.debug(
        `sendNotification skipped (notifications disabled): sourceId=${sourceId}, eventTypeId=${eventTypeId}`,
      );
      return;
    }

    try {
      const isTestNotification = Dotenv.instance.env.IS_TEST_NOTIFICATION;

      const notificationData = {
        ...data,
        Email: data.Email
          ? { ...(data.Email as EmailNotificationDto) }
          : undefined,
      };

      if (isTestNotification) {
        if (!notificationData.Email) {
          throw new BadRequestException(
            'Email configuration was not found in notification data',
          );
        }

        const testTo = this.parseVaultRecipients(
          process.env.TEST_NOTIFICATION_TO,
          'TEST_NOTIFICATION_TO',
        );

        const testCc = this.parseVaultRecipients(
          process.env.TEST_NOTIFICATION_CC,
          'TEST_NOTIFICATION_CC',
          true,
        );

        notificationData.Email.To = testTo;

        if (testCc.length > 0) {
          notificationData.Email.Cc = testCc;
        } else {
          delete notificationData.Email.Cc;
        }
      }

      const event = {
        eventTypeId,
        data: notificationData,
        scope: EventScopeEnum.SAMPA,
        ...(identifier !== undefined && { identifier }),
        ...(scheduledAt !== undefined && { scheduledAt }),
        ...(maxRetryCount !== undefined && { maxRetryCount }),
      };

      const NOTIFICATION_MANAGEMENT_SERVICE_URL = await Vault.instance.get(
        'NOTIFICATION_MANAGEMENT_SERVICE_URL',
      );

      const NOTIFICATION_MANAGEMENT_SERVICE_INTERNAL_TOKEN =
        await Vault.instance.get(
          'NOTIFICATION_MANAGEMENT_SERVICE_INTERNAL_TOKEN',
          'share',
        );

      await httpClient.post(
        `${NOTIFICATION_MANAGEMENT_SERVICE_URL}/notification-management/api/v1/event`,
        {
          sourceId,
          events: [event],
        },
        {
          timeout: NOTIFICATION_TIMEOUT_MS,
          headers: {
            'x-internal-communication-token':
              NOTIFICATION_MANAGEMENT_SERVICE_INTERNAL_TOKEN,
            'Content-Type': 'application/json',
          },
        },
      );
    } catch (error: unknown) {
      this.logger.error(
        `sendNotification failed: sourceId=${sourceId}, eventTypeId=${eventTypeId}: ${errorMessage(error)}`,
      );
    }
  }

  async getEventType<T = unknown>(
    query: GetEventTypeQueryDto,
  ): Promise<GetEventTypeResponse<T>> {
    if (!this.isEnabled()) {
      return {
        message: 'Notifications are disabled',
        data: null as T,
        statusCode: 200,
      };
    }

    try {
      const NOTIFICATION_MANAGEMENT_SERVICE_URL = await Vault.instance.get(
        'NOTIFICATION_MANAGEMENT_SERVICE_URL',
      );

      const NOTIFICATION_MANAGEMENT_SERVICE_INTERNAL_TOKEN =
        await Vault.instance.get(
          'NOTIFICATION_MANAGEMENT_SERVICE_INTERNAL_TOKEN',
          'share',
        );

      const response = await httpClient.get<GetEventTypeResponse<T>>(
        `${NOTIFICATION_MANAGEMENT_SERVICE_URL}/notification-management/api/v1/event-type`,
        {
          params: query,
          timeout: NOTIFICATION_TIMEOUT_MS,
          headers: {
            'x-internal-communication-token':
              NOTIFICATION_MANAGEMENT_SERVICE_INTERNAL_TOKEN,
          },
        },
      );

      return response.data;
    } catch (error: unknown) {
      this.logger.error(`getEventType failed: ${errorMessage(error)}`);

      return {
        message: 'Unable to retrieve notifications',
        data: null as T,
        statusCode: 500,
      };
    }
  }

  async getAccessibleEvents(
    query: FindAccessibleNotificationsQueryDto,
    sourceIds: string[],
  ): Promise<unknown[]> {
    try {
      const NOTIFICATION_MANAGEMENT_SERVICE_URL = await Vault.instance.get(
        'NOTIFICATION_MANAGEMENT_SERVICE_URL',
      );

      const NOTIFICATION_MANAGEMENT_SERVICE_INTERNAL_TOKEN =
        await Vault.instance.get(
          'NOTIFICATION_MANAGEMENT_SERVICE_INTERNAL_TOKEN',
          'share',
        );

      const { data } = await httpClient.get(
        `${NOTIFICATION_MANAGEMENT_SERVICE_URL}/notification-management/api/v1/event/accessible`,
        {
          timeout: NOTIFICATION_TIMEOUT_MS,
          params: {
            ...query,
            scope: EventScopeEnum.SAMPA,
            sourceIds,
          },
          paramsSerializer: serializeParams,
          headers: {
            'Content-Type': 'application/json',
            'x-internal-communication-token':
              NOTIFICATION_MANAGEMENT_SERVICE_INTERNAL_TOKEN,
          },
        },
      );

      return unwrapAccessibleEvents(data);
    } catch (error: unknown) {
      this.logger.error(`getAccessibleEvents failed: ${errorMessage(error)}`);
      throw new BadRequestException('Failed to fetch accessible notifications');
    }
  }

  private parseVaultRecipients(
    value: unknown,
    key: string,
    optional = false,
  ): string[] {
    if (value === undefined || value === null || String(value).trim() === '') {
      if (optional) {
        return [];
      }

      throw new BadRequestException(
        `Vault configuration "${key}" was not found`,
      );
    }

    let recipients: unknown;

    if (Array.isArray(value)) {
      recipients = value;
    } else {
      const rawValue = String(value).trim();

      try {
        recipients = JSON.parse(rawValue);
      } catch {
        recipients = rawValue.split(',');
      }
    }

    if (
      !Array.isArray(recipients) ||
      !recipients.every((recipient) => typeof recipient === 'string')
    ) {
      throw new BadRequestException(
        `Vault configuration "${key}" must contain an array of email addresses`,
      );
    }

    const result = [
      ...new Set(
        recipients.map((recipient: string) => recipient.trim()).filter(Boolean),
      ),
    ];

    if (!optional && result.length === 0) {
      throw new BadRequestException(
        `Vault configuration "${key}" must contain at least one recipient`,
      );
    }

    return result;
  }
}

function serializeParams(params: Record<string, unknown>): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;

    if (Array.isArray(value)) {
      for (const item of value) {
        search.append(key, String(item));
      }
    } else {
      search.append(key, String(value));
    }
  }

  return search.toString();
}

function unwrapAccessibleEvents(body: unknown): unknown[] {
  const typed = body as { data?: { data?: unknown[] } } | undefined;

  return typed?.data?.data ?? [];
}

function errorMessage(error: unknown): string {
  if (error instanceof AxiosError) return error.message;
  if (error instanceof Error) return error.message;

  return String(error);
}
