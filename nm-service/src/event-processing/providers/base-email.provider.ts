import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import * as SMTPTransport from 'nodemailer/lib/smtp-transport';
import { Vault } from 'src/vault/vault';
import { INotificationProvider } from '../interfaces/notification-provider.interface';
import { ProviderConfigService } from '../services/provider-config.service';

export type EmailPriority = 'low' | 'normal' | 'high';

export interface EmailPayload {
  to: string | string[];
  subject: string;
  body?: string;
  html?: string;
  attachments?: any[];
  from?: string;
  cc?: string | string[];
  bcc?: string | string[];
  replyTo?: string | string[];
  priority?: EmailPriority;
  meta?: Record<string, any>;
}

export class BaseEmailProvider implements INotificationProvider {
  private readonly logger = new Logger(this.constructor.name);

  private transporter: Transporter | null = null;
  private transporterTimeoutMs: number | null = null;

  private defaultFrom: string | null = null;

  constructor(
    private readonly providerConfigService: ProviderConfigService,
    private readonly providerKey: string,
    private readonly vaultKeys: {
      host: string;
      port: string;
      user: string;
      password: string;
      from: string;
    },
  ) {}

  getKey(): string {
    return this.providerKey;
  }

  supports(categoryName: string): boolean {
    return categoryName?.toLowerCase().includes('email');
  }

  private normalizeAddresses(
    addresses?: string | string[],
  ): string | undefined {
    if (!addresses) {
      return undefined;
    }
    return Array.isArray(addresses) ? addresses.join(', ') : addresses;
  }

  private async getTransporter(timeoutMs: number): Promise<Transporter> {
    if (this.transporter && this.transporterTimeoutMs === timeoutMs) {
      return this.transporter;
    }

    try {
      const [smtpHost, smtpPort, smtpUser, smtpPassword, smtpFrom] =
        await Promise.all([
          Vault.instance.get(this.vaultKeys.host, 'notification-management'),
          Vault.instance.get(this.vaultKeys.port, 'notification-management'),
          Vault.instance.get(this.vaultKeys.user, 'notification-management'),
          Vault.instance.get(
            this.vaultKeys.password,
            'notification-management',
          ),
          Vault.instance.get(this.vaultKeys.from, 'notification-management'),
        ]);

      if (!smtpHost || !smtpPort || !smtpFrom) {
        throw new Error(
          `Incomplete SMTP configuration for provider ${this.providerKey}`,
        );
      }

      const smtpConfig: SMTPTransport.Options = {
        host: smtpHost,
        port: Number(smtpPort),
        secure: false,
        connectionTimeout: timeoutMs,
        greetingTimeout: timeoutMs,
        socketTimeout: timeoutMs,
        auth: {
          user: smtpUser,
          pass: smtpPassword,
        },
        tls: {
          rejectUnauthorized: false,
        },
      };

      this.logger.debug(
        `SMTP config for ${this.constructor.name}: host=${smtpHost}, port=${smtpPort}, user=${smtpUser}, from=${smtpFrom}`,
      );

      const transporter = nodemailer.createTransport(smtpConfig);
      await transporter.verify();

      this.transporter = transporter;
      this.transporterTimeoutMs = timeoutMs;

      this.defaultFrom = smtpFrom;

      this.logger.log(`${this.constructor.name} SMTP connection verified`);

      return transporter;
    } catch (error: any) {
      this.logger.error(
        `Failed to initialize ${this.constructor.name}: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  async send(payload: EmailPayload): Promise<void> {
    try {
      if (
        !payload.to ||
        (Array.isArray(payload.to) && payload.to.length === 0)
      ) {
        throw new Error('Email recipients are required');
      }

      const timeoutMs = await this.providerConfigService.getResponseTimeoutMs(
        'email',
        this.getKey(),
      );

      const transporter = await this.getTransporter(timeoutMs);
      const resolvedFrom = payload.from ?? this.defaultFrom ?? undefined;

      const mailOptions = {
        from: resolvedFrom,
        to: this.normalizeAddresses(payload.to),
        cc: this.normalizeAddresses(payload.cc),
        bcc: this.normalizeAddresses(payload.bcc),
        replyTo: this.normalizeAddresses(payload.replyTo),
        subject: payload.subject,
        text: payload.body,
        html: payload.html ?? payload.body,
        priority: payload.priority ?? 'normal',
        attachments: payload.attachments ?? [],
      };

      this.logger.debug(
        `Sending email via ${this.constructor.name}: from=${resolvedFrom}, to=${mailOptions.to}, subject=${mailOptions.subject}, priority=${mailOptions.priority}`,
      );

      const info = await transporter.sendMail(mailOptions);

      this.logger.log(
        `Email sent via ${this.constructor.name} - MessageId: ${info.messageId}, To: ${this.normalizeAddresses(payload.to)}`,
      );
    } catch (error: any) {
      this.logger.error(
        `Failed to send email via ${this.constructor.name}: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
