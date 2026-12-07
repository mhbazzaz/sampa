import { Event } from '../../event/entities/event.entity';

export interface IEventHandler {
  supports(categoryName: string): boolean;
  handle(event: Event, data: any): Promise<void>;
}
