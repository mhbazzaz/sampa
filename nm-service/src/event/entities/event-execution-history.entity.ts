import { AbstractEntity } from 'src/database/abstract.entity';
import { Column, Entity, ManyToOne } from 'typeorm';
import { Event } from './event.entity';

@Entity()
export class EventExecutionHistory extends AbstractEntity<EventExecutionHistory> {
  @Column()
  eventId: string;

  @ManyToOne(() => Event, (event: Event) => event.executionHistory)
  event: Event;

  @Column({ type: 'boolean' })
  isSuccess: boolean;

  @Column({ type: 'int' })
  retryAttempt: number;

  @Column({ type: 'timestamptz' })
  executedAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage?: string;

  @Column({ type: 'varchar', nullable: true })
  step?: string;
}
