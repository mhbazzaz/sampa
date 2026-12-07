import { AbstractEntity } from 'src/database/abstract.entity';
import { Column, Entity, Index, OneToMany } from 'typeorm';
import { EventType } from '../../event-type/entities/event-type.entity';

@Entity()
@Index('event_category_name', ['name'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
@Index('event_category_nameFa', ['nameFa'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
export class EventCategory extends AbstractEntity<EventCategory> {
  @Column({ nullable: false, type: String })
  name: string;

  @Column({ nullable: false, type: String })
  nameFa: string;

  @Column({ nullable: true, type: String })
  description: string | null;

  @OneToMany(() => EventType, (eventType) => eventType.eventCategory)
  eventTypes?: EventType[];
}
