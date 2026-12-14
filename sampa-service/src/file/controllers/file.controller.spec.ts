import { Workbook } from 'exceljs';
import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { File } from '../entities/file.entity';
import { Test } from '@nestjs/testing';
import { mkdtemp, readFile, readdir, rm, stat } from 'fs/promises';
import { I18nService } from 'nestjs-i18n';
import { tmpdir } from 'os';
import { basename, dirname, join } from 'path';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { AuthorizationGuard } from 'src/common/guards/authorization.guard';
import { UserGuard } from 'src/common/guards/user.guard';
import * as request from 'supertest';
import { FileRepository } from '../repositories/file.repository';
import { FileService } from '../services/file.service';
import { FileController } from './file.controller';

jest.mock('src/config/dotenv', () => ({
  Dotenv: { instance: { env: {} } },
}));

describe('File uploads and downloads', () => {
  let app: INestApplication;
  let root: string;
  type Record = {
    id: string;
    name: string;
    path: string;
  };
  const files: Record[] = [];
  const repository = {
    save: jest.fn(async (file: Record) => {
      files.push(file);
      return file;
    }),
    findOneBy: ({ id, path }: Partial<Record>) =>
      files.find((file) => file.id === id || file.path === path),
  };

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'sampa-files-'));
    const builder = Test.createTestingModule({
      controllers: [FileController],
      providers: [
        FileService,
        FileRepository,
        { provide: getRepositoryToken(File), useValue: repository },
        { provide: I18nService, useValue: { t: (key: string) => key } },
      ],
    });
    for (const guard of [UserGuard, AuthorizationGuard, AdminGuard]) {
      builder.overrideGuard(guard).useValue({ canActivate: () => true });
    }
    const module = await builder.compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
    jest.spyOn(process, 'cwd').mockReturnValue(root);
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
    await rm(root, { recursive: true, force: true });
  });

  const name = 'گزارش مالی.pdf';
  function upload(
    scope: string,
    content: Buffer,
    filename = name,
    type = 'TESTCASE_CONTENT',
  ) {
    return request(app.getHttpServer())
      .post('/file/' + scope + 'upload')
      .field('type', type)
      .attach('file', content, filename);
  }

  it('round-trips duplicate names by returned attachment path and UUID', async () => {
    const scopes = ['', 'admin/'];
    const contents = scopes.map((scope) => Buffer.from('%PDF-1.4 ' + scope));
    const responses = await Promise.all(
      scopes.map((scope, index) => upload(scope, contents[index]).expect(201)),
    );
    expect(files).toHaveLength(2);
    expect(files[0].id).not.toBe(files[1].id);
    for (const [index, scope] of scopes.entries()) {
      const { referenceId, path, id } = responses[index].body.data;
      expect(referenceId).toMatch(/^[a-f0-9-]{36}$/);
      expect(id).toBe(referenceId);
      expect(responses[index].body.data.name).toBe(name);
      const file = files.find((row) => row.id === id)!;
      expect(path).toBe(file.path);
      expect(basename(file.path)).toBe(name);
      expect(basename(dirname(file.path))).toBe(referenceId);
      expect(await readdir(dirname(file.path))).toEqual([name]);
      expect(await readFile(file.path)).toEqual(contents[index]);
      for (const key of [
        referenceId,
        encodeURIComponent(path),
        path,
        path.slice(1),
      ]) {
        const result = await request(app.getHttpServer())
          .get('/file/' + scope + 'download/' + key)
          .expect('Content-Type', 'application/pdf')
          .expect(200);
        expect(result.headers['content-disposition']).toContain(
          encodeURIComponent(name),
        );
        expect(result.body).toEqual(contents[index]);
      }
    }
  });

  it('saves concurrent identical uploads as independent files', async () => {
    const bytes = Buffer.from('%PDF-1.4 identical');
    const [first, second] = await Promise.all([
      upload('', bytes).expect(201),
      upload('admin/', bytes).expect(201),
    ]);
    expect(first.body.data.id).not.toBe(second.body.data.id);
    for (const { body } of [first, second]) {
      expect(basename(dirname(body.data.path))).toBe(body.data.id);
      expect((await stat(body.data.path)).nlink).toBe(1);
      expect(await readFile(body.data.path)).toEqual(bytes);
    }
    expect(await readdir(root)).not.toContain('upload');
  });

  it('removes the new UUID folder if saving the record fails', async () => {
    repository.save.mockRejectedValueOnce(new Error('save failed'));
    await upload('', Buffer.from('%PDF-1.4 failed')).expect(500);
    const file = repository.save.mock.calls.at(-1)![0];
    await expect(stat(dirname(file.path))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('writes admin templates under the mounted files directory', async () => {
    const content = Buffer.from('%PDF-1.4 template');
    const response = await upload(
      'admin/',
      content,
      name,
      'TESTCASE_ITEM_TEMPLATE',
    ).expect(201);
    const { path, id } = response.body.data;
    expect(path).toBe(join(root, 'files/test-case/item/template', id, name));
    expect(await readFile(path)).toEqual(content);
  });

  it('saves and downloads the original workbook byte for byte', async () => {
    const filename = 'assessment-report (4) (1) (1).xlsx';
    const workbook = new Workbook();
    workbook.addWorksheet('Report').addRow(['assessment']);
    const content = Buffer.from(await workbook.xlsx.writeBuffer());
    const response = await upload('admin/', content, filename).expect(201);
    const { path, referenceId } = response.body.data;
    expect(path).toBe(
      join(root, 'files/test-case/content/attachments', referenceId, filename),
    );
    expect(await readFile(path)).toEqual(content);
    const download = await request(app.getHttpServer())
      .get('/file/download/' + encodeURIComponent(path))
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
        res.on('error', done);
      })
      .expect(200);
    expect(download.body).toEqual(content);
    const emptyArchive = Buffer.alloc(22);
    emptyArchive.writeUInt32LE(0x06054b50);
    await upload('', emptyArchive, filename).expect(400);
  });

  it('rejects invalid content and unknown references', async () => {
    await upload('', Buffer.from('invalid')).expect(400);
    await request(app.getHttpServer())
      .get('/file/admin/download/0a31a530-4673-4d77-a458-dc712d1f68ba')
      .expect(404);
  });
});
