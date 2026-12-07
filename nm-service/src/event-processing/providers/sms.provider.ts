import { Injectable } from '@nestjs/common';
import axios from 'axios';
import https from 'https';
import { ProviderTypeEnum } from 'src/common/enums/provider-type.enum';
import { Vault } from 'src/vault/vault';
import { INotificationProvider } from '../interfaces/notification-provider.interface';
import { ProviderConfigService } from '../services/provider-config.service';

@Injectable()
export class SmsProvider implements INotificationProvider {
  private cachedCredentials: {
    expiresAt: number;
    url?: string;
    username?: string;
    password?: string;
  } | null = null;
  private readonly CACHE_TTL_MS = 60_000;

  constructor(private readonly providerConfigService: ProviderConfigService) {}

  supports(categoryName: string): boolean {
    return categoryName?.toLowerCase().includes('sms');
  }

  getKey(): string {
    return ProviderTypeEnum.SMSProvider;
  }

  private async getCredentials() {
    if (
      this.cachedCredentials &&
      this.cachedCredentials.expiresAt > Date.now()
    ) {
      return this.cachedCredentials;
    }

    const url = await Vault.instance.get(
      'SMS_API_URL',
      'notification-management',
    );
    const username = await Vault.instance.get(
      'SMS_API_USERNAME',
      'notification-management',
    );
    const password = await Vault.instance.get(
      'SMS_API_PASSWORD',
      'notification-management',
    );

    this.cachedCredentials = {
      expiresAt: Date.now() + this.CACHE_TTL_MS,
      url,
      username,
      password,
    };

    return this.cachedCredentials;
  }

  async send(payload: {
    username: string;
    personnelCode: string;
    to: string;
    message: string;
  }) {
    try {
      const timeoutMs = await this.providerConfigService.getResponseTimeoutMs(
        'sms',
        this.getKey(),
      );
      const credentials = await this.getCredentials();

      const httpsAgent = new https.Agent({
        rejectUnauthorized: false,
      });

      const result = await axios.post(
        credentials.url!,
        {
          UserName: payload.username,
          PersonnelCode: payload.personnelCode,
          Mobile: payload.to,
          Message: payload.message,
          SMSApiUsername: credentials.username,
          SMSApiPassword: credentials.password,
        },
        {
          httpsAgent,
          timeout: timeoutMs,
          headers: {
            Accept: 'text/plain',
            'Content-Type': 'application/json-patch+json',
          },
        },
      );

      return result.data;
    } catch (err: any) {
      console.error(
        `Failed to send SMS to ${payload.to}: ${err.response?.data || err.message}`,
        err.stack,
      );
      throw err;
    }
  }
}
