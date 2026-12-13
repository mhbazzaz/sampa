import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { I18nService } from 'nestjs-i18n';
import { AbstractRepository } from 'src/database/abstract.repository';
import { Repository } from 'typeorm';
import { File } from '../entities/file.entity';

@Injectable()
export class FileRepository extends AbstractRepository<File> {
  constructor(
    @InjectRepository(File)
    private fileRepository: Repository<File>,
    private i18nService: I18nService,
  ) {
    super(fileRepository, i18nService);
  }

  async registerAttachment(
    file: Pick<File, 'name' | 'path' | 'storagePath'>,
    storeContent: () => Promise<void>,
  ) {
    return this.fileRepository.manager.transaction(async (manager) => {
      // Serialize uploads of the same bytes across all application instances.
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [file.storagePath],
      );
      const files = manager.getRepository(File);
      const existing = await files.findOneBy({ path: file.path });
      const record = existing ?? (await files.save(file));
      await storeContent();
      return record;
    });
  }
}
