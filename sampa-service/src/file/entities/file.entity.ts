import { AbstractEntity } from 'src/database/abstract.entity';
import { Column, Entity, Index } from 'typeorm';

@Entity()
@Index('file_active_path', ['path'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
export class File extends AbstractEntity<File> {
  @Column()
  name: string;

  @Column()
  path: string;

  // Older attachments can point to shared content outside their display path.
  @Column({ type: 'varchar', nullable: true })
  storagePath: string | null;
}
