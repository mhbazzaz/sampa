import { AbstractEntity } from 'src/database/abstract.entity';
import { Column, Entity, PrimaryColumn } from 'typeorm';
import { RabbitEvents } from 'src/common/enums';

@Entity()
export class ProcessedEvent extends AbstractEntity<ProcessedEvent> {
  @PrimaryColumn('uuid')
  eventId: string;

  @Column('varchar')
  eventType: RabbitEvents;
}
