import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { NOTIFICATION_PROVIDER } from '../event-processing.tokens';
import { INotificationProvider } from '../interfaces/notification-provider.interface';

@Injectable()
export class ProviderResolver {
  constructor(
    @Inject(NOTIFICATION_PROVIDER)
    private readonly providers: INotificationProvider[],
    private readonly i18nService: I18nService,
  ) {}

  resolve(categoryName: string, providerKey?: string): INotificationProvider {
    const normalizedCategory = categoryName.toUpperCase();
    const normalizedKey = providerKey?.toLowerCase();

    const candidates = this.providers.filter((p) =>
      p.supports(normalizedCategory),
    );

    const provider = normalizedKey
      ? candidates.find((p) => p.getKey().toLowerCase() === normalizedKey)
      : candidates[0];

    if (!provider) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_INVALID_PROVIDER_KEY', {
          args: {
            category: categoryName,
            providerKey: providerKey ?? 'default',
          },
        }),
      );
    }

    return provider;
  }
}
