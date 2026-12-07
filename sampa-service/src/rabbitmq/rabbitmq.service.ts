import {
  IOutboxEvent,
  IUserEventPayload,
  IRoleAssignmentPayload,
  IRoleRevocationPayload,
  IDeleteAssetEventPayload,
} from 'src/common/interfaces';
import { AssetService } from 'src/asset/services/asset-to-audit.service';
import { MemberService } from 'src/member/services/member.service';
import { RabbitSubscribe } from '@golevelup/nestjs-rabbitmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Channel, connect } from 'amqp-connection-manager';
import { Member } from 'src/member/entities/member.entity';
import { ProcessedEventRepository } from './repositories';
import { Role } from 'src/role/entities/role.entity';
import { RabbitEvents } from 'src/common/enums';
import { RabbitMQ } from 'src/common/constants';
import { ProcessedEvent } from './entities';
import { Dotenv } from 'src/config/dotenv';
import { DataSource, In } from 'typeorm';
import amqplib from 'amqplib';

@Injectable()
export class RabbitMQService {
  private logger = new Logger(RabbitMQService.name);

  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    private processedEventRepo: ProcessedEventRepository,
    private memberService: MemberService,
    private assetService: AssetService,
  ) {
    const connection = connect([
      `amqp://${Dotenv.instance.env.RABBITMQ_USERNAME}:${Dotenv.instance.env.RABBITMQ_PASSWORD}@${Dotenv.instance.env.RABBITMQ_HOST}`,
    ]);
    connection.on('connect', function () {
      console.log('amqp connected!');
    });
    connection.on('disconnect', function (err: any) {
      console.log('amqp disconnected.', err);
    });
    connection.on('connectFailed', function (err: any) {
      console.log('amqp connectFailed.', err);
    });

    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;

    connection.createChannel({
      setup: function (channel: Channel) {
        return Promise.all([
          channel.prefetch(1),

          channel.assertExchange('user_channel_dead', 'topic', {
            durable: true,
          }),
          channel.assertExchange('user_channel', 'topic', { durable: true }),

          channel.assertQueue('dead_letter_user_queue_sampa', {
            durable: true,
          }),
          channel.bindQueue(
            'dead_letter_user_queue_sampa',
            'user_channel_dead',
            'dead_letter',
          ),

          channel.assertQueue('user_queue_sampa', {
            durable: true,
            arguments: {
              'x-dead-letter-exchange': 'user_channel_dead',
              'x-dead-letter-routing-key': 'dead_letter',
            },
          }),
          channel.bindQueue('user_queue_sampa', 'user_channel', 'user_queue'),

          channel.consume('user_queue_sampa', (data) => {
            if (!data) {
              return;
            }
            self.newUser(channel, data);
          }),
        ]);
      },
    });

    connection.createChannel({
      setup: function (channel: Channel) {
        return Promise.all([
          channel.prefetch(1),

          channel.assertExchange('role_channel_dead', 'topic', {
            durable: true,
          }),
          channel.assertExchange('role_channel', 'topic', { durable: true }),

          channel.assertQueue('dead_letter_role_queue_sampa', {
            durable: true,
          }),
          channel.bindQueue(
            'dead_letter_role_queue_sampa',
            'role_channel_dead',
            'dead_letter',
          ),

          channel.assertQueue('role_queue_sampa', {
            durable: true,
            arguments: {
              'x-dead-letter-exchange': 'role_channel_dead',
              'x-dead-letter-routing-key': 'dead_letter',
            },
          }),
          channel.bindQueue('role_queue_sampa', 'role_channel', 'role_queue'),

          channel.consume('role_queue_sampa', (data) => {
            if (!data) {
              return;
            }
            self.changedUserRole(channel, data);
          }),
        ]);
      },
    });
  }

  public newUser = async (channel: Channel, data: amqplib.ConsumeMessage) => {
    try {
      const message = JSON.parse(data.content.toString());
      const user = new Member({
        id: message.id,
        firstName: message.firstName,
        lastName: message.lastName,
      });
      await this.dataSource.getRepository(Member).save(user);
      channel.ack(data);
    } catch (error) {
      console.log(error);
      channel.nack(data, false, false);
    }
  };

  public changedUserRole = async (
    channel: Channel,
    data: amqplib.ConsumeMessage,
  ) => {
    try {
      const message: Member = JSON.parse(data.content.toString());

      if (!message.roles || message.roles.length === 0) {
        await this.dataSource.getRepository(Member).save(message);
        channel.ack(data);
        return;
      }
      const roles = message.roles.map((role) => role.id);
      const fetchedRoles = await this.dataSource
        .getRepository(Role)
        .find({ where: { id: In(roles) } });
      message.roles = message.roles.filter((role) => {
        const found = fetchedRoles.findIndex((fr) => fr.id === role.id);
        return found > -1;
      });
      await this.dataSource.getRepository(Member).save(message);
      channel.ack(data);
    } catch (error) {
      console.log(error);
      channel.nack(data, false, false);
    }
  };

  @RabbitSubscribe({
    routingKey: 'user.user.*',
    queue: RabbitMQ.queue.USER_EVENTS,
    exchange: RabbitMQ.exchanges.IDP,
  })
  async handleUserOutboxEvents(event: IOutboxEvent<IUserEventPayload>) {
    const { eventType, aggregateId, eventId, version } = event;
    const { roleIds, ...payload } = event.payload;

    this.logger.verbose(`Received outbox event, type ${eventType}`);

    try {
      switch (eventType) {
        case RabbitEvents.USER_CREATED:
        case RabbitEvents.USER_UPDATED:
          const processedEvent = await this.processedEventRepo.findOne({
            where: { eventId },
          });
          if (processedEvent) return;

          await this.dataSource.transaction(async (manager) => {
            let user = await this.dataSource
              .getRepository(Member)
              .findOneBy({ id: aggregateId });

            if (user) {
              if (user._v >= version) return;

              Object.assign(user, payload);
              await manager.save(Member, user);
            } else {
              user = manager
                .getRepository(Member)
                .create({ id: aggregateId, ...payload });

              await manager.save(Member, user);
            }

            if (roleIds?.length) {
              const roles = await manager.findBy(Role, { id: In(roleIds) });
              user.roles = roles;

              await manager.save<Member>(user);
            }

            await manager.save(ProcessedEvent, { eventId, eventType });
          });

          break;
      }
    } catch (error) {
      this.logger.error('Error inside handleUserOutboxEvent', error);
      throw error;
    }
  }

  @RabbitSubscribe({
    routingKey: RabbitEvents.ROLES_ASSIGNED,
    queue: RabbitMQ.queue.ROLE_ASSIGN,
    exchange: RabbitMQ.exchanges.IDP,
  })
  async handleRolesOutboxEvents(event: IOutboxEvent<IRoleAssignmentPayload>) {
    const { eventType, aggregateId, eventId } = event;
    const { roleIds } = event.payload;

    this.logger.verbose(`Received outbox event, type ${eventType}`);

    const processedEvent = await this.processedEventRepo.findOneBy({ eventId });
    if (processedEvent) return;

    await this.dataSource.transaction(async (manager) => {
      let user = await this.dataSource
        .getRepository(Member)
        .findOneBy({ id: aggregateId });

      if (!user) return;

      const roles = await manager.findBy(Role, { id: In(roleIds) });

      if (roles.length) {
        user.roles = roles;
        await manager.save<Member>(user);
      }

      await manager.save(ProcessedEvent, { eventId, eventType });
    });
  }

  @RabbitSubscribe({
    routingKey: RabbitEvents.USER_ROLES_REVOKED,
    queue: RabbitMQ.queue.ROLE_REVOKE,
    exchange: RabbitMQ.exchanges.IDP,
  })
  async handleRoleRevocation(event: IOutboxEvent<IRoleRevocationPayload>) {
    const { eventType, aggregateId, eventId } = event;
    const { roleIds } = event.payload;

    this.logger.verbose(`Received outbox event, type ${eventType}`);

    const processedEvent = await this.processedEventRepo.findOneBy({ eventId });
    if (processedEvent) return;

    await this.dataSource.transaction(async (manager) => {
      let user = await this.dataSource
        .getRepository(Member)
        .findOneBy({ id: aggregateId });

      if (!user) return;

      await this.memberService.revokeRoles(aggregateId, roleIds, manager);

      await manager.save(ProcessedEvent, { eventId, eventType });
    });
  }

  @RabbitSubscribe({
    routingKey: RabbitEvents.ASSET_DELETED,
    queue: RabbitMQ.queue.ASSET_DELETE,
    exchange: RabbitMQ.exchanges.IDP,
  })
  async handleAssetDeletion(event: IOutboxEvent<IDeleteAssetEventPayload>) {
    const { eventType, aggregateId, eventId, payload } = event;

    this.logger.verbose(
      `Received event: ${eventType}, eventId: ${eventId}, aggregateId: ${aggregateId}`,
    );

    await this.dataSource.transaction(async (manager) => {
      const processedEventRepo = manager.getRepository(ProcessedEvent);

      const processedEvent = await processedEventRepo.findOneBy({ eventId });

      if (processedEvent) {
        this.logger.verbose(`Event ${eventId} already processed.`);
        return;
      }

      await this.assetService.archiveDeletedAssetGroups(payload, manager);

      await processedEventRepo.insert({ eventId, eventType });
    });
  }
}
