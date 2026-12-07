import { ConfigModule, ConfigService } from '@nestjs/config';
import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { RabbitMQService } from './rabbitmq.service';
import { Global, Module } from '@nestjs/common';
import { RabbitMQ } from 'src/common/constants';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProcessedEvent } from './entities';
import { ProcessedEventRepository } from './repositories';
import { MemberModule } from 'src/member/member.module';
import { AssetModule } from 'src/asset/asset.module';

@Global()
@Module({
  imports: [
    MemberModule,
    AssetModule,
    TypeOrmModule.forFeature([ProcessedEvent]),
    RabbitMQModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        return {
          exchanges: [
            {
              name: RabbitMQ.exchanges.IDP,
              type: 'topic',
              options: { durable: true },
              createExchangeIfNotExists: true,
            },
          ],
          uri: configService.get<string>('rabbit.uri')!,
          connectionInitOptions: { wait: false },
          prefetchCount: 1,
          channels: {
            events: {
              default: true,
            },
          },
        };
      },
      inject: [ConfigService],
    }),
  ],
  providers: [RabbitMQService, ProcessedEventRepository],
  exports: [RabbitMQService, ProcessedEventRepository],
})
export class RabbitModule {}
