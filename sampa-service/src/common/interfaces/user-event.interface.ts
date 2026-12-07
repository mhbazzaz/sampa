import { RabbitEvents } from '../enums';
import { IUserEventPayload } from './user-event-payload.interface';

export interface IUserEvent {
  eventId: string;
  eventType: RabbitEvents;
  aggregateId: string;
  version: number;
  payload: IUserEventPayload;
}
