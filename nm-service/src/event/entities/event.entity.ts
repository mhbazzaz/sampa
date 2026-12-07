import { EventScopeEnum } from 'src/common/enums/event-scope.enum';
import { EventStatusEnum } from 'src/common/enums/event-status.enum';
import { AbstractEntity } from 'src/database/abstract.entity';
import { Column, Entity, Index, ManyToOne, OneToMany } from 'typeorm';
import { EventType } from '../../event-type/entities/event-type.entity';
import { EventExecutionHistory } from './event-execution-history.entity';

@Entity()
@Index(
  'event_status_scheduled_retry',
  ['status', 'scheduledAt', 'nextRetryAt'],
  {
    where: '"deletedAt" IS NULL',
  },
)
@Index('event_status_updated', ['status', 'updatedAt'], {
  where: '"deletedAt" IS NULL',
})
export class Event extends AbstractEntity<Event> {
  @Column({ nullable: false, type: String })
  data: string;

  @Column({
    type: 'jsonb',
    default: () => "'[]'::jsonb",
    transformer: {
      to: (value: string[]) => value || [],
      from: (value: string[]) => value || [],
    },
  })
  crons: string[] = [];

  @Column({
    type: 'enum',
    enum: EventStatusEnum,
    default: EventStatusEnum.SCHEDULED,
  })
  status: EventStatusEnum;

  @Column({
    type: 'enum',
    enum: EventScopeEnum,
  })
  scope: EventScopeEnum;

  @Column()
  sourceId: string;

  @Column({ type: String, nullable: true })
  identifier?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  scheduledAt?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  processedAt?: Date | null;

  @Column({ default: 3 })
  maxRetryCount: number;

  @Column({ default: 0 })
  retryAttempt: number;

  @Column({ type: 'timestamptz', nullable: true })
  nextRetryAt?: Date | null;

  @Column()
  eventTypeId: string;

  @ManyToOne(() => EventType)
  eventType: EventType;

  @OneToMany(
    () => EventExecutionHistory,
    (history: EventExecutionHistory) => history.event,
  )
  executionHistory: EventExecutionHistory[];
}
