import { MiddlewareConsumer, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoggerMiddleware } from './common/middlewares/logger.middleware';
import { typeOrmConfig } from './config/typeorm-config';
import { EventCategoryModule } from './event-category/event-category.module';
import { EventProcessingModule } from './event-processing/event-processing.module';
import { EventTypeModule } from './event-type/event-type.module';
import { EventModule } from './event/event.module';
import { HealthModule } from './health/health.module';
import { AppI18nModule } from './i18n/i18n.module';
import { LoggerModule } from './logger/logger.module';

@Module({
  imports: [
    TypeOrmModule.forRoot(typeOrmConfig),
    AppI18nModule,
    LoggerModule,
    HealthModule,
    EventCategoryModule,
    EventTypeModule,
    EventModule,
    EventProcessingModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
