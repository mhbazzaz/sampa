import { ActionEnum } from 'src/common/enums/action.enum';
import { AssessmentLayer } from 'src/assessment/entities/assessment-layer.entity';
import { AssessmentType } from 'src/assessment/entities/assessment-type.entity';
import { Member } from 'src/member/entities/member.entity';
import { State } from 'src/states/entities/state.entity';
import { Group } from 'src/group/entities/group.entity';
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

  function mockWorkflow(
    transitions: object[] = [],
    rows = new Map<unknown, object[]>(),
  ) {
    const duties = {
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      distinct: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue(transitions),
    };
    transaction.mockImplementationOnce((_level, run) =>
      run({
        createQueryBuilder: jest
          .fn()
          .mockReturnValueOnce(builder)
          .mockReturnValueOnce(duties),
        find: async (entity: unknown) => rows.get(entity) ?? [],
      }),
    );
  }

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

  it('removes the separate lookup route', async () => {
    await request(app.getHttpServer())
      .get('/admin-tasks/request-layer-lookup')
      .expect(404);
  });

  it('lists all requests when no filter is supplied', async () => {
    await request(app.getHttpServer()).get(path).expect(200);
    expect(builder.setFindOptions).toHaveBeenCalledWith(
      expect.objectContaining({ where: {}, skip: 0, take: 21 }),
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
      mockWorkflow();
      const { body } = await request(app.getHttpServer())
        .get(path)
        .query({ skip: 4, take: 2 })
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
    { assetName: '  ' },
    { requestId: 'invalid' },
    { layerId: 'invalid' },
    { requestNumber: '1', assetName: 'CRM' },
    { requestId: id, skip: -1 },
  ])('rejects %j', async (query) => {
    await request(app.getHttpServer()).get(path).query(query).expect(400);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('returns only the assigned auditor among four CSA auditors', async () => {
    const type = { id: 'csa', name: 'csa' };
    const layer = {
      assessmentRequestId: id,
      assessmentTypeId: type.id,
      assessmentType: type,
      stateId: 'pending',
    };
    const auditors = ['assigned', 'other-layer', 'group-only', 'lead'].map(
      (user) => ({
        id: user,
        username: user,
        roles: [{ id: 'auditor' }],
      }),
    );
    builder.getMany.mockResolvedValueOnce([{ id, groupId: 'group' }]);
    mockWorkflow(
      [
        {
          stateId: 'pending',
          nextStateId: 'review',
          roleId: 'auditor',
          roleName: 'csa auditor',
          action: ActionEnum.PendingLayerTestcasesSubmit,
        },
      ],
      new Map<unknown, object[]>([
        [AssessmentType, [type]],
        [
          AssessmentLayer,
          [
            {
              ...layer,
              id: 'a',
              assessmentTeams: [
                { memberId: 'assigned', isMember: true },
                { memberId: 'lead', isLead: true },
                { memberId: 'wrong-role', isMember: true },
              ],
            },
            {
              ...layer,
              id: 'b',
              assessmentTeams: [{ memberId: 'other-layer', isMember: true }],
            },
          ],
        ],
        [
          Group,
          [
            {
              id: 'group',
              roles: [{ id: 'auditor' }],
              groupMembership: [{ userId: 'group-only', isMember: true }],
            },
          ],
        ],
        [Member, [...auditors, { id: 'wrong-role', roles: [] }]],
      ]),
    );
    const { body } = await request(app.getHttpServer())
      .get(path)
      .query({ requestId: id })
      .expect(200);
    const [a, b] = body.data.requests[0].layers;
    expect(a.actions).toEqual([
      {
        role: 'csa auditor',
        action: ActionEnum.PendingLayerTestcasesSubmit,
        users: [{ id: 'assigned', username: 'assigned' }],
      },
    ]);
    expect(b.actions[0].users).toEqual([
      { id: 'other-layer', username: 'other-layer' },
    ]);
  });

  it('requires both applicant role and request group membership for request and layer actions', async () => {
    builder.getMany.mockResolvedValueOnce([
      { id, groupId: 'group', applicantId: 'former', stateId: 'draft' },
      {
        id: 'other',
        groupId: 'empty',
        applicantId: 'former',
        stateId: 'draft',
      },
    ]);
    const role = { roleId: 'app', roleName: 'applicant', nextStateId: 'next' };
    mockWorkflow(
      [
        { ...role, stateId: 'draft', action: ActionEnum.DraftRegister },
        {
          ...role,
          stateId: 'remediate',
          action: ActionEnum.RemediateLayerVulnerabilitiesFinalize,
        },
      ],
      new Map<unknown, object[]>([
        [
          AssessmentLayer,
          [{ id: 'layer', assessmentRequestId: id, stateId: 'remediate' }],
        ],
        [
          Group,
          [
            {
              id: 'group',
              groupMembership: [
                { userId: 'current', isMember: true },
                { userId: 'wrong-role', isMember: true },
                { userId: 'lead', isLead: true },
              ],
            },
            { id: 'empty', groupMembership: [] },
          ],
        ],
        [
          Member,
          [
            ...['former', 'current', 'lead'].map((user) => ({
              id: user,
              roles: [{ id: 'app' }],
            })),
            { id: 'wrong-role', roles: [] },
          ],
        ],
      ]),
    );
    const { body } = await request(app.getHttpServer()).get(path).expect(200);
    const [first, second] = body.data.requests;
    expect(first.actions[0].users).toEqual([{ id: 'current' }]);
    expect(first.layers[0].actions[0].users).toEqual([{ id: 'current' }]);
    expect(second.actions[0].users).toEqual([]);
  });

  it('matches decisions to assigned users and keeps layer assignments separate', async () => {
    const manager = {
      id: 'm',
      username: 'manager',
      firstName: 'M',
      lastName: 'One',
    };
    const lead = { id: 'l', username: 'lead', firstName: 'L', lastName: 'Two' };
    const type = { id: 'ava', name: 'ava' };
    const layer = {
      assessmentRequestId: '1',
      assessmentTypeId: type.id,
      assessmentType: type,
      stateId: 'review',
    };
    const approval = {
      stateId: 'submitted',
      nextStateId: 'approved',
      roleId: 'manager',
      roleName: 'applicant manager',
      action: ActionEnum.SubmittedApprove,
    };
    const review = {
      stateId: 'review',
      nextStateId: 'next',
      roleId: 'lead',
      roleName: 'ava supervisor',
      action: ActionEnum.LayerAssessmentCompletedAccept,
    };
    builder.getMany.mockResolvedValueOnce([
      {
        id: '1',
        requestNumber: '001',
        asset: { title: 'CRM' },
        stateId: 'submitted',
        applicantManagerId: 'm',
        groupId: 'team',
      },
      { id: '2', requestNumber: '002', stateId: 'closed' },
    ]);
    mockWorkflow(
      [
        approval,
        {
          ...approval,
          action: ActionEnum.SubmittedDecline,
          nextStateId: 'draft',
        },
        {
          ...approval,
          action: ActionEnum.SubmittedModify,
          nextStateId: 'submitted',
        },
        { ...approval, action: ActionEnum.ClosedReopen, stateId: 'closed' },
        review,
        { ...review, action: ActionEnum.CancelRequest },
      ],
      new Map<unknown, object[]>([
        [AssessmentType, [type]],
        [
          State,
          [
            { id: 'submitted', name: RequestStates.Submitted },
            { id: 'review', name: LayerStates.LayerAssessmentCompleted },
            { id: 'closed', name: RequestStates.Closed },
          ],
        ],
        [
          AssessmentLayer,
          [
            {
              ...layer,
              id: 'a',
              assessmentTeams: [{ isLead: true, memberId: 'l' }],
            },
            { ...layer, id: 'b', assessmentTeams: [] },
          ],
        ],
        [
          Group,
          [
            {
              id: 'team',
              roles: [{ id: 'lead' }],
              groupMembership: [{ userId: 'other', isMember: true }],
            },
          ],
        ],
        [
          Member,
          [
            { ...manager, roles: [{ id: 'manager' }] },
            { ...lead, roles: [{ id: 'lead' }] },
            { id: 'other', roles: [{ id: 'lead' }] },
          ],
        ],
      ]),
    );
    const { body } = await request(app.getHttpServer()).get(path).expect(200);
    const [first, second] = body.data.requests;
    expect(first.actions).toEqual(
      [ActionEnum.SubmittedApprove, ActionEnum.SubmittedDecline].map(
        (action) => ({ action, role: approval.roleName, users: [manager] }),
      ),
    );
    expect(first).toMatchObject({
      requestId: '1',
      status: RequestStates.Submitted,
      requestNumber: '001',
      assetName: 'CRM',
    });
    expect(first.layers).toEqual(
      ['a', 'b'].map((layerId) => ({
        layerId,
        type: 'ava',
        status: LayerStates.LayerAssessmentCompleted,
        actionRoles: [review.roleName],
        actions: [
          {
            action: review.action,
            role: review.roleName,
            users: layerId === 'a' ? [lead] : [],
          },
        ],
      })),
    );
    expect(second).toMatchObject({
      requestId: '2',
      status: RequestStates.Closed,
      actions: [],
      layers: [],
    });
  });
});
