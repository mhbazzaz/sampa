import { registerAs } from '@nestjs/config';
import { Dotenv } from './dotenv';

export default registerAs('rabbit', () => ({
  uri: `amqp://${Dotenv.instance.env.RABBITMQ_USERNAME}:${Dotenv.instance.env.RABBITMQ_PASSWORD}@${Dotenv.instance.env.RABBITMQ_HOST}/main`,
  type: 'topic',
  exchange_name: 'idp_exchange',
}));
