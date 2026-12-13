import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'fs/promises';
import { I18nService } from 'nestjs-i18n';
import { tmpdir } from 'os';
import { basename, join } from 'path';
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
    storagePath: string | null;
  };
  const files: Record[] = [];
  const repository = {
    registerAttachment: jest.fn(
      async (file: Omit<Record, 'id'>, store: () => Promise<void>) => {
        const row = files.find((item) => item.path === file.path) ?? {
          ...file,
          id: randomUUID(),
        };
        if (!files.includes(row)) files.push(row);
        await store();
        return row;
      },
    ),
    findOneBy: ({ id, path }: Partial<Record>) =>
      files.find((file) => file.id === id || file.path === path),
  };

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'sampa-files-'));
    const builder = Test.createTestingModule({
      controllers: [FileController],
      providers: [
        FileService,
        { provide: FileRepository, useValue: repository },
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
  function upload(scope: string, content: Buffer, filename = name) {
    return request(app.getHttpServer())
      .post('/file/' + scope + 'upload')
      .field('type', 'TESTCASE_CONTENT')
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
      expect(await readFile(file.storagePath!)).toEqual(contents[index]);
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

  it('stores identical content once and preserves each attachment label', async () => {
    const directory = join(root, 'upload', 'objects');
    const before = await readdir(directory).catch(() => []);
    const bytes = Buffer.from('%PDF-1.4 identical');
    const first = await upload('', bytes).expect(201);
    const retry = await upload('', bytes).expect(201);
    const renamed = await upload('admin/', bytes, 'copy.pdf').expect(201);
    expect(first.body.data.path).toBe(retry.body.data.path);
    expect(first.body.data.id).toBe(retry.body.data.id);
    expect(first.body.data.storagePath).toBeUndefined();
    expect(basename(renamed.body.data.path)).toBe('copy.pdf');
    expect(await readdir(directory)).toHaveLength(before.length + 1);
    const result = await request(app.getHttpServer())
      .get('/file/admin/download/' + encodeURIComponent(renamed.body.data.path))
      .expect(200);
    expect(result.body).toEqual(bytes);
    expect(result.headers['content-disposition']).toContain('copy.pdf');
  });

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

  it('rejects invalid content and unknown references', async () => {
    await upload('', Buffer.from('invalid')).expect(400);
    await request(app.getHttpServer())
      .get('/file/admin/download/0a31a530-4673-4d77-a458-dc712d1f68ba')
      .expect(404);
  });
});
