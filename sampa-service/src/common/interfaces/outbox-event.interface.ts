import { RabbitEvents } from '../enums';

export interface IOutboxEvent<T> {
  eventId: string;
  eventType: RabbitEvents;
  aggregateId: string;
  version: number;
  payload: T;
}
