import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import { randomUUID } from 'crypto';
import { isUUID } from 'class-validator';
import fromBuffer from 'magic-bytes.js';
import { I18nService } from 'nestjs-i18n';
import * as path from 'path';
import { join } from 'path';
import { FILE_TYPE_PATHS } from 'src/common/config';
import { FileTypes } from 'src/common/enums';
import { allowedMimeTypes } from 'src/common/multer-config/allowed-type';
import { CreateFileDto } from '../dto/input/create-file.dto';
import { FileRepository } from '../repositories/file.repository';

@Injectable()
export class FileService {
  constructor(
    private readonly fileRepository: FileRepository,
    private i18nService: I18nService,
  ) {}

  //------------------------------
  async upload(data: CreateFileDto, file: Express.Multer.File) {
    const { type } = data;

    if (!file || !file.buffer) {
      throw new BadRequestException(
        this.i18nService.t('validation.IsNotEmpty', {
          args: { property: 'file' },
        }),
      );
    }

    // Multer reads ordinary multipart filename bytes as Latin-1.
    let name = file.originalname;
    if (/^[\x00-\xff]+$/.test(name)) {
      const decoded = Buffer.from(name, 'latin1').toString('utf8');
      if (!decoded.includes('\uFFFD')) name = decoded;
    }

    const fileExtension = path.extname(name).toLowerCase();
    if (
      !allowedMimeTypes[fileExtension] ||
      /[\\/\x00-\x1f\x7f]/.test(name) ||
      Buffer.byteLength(name) > 255
    ) {
      throw new BadRequestException(
        this.i18nService.t('validation.ERROR_UNSUPPORTED_FILE_EXTENSION'),
      );
    }

    const expectedMimeType = allowedMimeTypes[fileExtension];

    const detectedType = fromBuffer(file.buffer)[0]?.mime;
    // Check XLSX markers directly in the original bytes without opening the file.
    const validType =
      fileExtension === '.xlsx'
        ? (detectedType === 'application/zip' ||
            detectedType === expectedMimeType) &&
          file.buffer.includes('[Content_Types].xml') &&
          file.buffer.includes('xl/workbook.xml') &&
          !file.buffer.includes('xl/vbaProject.bin')
        : detectedType === expectedMimeType;
    if (!validType) {
      throw new BadRequestException(
        this.i18nService.t('validation.ERROR_UNSUPPORTED_FILE_EXTENSION'),
      );
    }

    const uploadPath = this.resolveFilePath(type);

    const id = randomUUID();
    const directory = join(uploadPath, id);
    const filePath = join(directory, name);
    await fs.promises.mkdir(uploadPath, { recursive: true });
    await fs.promises.mkdir(directory);

    try {
      await fs.promises.writeFile(filePath, file.buffer, { flag: 'wx' });
      const { createdAt, updatedAt, deletedAt, _v } =
        await this.fileRepository.save({ id, name, path: filePath });
      return {
        id,
        referenceId: id,
        name,
        path: filePath,
        createdAt,
        updatedAt,
        deletedAt,
        _v,
      };
    } catch (error) {
      await fs.promises.rm(directory, { recursive: true, force: true });
      throw error;
    }
  }

  private resolveFilePath(type: FileTypes): string {
    const relativePath = FILE_TYPE_PATHS[type];

    if (!relativePath) {
      throw new BadRequestException(`Unsupported file type: ${type}`);
    }

    return join(process.cwd(), relativePath);
  }

  //------------------------------
  async download(fileAddress: string) {
    const byId = isUUID(fileAddress);
    let foundFile = await this.fileRepository.findOneBy(
      byId ? { id: fileAddress } : { path: fileAddress },
    );

    // A reverse proxy may merge /download//app/... into /download/app/...
    if (
      !foundFile &&
      !byId &&
      !fileAddress.startsWith('/') &&
      fileAddress.includes('/')
    ) {
      foundFile = await this.fileRepository.findOneBy({
        path: '/' + fileAddress,
      });
    }

    if (!foundFile)
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'file' },
        }),
      );

    // Older records have a logical hash path and only the object exists.
    const hasUuidDirectory =
      path.basename(path.dirname(foundFile.path)) === foundFile.id;
    const filePath = hasUuidDirectory
      ? foundFile.path
      : (foundFile.storagePath ?? foundFile.path);
    const extension = path.extname(foundFile.name).toLowerCase();
    return {
      originalFilename: foundFile.name,
      contentType: allowedMimeTypes[extension] ?? 'application/octet-stream',
      filePath: await this.resolveDownloadPath(filePath),
    };
  }

  private async resolveDownloadPath(filePath: string): Promise<string> {
    // Older deployments stored uploads outside the mounted files directory.
    const legacyRoot = join(process.cwd(), 'upload') + path.sep;
    if (!filePath.startsWith(legacyRoot)) return filePath;

    const migrated = join(
      process.cwd(),
      'files',
      'legacy-upload',
      filePath.slice(legacyRoot.length),
    );
    try {
      await fs.promises.access(migrated);
      return migrated;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return filePath;
    }
  }

  //------------------------------
  async handleImageUpload(image: Express.Multer.File) {
    if (!image?.buffer) {
      throw new BadRequestException(
        this.i18nService.t('validation.IsNotEmpty', {
          args: { property: 'file' },
        }),
      );
    }

    const fileExtension = path.extname(image.originalname).toLowerCase();
    const expectedMimeType = allowedMimeTypes[fileExtension];

    if (!expectedMimeType || image.mimetype !== expectedMimeType) {
      throw new BadRequestException(
        this.i18nService.t('validation.ERROR_UNSUPPORTED_FILE_EXTENSION'),
      );
    }

    const uploadDir = 'files/test-case/images';
    const uploadPath = path.join(process.cwd(), uploadDir);

    await fs.promises.mkdir(uploadPath, { recursive: true });

    const sanitizedFilename = `${Date.now()}-${image.originalname.replace(/[^a-zA-Z0-9-_.]/g, '')}`;
    const filePath = path.join(uploadPath, sanitizedFilename);

    await fs.promises.writeFile(filePath, image.buffer);

    return { path: `${uploadDir}/${sanitizedFilename}` };
  }
}
