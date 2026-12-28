import { BadRequestException } from '@nestjs/common';
import { DataSource, ILike } from 'typeorm';
import { AssessmentLayer } from 'src/assessment/entities/assessment-layer.entity';
import { AssessmentType } from 'src/assessment/entities/assessment-type.entity';
import { State } from 'src/states/entities/state.entity';
import { RequestLayerLookupService } from './request-layer-lookup.service';

function setup(requests: object[] = []) {
  const builder = {
    loadRelationIdAndMap: jest.fn().mockReturnThis(),
    setFindOptions: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(requests),
    innerJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    distinct: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getRawMany: jest.fn().mockResolvedValue([]),
  };
  const rows = new Map<unknown, object[]>();
  const manager = {
    createQueryBuilder: () => builder,
    find: async (entity: unknown) => rows.get(entity) ?? [],
  };
  const transaction = jest.fn((_level, run) => run(manager));
  const service = new RequestLayerLookupService({
    transaction,
  } as unknown as DataSource);
  return { service, builder, transaction, rows };
}

describe('RequestLayerLookupService', () => {
  it.each([{}, { assetName: '  ' }, { assetName: 'CRM', requestNumber: '1' }])(
    'rejects invalid filters %j before querying',
    async (filters) => {
      const { service, transaction } = setup();
      await expect(service.find({ skip: 0, ...filters })).rejects.toThrow(
        BadRequestException,
      );
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it('uses the exact trimmed request number and handles no matches', async () => {
    const { service, builder } = setup();
    await expect(
      service.find({ requestNumber: ' 001 ', skip: 0 }),
    ).resolves.toEqual({
      requests: [],
      take: 20,
      hasMore: false,
    });
    expect(builder.setFindOptions).toHaveBeenCalledWith(
      expect.objectContaining({ where: { requestNumber: '001' } }),
    );
  });

  it('separates requests and resolves distinct roles per layer even without users', async () => {
    const { service, builder, rows } = setup(
      ['1', '2'].map((id) => ({
        id,
        requestNumber: id,
        asset: { title: 'CRM_50%' },
        stateId: 'open',
      })),
    );
    const ava = { id: 'ava', name: 'ava' };
    const soc = { id: 'soc', name: 'soc' };
    rows.set(AssessmentType, [ava, soc]);
    rows.set(State, [
      { id: 'open', name: 'Open' },
      { id: 'review', name: 'In review' },
      { id: 'done', name: 'Done' },
    ]);
    rows.set(AssessmentLayer, [
      {
        id: 'a',
        assessmentRequestId: '1',
        assessmentTypeId: ava.id,
        assessmentType: ava,
        stateId: 'review',
      },
      {
        id: 'b',
        assessmentRequestId: '1',
        assessmentTypeId: soc.id,
        assessmentType: soc,
        stateId: 'review',
      },
      {
        id: 'c',
        assessmentRequestId: '2',
        assessmentTypeId: ava.id,
        assessmentType: ava,
        stateId: 'done',
      },
    ]);
    builder.getRawMany.mockResolvedValue(
      [ava, soc].flatMap((type) =>
        ['approve', 'return'].map((action) => ({
          stateId: 'review',
          action,
          roleId: type.id + '-lead',
          roleName: type.name + ' supervisor',
        })),
      ),
    );

    const { requests } = await service.find({ assetName: 'CRM_50%', skip: 20 });
    expect(builder.setFindOptions).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { asset: { title: ILike('%CRM\\_50\\%%') } },
        skip: 20,
        take: 21,
      }),
    );
    expect(requests).toMatchObject([
      {
        requestNumber: '1',
        status: 'Open',
        layers: [
          { id: 'a', status: 'In review', actionRoles: ['ava supervisor'] },
          { id: 'b', status: 'In review', actionRoles: ['soc supervisor'] },
        ],
      },
      {
        requestNumber: '2',
        status: 'Open',
        layers: [{ id: 'c', status: 'Done', actionRoles: [], actions: [] }],
      },
    ]);
    expect(requests[0].layers[0].actions).toEqual([
      { action: 'approve', role: 'ava supervisor', users: [] },
      { action: 'return', role: 'ava supervisor', users: [] },
    ]);
  });
});
