import { LayerStates } from 'src/common/enums/layer-states.enum';
import { RequestStates } from 'src/common/enums/request-states.enum';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { DataSource, ILike } from 'typeorm';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { RequestLayerLookupService } from './request-layer-lookup.service';
import { AdminTasksController } from './admin-tasks.controller';
import { AdminTasksService } from './admin-tasks.service';

describe('GET /admin-tasks/request-status', () => {
  const path = '/admin-tasks/request-status';
  const id = '6cd74edc-b328-41ba-83ac-018cb7845faa';
  const canActivate = jest.fn().mockReturnValue(true);
  const builder = {
    loadRelationIdAndMap: jest.fn().mockReturnThis(),
    setFindOptions: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
  };
  const transaction = jest.fn((_level, run) =>
    run({ createQueryBuilder: () => builder }),
  );
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminTasksController],
      providers: [
        RequestLayerLookupService,
        { provide: AdminTasksService, useValue: {} },
        { provide: DataSource, useValue: { transaction } },
      ],
    })
      .overrideGuard(AdminGuard)
      .useValue({ canActivate })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });
  afterAll(async () => app.close());

  it('documents the four filters and optional pagination on the status route', () => {
    const { paths } = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().build(),
    );
    const params = paths[path].get?.parameters ?? [];
    expect(params).toHaveLength(6);
    for (const name of [
      'requestId',
      'requestNumber',
      'layerId',
      'assetName',
      'skip',
      'take',
    ]) {
      expect(params).toContainEqual(
        expect.objectContaining({ name, in: 'query', required: false }),
      );
    }
  });

  it('keeps the original lookup page size and offset handling', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/admin-tasks/request-layer-lookup')
      .query({ requestId: id, skip: 2, take: 5 })
      .expect(200);
    expect(body.data.take).toBe(20);
    expect(builder.setFindOptions).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 2, take: 21 }),
    );
  });

  it('requires admin access', async () => {
    canActivate.mockReturnValueOnce(false);
    await request(app.getHttpServer())
      .get(path)
      .query({ requestId: id })
      .expect(403);
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([
    [{ requestId: id }, { id }],
    [{ requestNumber: ' 001 ' }, { requestNumber: '001' }],
    [{ layerId: id }, { assessmentLayers: { id } }],
    [{ assetName: 'CRM' }, { asset: { title: ILike('%CRM%') } }],
  ])('queries by %j', async (query, where) => {
    const { body } = await request(app.getHttpServer())
      .get(path)
      .query(query)
      .expect(200);
    expect(builder.setFindOptions).toHaveBeenCalledWith(
      expect.objectContaining({ where }),
    );
    expect(body.data).toEqual({ requests: [], take: 20, hasMore: false });
  });

  it.each([2, 3])(
    'uses take and checks for an extra row among %i matches',
    async (count) => {
      const rows = Array.from({ length: count }, (_, i) => ({ id: String(i) }));
      builder.getMany.mockResolvedValueOnce(rows);
      const duties = {
        innerJoin: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        distinct: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([]),
      };
      transaction.mockImplementationOnce((_level, run) =>
        run({
          createQueryBuilder: jest
            .fn()
            .mockReturnValueOnce(builder)
            .mockReturnValueOnce(duties),
          find: jest.fn().mockResolvedValue([]),
        }),
      );
      const { body } = await request(app.getHttpServer())
        .get(path)
        .query({ assetName: 'CRM', skip: 4, take: 2 })
        .expect(200);
      expect(builder.setFindOptions).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 4, take: 3 }),
      );
      expect(body.data).toMatchObject({ take: 2, hasMore: count > 2 });
      expect(body.data.requests).toHaveLength(2);
    },
  );

  it.each([0, -1, 1.5, 'bad', 101])('rejects take=%s', async (take) => {
    await request(app.getHttpServer())
      .get(path)
      .query({ requestId: id, take })
      .expect(400);
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([
    {},
    { assetName: '  ' },
    { requestId: 'invalid' },
    { layerId: 'invalid' },
    { requestNumber: '1', assetName: 'CRM' },
    { requestId: id, skip: -1 },
  ])('rejects %j', async (query) => {
    await request(app.getHttpServer()).get(path).query(query).expect(400);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('shows distinct roles per layer without exposing user details', async () => {
    const action = { role: 'ava supervisor', action: 'approve', users: [] };
    const layer = {
      id: 'a',
      type: 'ava',
      status: LayerStates.LayerAssessmentFinalReview,
      actions: [action, { ...action, action: 'return' }],
    };
    const first = {
      id: '1',
      requestNumber: '001',
      assetName: 'CRM',
      status: RequestStates.UnderAnalysis,
      actions: [],
      layers: [
        layer,
        {
          ...layer,
          id: 'b',
          type: 'soc',
          status: LayerStates.LayerClosure,
          actions: [],
        },
      ],
    };
    jest
      .spyOn(app.get(RequestLayerLookupService), 'find')
      .mockResolvedValueOnce({
        requests: [
          first,
          { ...first, id: '2', requestNumber: '002', layers: [] },
        ],
        take: 20,
        hasMore: false,
      });
    const { body } = await request(app.getHttpServer())
      .get(path)
      .query({ assetName: 'CRM' })
      .expect(200);
    expect(body.data.requests).toEqual([
      {
        requestId: '1',
        requestNumber: '001',
        assetName: 'CRM',
        status: RequestStates.UnderAnalysis,
        layers: [
          {
            layerId: 'a',
            type: 'ava',
            status: LayerStates.LayerAssessmentFinalReview,
            actionRoles: ['ava supervisor'],
          },
          {
            layerId: 'b',
            type: 'soc',
            status: LayerStates.LayerClosure,
            actionRoles: [],
          },
        ],
      },
      {
        requestId: '2',
        requestNumber: '002',
        assetName: 'CRM',
        status: RequestStates.UnderAnalysis,
        layers: [],
      },
    ]);
  });
});
