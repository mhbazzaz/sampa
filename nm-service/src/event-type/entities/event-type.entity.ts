import { ProviderTypeEnum } from 'src/common/enums/provider-type.enum';
import { ScheduleCronType } from 'src/common/enums/schedule-cron-type.enum';
import { AbstractEntity } from 'src/database/abstract.entity';
import { Column, Entity, Index, ManyToOne, OneToMany } from 'typeorm';
import { EventCategory } from '../../event-category/entities/event-category.entity';
import { Event } from '../../event/entities/event.entity';

@Entity()
@Index('event_type_code', ['code'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
export class EventType extends AbstractEntity<EventType> {
  @Column({ nullable: false, type: String })
  code: string;

  @Column({ nullable: false, type: String })
  name: string;

  @Column({ nullable: false, type: String })
  nameFa: string;

  @Column({ nullable: true, type: String })
  description: string | null;

  @Column()
  dataSchema: string;

  @Column({
    type: 'enum',
    enum: ScheduleCronType,
  })
  defaultScheduleCronType: ScheduleCronType;

  @Column()
  isMultiValue: boolean;

  @Column()
  isActive: boolean;

  @Column()
  isFinite: boolean;

  @Column()
  defaultDelaySeconds: number;

  @Column({
    type: 'enum',
    enum: ProviderTypeEnum,
  })
  providerKey: ProviderTypeEnum;

  @Column()
  eventCategoryId: string;

  @ManyToOne(() => EventCategory)
  eventCategory: EventCategory;

  @OneToMany(() => Event, (event) => event.eventType)
  events?: Event[];
}
