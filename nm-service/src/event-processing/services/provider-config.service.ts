import { Injectable, Logger } from '@nestjs/common';
import { Dotenv } from 'src/config/dotenv';
import { Vault } from 'src/vault/vault';

const CACHE_TTL_MS = 60_000;

type ProviderConfigKey =
  | 'RESPONSE_TIMEOUT_MS'
  | 'RETRY_MARGIN_MS'
  | 'MAX_RETRY'
  | 'BASE_DELAY_MS';

interface CachedConfigValue {
  expiresAt: number;
  value: number;
}

@Injectable()
export class ProviderConfigService {
  private readonly logger = new Logger(ProviderConfigService.name);
  private readonly cache = new Map<string, CachedConfigValue>();

  async getResponseTimeoutMs(
    categoryName: string,
    providerKey?: string,
  ): Promise<number> {
    return this.getNumericConfig(
      categoryName,
      providerKey,
      'RESPONSE_TIMEOUT_MS',
      30000,
    );
  }

  async getRetryMarginMs(
    categoryName: string,
    providerKey?: string,
  ): Promise<number> {
    return this.getNumericConfig(
      categoryName,
      providerKey,
      'RETRY_MARGIN_MS',
      0,
    );
  }

  async getMaxRetry(
    categoryName: string,
    providerKey?: string,
    fallback?: number,
  ): Promise<number> {
    const defaultVal = fallback ?? Dotenv.instance.env.JOB_MAX_RETRY ?? 3;
    return this.getNumericConfig(
      categoryName,
      providerKey,
      'MAX_RETRY',
      defaultVal,
    );
  }

  async getBaseDelayMs(
    categoryName: string,
    providerKey?: string,
  ): Promise<number> {
    const defaultVal = Dotenv.instance.env.JOB_BASE_DELAY_MS ?? 1000;
    return this.getNumericConfig(
      categoryName,
      providerKey,
      'BASE_DELAY_MS',
      defaultVal,
    );
  }

  private async getNumericConfig(
    categoryName: string,
    providerKey: string | undefined,
    configKey: ProviderConfigKey,
    fallbackValue: number,
  ): Promise<number> {
    const effectiveProviderKey = this.getEffectiveProviderKey(
      categoryName,
      providerKey,
    );
    const cacheKey = `${categoryName}:${effectiveProviderKey ?? 'none'}:${configKey}`;
    const cachedValue = this.cache.get(cacheKey);

    if (cachedValue && cachedValue.expiresAt > Date.now()) {
      return cachedValue.value;
    }

    const vaultKeys = this.getLookupKeys(
      categoryName,
      effectiveProviderKey,
      configKey,
    );

    for (const key of vaultKeys) {
      try {
        const rawValue = await Vault.instance.get(
          key,
          'notification-management',
        );
        const parsedValue = this.parseNumber(rawValue);

        if (parsedValue !== null) {
          this.cache.set(cacheKey, {
            value: parsedValue,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          return parsedValue;
        }
      } catch (error) {
        this.logger.warn(
          `Failed to fetch provider config for key ${key}: ${error.message}`,
        );
      }
    }

    this.cache.set(cacheKey, {
      value: fallbackValue,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    return fallbackValue;
  }

  private getLookupKeys(
    categoryName: string,
    providerKey: string | undefined,
    configKey: ProviderConfigKey,
  ): string[] {
    const normalizedCategory = this.normalizeKey(categoryName);
    const keys = [
      `NOTIFICATION_${normalizedCategory}_${configKey}`,
      `${normalizedCategory}_${configKey}`,
      configKey,
    ];

    if (!providerKey) {
      return keys;
    }

    const normalizedProviderKey = this.normalizeKey(providerKey);

    return [
      `NOTIFICATION_PROVIDER_${normalizedProviderKey}_${configKey}`,
      `PROVIDER_${normalizedProviderKey}_${configKey}`,
      `${normalizedProviderKey}_${configKey}`,
      ...keys,
    ];
  }

  private getEffectiveProviderKey(
    categoryName: string,
    providerKey?: string,
  ): string | undefined {
    if (providerKey) {
      return providerKey;
    }

    const normalizedCategory = categoryName.trim().toLowerCase();

    if (normalizedCategory.includes('email')) {
      return 'default';
    } else if (normalizedCategory.includes('sms')) {
      return 'smsProvider';
    }

    return undefined;
  }

  private normalizeKey(value: string): string {
    return value
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toUpperCase();
  }

  private parseNumber(value: string | undefined): number | null {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    const parsedValue = Number(value);

    if (!Number.isFinite(parsedValue) || parsedValue < 0) {
      this.logger.warn(
        `Ignoring invalid numeric provider config value: ${value}`,
      );
      return null;
    }

    return parsedValue;
  }
}
