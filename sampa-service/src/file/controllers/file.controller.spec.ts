import { randomUUID } from 'crypto';
import { Workbook } from 'exceljs';
import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { File } from '../entities/file.entity';
import { Test } from '@nestjs/testing';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from 'fs/promises';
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
    storagePath?: string | null;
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
      for (const key of [referenceId, encodeURIComponent(path)]) {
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

  it.each([true, false])(
    'downloads copied legacy attachments with shared storage: %s',
    async (shared) => {
      const id = randomUUID();
      const relativePath = join(
        'files/test-case/content/attachments',
        shared ? 'digest' : id,
        name,
      );
      const source = shared ? 'objects/digest' : relativePath;
      const path = join(root, 'upload', relativePath);
      const migrated = join(root, 'files/legacy-upload', source);
      await mkdir(dirname(migrated), { recursive: true });
      const bytes = Buffer.from('%PDF-1.4 migrated');
      await writeFile(migrated, bytes);
      files.push({
        id,
        name,
        path,
        storagePath: shared ? join(root, 'upload', source) : null,
      });
      const response = await request(app.getHttpServer())
        .get('/file/download/' + encodeURIComponent(path))
        .expect(200);
      expect(response.body).toEqual(bytes);
    },
  );

  it('downloads older records directly from their original path', async () => {
    const path = join(root, 'legacy.pdf');
    const bytes = Buffer.from('%PDF-1.4 legacy');
    await writeFile(path, bytes);
    const lookup = jest.spyOn(repository, 'findOneBy').mockReturnValueOnce({
      id: randomUUID(),
      path,
      name: 'legacy.pdf',
      storagePath: null,
    });
    const response = await request(app.getHttpServer())
      .get('/file/download/' + encodeURIComponent(path))
      .expect(200);
    expect(response.body).toEqual(bytes);
    lookup.mockRestore();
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

  it('downloads Excel attachments with encoded, raw or merged slashes', async () => {
    const filename = 'assessment-report (4) (1) (1).xlsx';
    const path =
      '/app/upload/files/test-case/content/attachments/' +
      'f34e6e34fd63ceb948e78a41f33248596823af1aa8aabffe1a29b35e8e1dd3e9/' +
      filename;
    const storagePath = join(root, 'excel-object');
    await writeFile(storagePath, 'test workbook');
    files.push({ id: randomUUID(), name: filename, path, storagePath });

    for (const route of ['/file/download/', '/file/admin/download/']) {
      for (const key of [encodeURIComponent(path), path, path.slice(1)]) {
        const response = await request(app.getHttpServer())
          .get(route + key)
          .expect(200);
        expect(response.headers['content-disposition']).toContain(filename);
        expect(response.headers['content-length']).toBe('13');
      }
    }
  });

  it('rejects invalid content and unknown references', async () => {
    await upload('', Buffer.from('invalid')).expect(400);
    await request(app.getHttpServer())
      .get('/file/admin/download/0a31a530-4673-4d77-a458-dc712d1f68ba')
      .expect(404);
  });
});
