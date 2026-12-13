import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { join } from 'path';
import { I18nService } from 'nestjs-i18n';
import { AbstractRepository } from 'src/database/abstract.repository';
import { Repository } from 'typeorm';
import { File } from '../entities/file.entity';

interface AttachmentInput {
  uploadPath: string;
  name: string;
  storagePath: string;
}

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
    { uploadPath, name, storagePath }: AttachmentInput,
    storeContent: (attachmentPath: string) => Promise<void>,
  ) {
    return this.fileRepository.manager.transaction(async (manager) => {
      // Serialize uploads of the same bytes across all application instances.
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [storagePath],
      );
      const files = manager.getRepository(File);
      const matches = await files.findBy({ name, storagePath });
      let record = matches.find(
        (file) => file.path === join(uploadPath, file.id, name),
      );
      if (!record) {
        const id = randomUUID();
        record = await files.save({
          id,
          name,
          path: join(uploadPath, id, name),
          storagePath,
        });
      }
      await storeContent(record.path);
      return record;
    });
  }
}
