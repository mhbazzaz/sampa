import { Injectable } from '@nestjs/common';
import { ProviderTypeEnum } from 'src/common/enums/provider-type.enum';
import { ProviderConfigService } from '../services/provider-config.service';
import { BaseEmailProvider } from './base-email.provider';

@Injectable()
export class EmailProviderDefault extends BaseEmailProvider {
  constructor(providerConfigService: ProviderConfigService) {
    super(providerConfigService, 'default', {
      host: 'SMTP_HOST',
      port: 'SMTP_PORT',
      user: 'SMTP_USER',
      password: 'SMTP_PASSWORD',
      from: 'SMTP_FROM',
    });
  }
}

@Injectable()
export class EmailProviderSampa extends BaseEmailProvider {
  constructor(providerConfigService: ProviderConfigService) {
    super(providerConfigService, ProviderTypeEnum.SampaEmailProvider, {
      host: 'SMTP_HOST',
      port: 'SMTP_PORT',
      user: 'SMTP_USER_SAMPA',
      password: 'SMTP_PASSWORD_SAMPA',
      from: 'SMTP_FROM_SAMPA',
    });
  }
}

@Injectable()
export class EmailProviderDarfa extends BaseEmailProvider {
  constructor(providerConfigService: ProviderConfigService) {
    super(providerConfigService, ProviderTypeEnum.DarfaEmailProvider, {
      host: 'SMTP_HOST',
      port: 'SMTP_PORT',
      user: 'SMTP_USER_DARFA',
      password: 'SMTP_PASSWORD_DARFA',
      from: 'SMTP_FROM_DARFA',
    });
  }
}

