import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { AuthorizationGuard } from 'src/common/guards/authorization.guard';
import { UserGuard } from 'src/common/guards/user.guard';
import * as request from 'supertest';
import { TestCaseFilesController } from './test-case-files.controller';

describe('Test case browser URLs', () => {
  let app: INestApplication;
  let root: string;
  const id = randomUUID();
  const base = '/sampa/files/test-case';
  const admin = jest.fn(() => true);
  const allowed = jest.fn(() => true);
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'test-case-files-'));
    const directory = join(root, 'files/test-case/content/attachments');
    const templates = join(root, 'files/test-case/item/template');
    await mkdir(join(directory, id), { recursive: true });
    await mkdir(templates, { recursive: true });
    await writeFile(join(directory, id, 'my report.pdf'), '%PDF-1.4 example');
    await writeFile(join(directory, 'scan.png'), 'image');
    await writeFile(join(templates, 'example.xlsx'), 'workbook');
    await symlink(join(templates, 'example.xlsx'), join(directory, 'link.png'));
    const module = await Test.createTestingModule({
      controllers: [TestCaseFilesController],
    })
      .overrideGuard(AdminGuard)
      .useValue({ canActivate: admin })
      .overrideGuard(UserGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(AuthorizationGuard)
      .useValue({ canActivate: allowed })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('sampa/api/v1', {
      exclude: ['sampa/files/test-case/(.*)'],
    });
    await app.init();
    jest.spyOn(process, 'cwd').mockReturnValue(root);
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
    await rm(root, { recursive: true, force: true });
  });
  it('lists filenames and opens links under the admin guard', async () => {
    const api = request(app.getHttpServer());
    const url = base + '/content/attachments/';
    admin.mockReturnValueOnce(false);
    await api.get(url).expect(403);
    const key = encodeURIComponent(id + '/my report.pdf');
    for (const route of [url, url.slice(0, -1)]) {
      const page = await api
        .get(route)
        .expect(200)
        .expect('Content-Type', /html/);
      expect(page.text).toContain('scan.png');
      expect(page.text).toContain('my report.pdf');
      expect(page.text).toContain('?file=' + key);
      expect(page.text).not.toContain('link.png');
    }
    await api
      .get(url + '?file=' + key)
      .expect(200)
      .expect('Content-Disposition', 'inline');
    admin.mockReturnValueOnce(false);
    await api.get(url + '?file=' + key).expect(403);
    await api.get(url + '?file=link.png').expect(404);
  });
  it('serves migrated images and UUID PDFs inline', async () => {
    const api = request(app.getHttpServer());
    await api
      .get(base + '/content/attachments/scan.png')
      .expect(200)
      .expect('Content-Type', 'image/png')
      .expect('Content-Disposition', 'inline');
    await api
      .get(base + '/content/attachments/' + id + '/my%20report.pdf')
      .expect(200)
      .expect('Content-Type', 'application/pdf')
      .expect('Content-Disposition', 'inline');
    await api
      .get(base + '/item/template/example.xlsx')
      .expect(200)
      .expect('Content-Disposition', /attachment/);
  });
  it('requires download permission and rejects missing files, directories and links', async () => {
    const api = request(app.getHttpServer());
    allowed.mockReturnValueOnce(false);
    await api.get(base + '/content/attachments/scan.png').expect(403);
    for (const key of ['missing.pdf', 'link.png', id, 'other/scan.png']) {
      await api.get(base + '/content/attachments/' + key).expect(404);
    }
  });
});
