import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import { createHash, randomUUID } from 'crypto';
import { isUUID } from 'class-validator';
import * as JSZip from 'jszip';
import fromBuffer from 'magic-bytes.js';
import { I18nService } from 'nestjs-i18n';
import * as path from 'path';
import { join } from 'path';
import { FILE_TYPE_PATHS } from 'src/common/config';
import { FileTypes } from 'src/common/enums';
import { allowedMimeTypes } from 'src/common/multer-config/allowed-type';
import { multerConfig } from 'src/common/multer-config/file-storage';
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

    const detectedTypes = fromBuffer(file.buffer);
    const detectedType = detectedTypes[0]?.mime ?? null;

    const validType =
      fileExtension === '.xlsx'
        ? detectedTypes.some(
            (type) =>
              type.mime === 'application/zip' || type.mime === expectedMimeType,
          ) && (await this.isWorkbook(file.buffer))
        : detectedType === expectedMimeType;
    if (!validType) {
      throw new BadRequestException(
        this.i18nService.t('validation.ERROR_UNSUPPORTED_FILE_EXTENSION'),
      );
    }

    const uploadPath = this.resolveFilePath(type, multerConfig.dest);

    const digest = createHash('sha256').update(file.buffer).digest('hex');
    const storagePath = join(
      process.cwd(),
      multerConfig.dest,
      'objects',
      digest,
    );
    const savedFile = await this.fileRepository.registerAttachment(
      uploadPath,
      name,
      storagePath,
      (attachmentPath) =>
        this.storeAttachment(attachmentPath, storagePath, file.buffer),
    );

    const {
      id,
      name: filename,
      path: savedPath,
      createdAt,
      updatedAt,
      deletedAt,
      _v,
    } = savedFile;
    return {
      id,
      referenceId: id,
      name: filename,
      path: savedPath,
      createdAt,
      updatedAt,
      deletedAt,
      _v,
    };
  }

  private async isWorkbook(buffer: Buffer) {
    // Inspect the ZIP directory without expanding the uploaded workbook.
    try {
      const archive = await JSZip.loadAsync(buffer);
      return Boolean(
        archive.file('[Content_Types].xml') &&
        archive.file('xl/workbook.xml') &&
        !archive.file('xl/vbaProject.bin'),
      );
    } catch {
      return false;
    }
  }

  private async storeAttachment(
    attachmentPath: string,
    storagePath: string,
    buffer: Buffer,
  ) {
    await this.storeContent(storagePath, buffer);
    const directory = path.dirname(attachmentPath);
    const created = await fs.promises.mkdir(directory, { recursive: true });
    try {
      // Both entries share the same bytes on the upload volume.
      await fs.promises.link(storagePath, attachmentPath);
    } catch (error) {
      if (error.code === 'EEXIST') {
        const source = await fs.promises.stat(storagePath);
        const target = await fs.promises.lstat(attachmentPath);
        if (source.dev === target.dev && source.ino === target.ino) return;
      }
      if (created) await fs.promises.rmdir(directory).catch(() => undefined);
      throw error;
    }
  }

  private async storeContent(storagePath: string, buffer: Buffer) {
    try {
      await fs.promises.access(storagePath);
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }

    await fs.promises.mkdir(path.dirname(storagePath), { recursive: true });
    const temporaryPath = storagePath + '.' + randomUUID();
    try {
      await fs.promises.writeFile(temporaryPath, buffer, { flag: 'wx' });
      await fs.promises.rename(temporaryPath, storagePath);
    } finally {
      await fs.promises.rm(temporaryPath, { force: true });
    }
  }

  private resolveFilePath(type: FileTypes, uploadDir: string): string {
    const relativePath = FILE_TYPE_PATHS[type];

    if (!relativePath) {
      throw new BadRequestException(`Unsupported file type: ${type}`);
    }

    return join(process.cwd(), uploadDir, relativePath);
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
    const extension = path.extname(foundFile.name).toLowerCase();
    return {
      originalFilename: foundFile.name,
      contentType: allowedMimeTypes[extension] ?? 'application/octet-stream',
      filePath: hasUuidDirectory
        ? foundFile.path
        : (foundFile.storagePath ?? foundFile.path),
    };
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
