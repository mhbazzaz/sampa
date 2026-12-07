import { AbstractEntity } from 'src/database/abstract.entity';
import { Column, Entity, Index } from 'typeorm';

@Entity()
@Index('file_name_deletedAt', ['name'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
export class File extends AbstractEntity<File> {
  @Column()
  name: string;

  @Column()
  path: string;
}
