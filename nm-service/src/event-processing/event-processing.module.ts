import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { EventModule } from 'src/event/event.module';
import { EmailEventHandler } from './handlers/email.handler';
import { SmsEventHandler } from './handlers/sms.handler';
import {
  EmailProviderDefault,
  EmailProviderSampa,
  EmailProviderDarfa,
} from './providers/email.provider';
import { ProviderResolver } from './providers/provider.resolver';
import { SmsProvider } from './providers/sms.provider';
import { EmailTemplateService } from './services/email-template.service';
import { EventWorkerService } from './services/event-worker.service';
import { JobExecutorService } from './services/job-executor.service';
import { ProviderConfigService } from './services/provider-config.service';
import { RetryPolicyService } from './services/retry-policy.service';
import {
  EVENT_HANDLER,
  NOTIFICATION_PROVIDER,
} from './event-processing.tokens';

@Module({
  imports: [ScheduleModule.forRoot(), EventModule],
  controllers: [],
  providers: [
    EventWorkerService,
    JobExecutorService,
    RetryPolicyService,
    ProviderConfigService,
    EmailTemplateService,
    EmailProviderDefault,
    EmailProviderSampa,
    EmailProviderDarfa,
    SmsProvider,
    ProviderResolver,
    EmailEventHandler,
    SmsEventHandler,
    {
      provide: NOTIFICATION_PROVIDER,
      useFactory: (
        emailDefault: EmailProviderDefault,
        emailA: EmailProviderSampa,
        emailB: EmailProviderDarfa,
        smsA: SmsProvider,
      ) => [emailDefault, emailA, emailB, smsA],
      inject: [
        EmailProviderDefault,
        EmailProviderSampa,
        EmailProviderDarfa,
        SmsProvider,
      ],
    },
    {
      provide: EVENT_HANDLER,
      useFactory: (email: EmailEventHandler, sms: SmsEventHandler) => [
        email,
        sms,
      ],
      inject: [EmailEventHandler, SmsEventHandler],
    },
  ],
  exports: [EventWorkerService],
})
export class EventProcessingModule {}
