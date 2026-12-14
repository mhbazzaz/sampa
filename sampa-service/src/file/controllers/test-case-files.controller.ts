import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  Res,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import { Response } from 'express';
import { readdir, realpath, stat } from 'fs/promises';
import { extname, join } from 'path';
import { FILE_TYPE_PATHS } from 'src/common/config';
import { FileTypes, ProcessEnum } from 'src/common/enums';
import { ActionEnum } from 'src/common/enums/action.enum';
import { AuthorizationMetaDataEnum } from 'src/common/enums/authorization-meta-data.enum';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { AuthorizationGuard } from 'src/common/guards/authorization.guard';
import { UserGuard } from 'src/common/guards/user.guard';

@ApiTags('Files')
@Controller('sampa/files/test-case')
export class TestCaseFilesController {
  @Get('content/attachments')
  @UseGuards(AdminGuard)
  async browseAttachments(
    @Query('page') page: string = '1',
    @Query('file') file: string | undefined,
    @Res() res: Response,
  ) {
    if (file !== undefined) {
      if (typeof file !== 'string') throw new NotFoundException();
      return this.serve(FileTypes.TESTCASE_CONTENT, file, res);
    }
    if (typeof page !== 'string' || !/^[1-9]\d{0,8}$/.test(page)) {
      throw new NotFoundException();
    }

    const directory = join(
      process.cwd(),
      FILE_TYPE_PATHS[FileTypes.TESTCASE_CONTENT]!,
    );
    const entries = await this.readDirectory(directory);
    const items = entries
      .filter(
        (entry) =>
          (entry.isDirectory() && isUUID(entry.name)) ||
          (entry.isFile() && this.validName(entry.name)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    const size = 50;
    const offset = (Number(page) - 1) * size;
    const rows = await Promise.all(
      items.slice(offset, offset + size).map(async (entry) => {
        if (entry.isFile()) return this.fileLink(entry.name);
        const children = await this.readDirectory(join(directory, entry.name));
        return children
          .filter((child) => child.isFile() && this.validName(child.name))
          .map((child) => this.fileLink(child.name, entry.name))
          .join('');
      }),
    );
    const previous = offset
      ? `<a href="?page=${Number(page) - 1}">Previous</a>`
      : '';
    const next =
      offset + size < items.length
        ? `<a href="?page=${Number(page) + 1}">Next</a>`
        : '';
    res.set('Cache-Control', 'private, no-store');
    res.set(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    );
    res.type('html')
      .send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Test case attachments</title>
      <style>body{font:16px/1.5 system-ui;color:#18283a;max-width:52rem;margin:3rem auto;padding:0 1rem}ul{list-style:none;padding:0}li{padding:.8rem 0;border-bottom:1px solid #dce3ea;overflow-wrap:anywhere}a{color:#145c95}small{display:block;color:#526478}nav{display:flex;gap:2rem}</style></head>
      <body><main><h1>Test case attachments</h1>
      ${rows.join('') ? '<ul>' + rows.join('') + '</ul>' : '<p>No attachments found.</p>'}
      <nav>${previous}${next}</nav></main></body></html>`);
  }

  private async readDirectory(directory: string) {
    try {
      if ((await realpath(directory)) !== directory)
        throw new NotFoundException();
      return await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  private validName(name: string) {
    return (
      name.length > 0 && !name.startsWith('.') && !/[\\\x00-\x1f]/.test(name)
    );
  }

  private fileLink(name: string, id?: string) {
    const key = encodeURIComponent(id ? id + '/' + name : name);
    const label = name
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return `<li><a href="?file=${key}"><bdi>${label}</bdi></a>${id ? '<small>' + id + '</small>' : ''}</li>`;
  }

  @Get('content/attachments/:file(.+)')
  @UseGuards(UserGuard, AuthorizationGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, ActionEnum.Download)
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  viewAttachment(@Param('file') file: string, @Res() res: Response) {
    return this.serve(FileTypes.TESTCASE_CONTENT, file, res);
  }

  @Get('item/template/:file(.+)')
  @UseGuards(UserGuard, AuthorizationGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, ActionEnum.Download)
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  viewTemplate(@Param('file') file: string, @Res() res: Response) {
    return this.serve(FileTypes.TESTCASE_ITEM_TEMPLATE, file, res);
  }

  private async serve(type: FileTypes, file: string, res: Response) {
    const parts = file.split('/');
    const name = parts[parts.length - 1];
    // Migrated attachments use a bare filename. New uploads include a UUID.
    if (
      !this.validName(name) ||
      parts.length > 2 ||
      (parts.length === 2 && !isUUID(parts[0]))
    ) {
      throw new NotFoundException();
    }
    const folder = FILE_TYPE_PATHS[type];
    if (!folder) throw new NotFoundException();
    const target = join(process.cwd(), folder, file);
    const resolved = await realpath(target).catch(() => null);
    if (resolved !== target || !(await stat(target)).isFile()) {
      throw new NotFoundException();
    }

    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    if (
      ['.pdf', '.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(
        extname(name).toLowerCase(),
      )
    ) {
      res.set('Content-Disposition', 'inline');
      return res.sendFile(target);
    }
    return res.download(target, name);
  }
}
