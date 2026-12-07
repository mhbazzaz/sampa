import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AssetToAudit } from 'src/asset/entities/asset-to-audit.entity';
import { GroupMembership } from 'src/group-membership/entities/group-membership.entity';
import { ActionEnum } from 'src/common/enums/action.enum';
import { ProcessEnum } from 'src/common/enums/process.enum';
import { RequestStates } from 'src/common/enums/request-states.enum';
import { Member } from 'src/member/entities/member.entity';
import { Role } from 'src/role/entities/role.entity';
import { AssessmentRequest } from '../entities/assessment-request.entity';
import { AssessmentRequestService } from './assessment-request.service';

describe('assessment request update authorization', () => {
  const member = new Member({ id: 'user-id' });
  const dto = { assessmentTypeIds: ['type-id'], info: 'new info' };

  function setup(state: RequestStates, roleName: string, action: ActionEnum, inScope = true) {
    const request = {
      id: 'request-id', stateId: 'state-id', info: 'old info',
      applicantId: inScope ? member.id : 'other-applicant',
      applicantManagerId: inScope ? member.id : 'other-manager',
      groupId: 'old-group',
    };
    const manager = {
      findOne: jest.fn().mockResolvedValueOnce(request).mockResolvedValueOnce({ name: state }),
      find: jest.fn().mockResolvedValueOnce([{ id: 'type-id' }]).mockResolvedValueOnce([{ id: 'layer-id', assessmentTypeId: 'type-id' }]),
      update: jest.fn().mockResolvedValue(undefined),
      softDelete: jest.fn(), save: jest.fn(),
    };
    const service: AssessmentRequestService = Object.assign(
      Object.create(AssessmentRequestService.prototype),
      {
        dataSource: { transaction: (run: (m: typeof manager) => Promise<void>) => run(manager) },
        actionRepository: { findAll: jest.fn().mockResolvedValue([{ name: action, process: { name: ProcessEnum.AssessmentRequest } }]) },
        i18nService: { t: (key: string) => key },
        groupMembershipRepository: { getUserTeamMembers: jest.fn().mockResolvedValue([]) },
      },
    );
    const roles = [new Role({ id: 'role-id', name: roleName })];
    return { service, manager, roles };
  }

  it.each(['applicant', 'applicant manager'])('allows %s to change info before acceptance', async (role) => {
    const { service, manager, roles } = setup(RequestStates.Approved, role, ActionEnum.ApprovedModify);
    await service.updateAssessmentRequest('request-id', dto, member, roles);
    expect(manager.update).toHaveBeenCalledWith(AssessmentRequest, { id: 'request-id' }, { info: 'new info' });
  });

  it.each(['ciso', 'STO'])('rejects %s changing info before any write', async (role) => {
    const { service, manager, roles } = setup(RequestStates.Approved, role, ActionEnum.ApprovedModify);
    await expect(service.updateAssessmentRequest('request-id', dto, member, roles)).rejects.toBeInstanceOf(ForbiddenException);
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.softDelete).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('allows CISO to submit other fields with info omitted', async () => {
    const { service, manager, roles } = setup(RequestStates.Approved, 'ciso', ActionEnum.ApprovedModify);
    await service.updateAssessmentRequest('request-id', { assessmentTypeIds: dto.assessmentTypeIds }, member, roles);
    expect(manager.find).toHaveBeenCalled();
    expect(manager.update).not.toHaveBeenCalled();
  });

  const assetDto = {
    assessmentTypeIds: ['type-id'], assetReferenceId: 'asset-reference',
    assetToAuditBaseline: '2.0',
  };
  function mockAsset(manager: ReturnType<typeof setup>['manager'], leadId = member.id) {
    manager.findOne.mockResolvedValueOnce({ id: 'version-id', baseline: '2.0', assetType: { isArchived: false } });
    manager.find.mockReset()
      .mockResolvedValueOnce([
        new GroupMembership({ groupId: 'new-group', userId: member.id, isMember: true }),
        new GroupMembership({ groupId: 'new-group', userId: leadId, isLead: true }),
      ])
      .mockResolvedValueOnce([{ id: 'type-id' }])
      .mockResolvedValueOnce([{ id: 'layer-id', assessmentTypeId: 'type-id' }]);
  }

  it.each<[RequestStates, ActionEnum]>([
    [RequestStates.Draft, ActionEnum.DraftModify],
    [RequestStates.Submitted, ActionEnum.SubmittedModify],
    [RequestStates.Approved, ActionEnum.ApprovedModify],
  ])('allows both applicant roles to update asset and baseline in %s', async (state, action) => {
    for (const role of ['applicant', 'applicant manager']) {
      const { service, manager, roles } = setup(state, role, action);
      mockAsset(manager);
      await service.updateAssessmentRequest('request-id', assetDto, member, roles);
      expect(manager.findOne).toHaveBeenCalledWith(AssetToAudit, {
        where: { referenceId: 'asset-reference', baseline: '2.0' }, relations: { assetType: true },
      });
      expect(manager.find).toHaveBeenCalledWith(GroupMembership, {
        where: { group: { assetId: 'version-id', archived: false } }, order: { id: 'ASC' },
      });
      expect(manager.update).toHaveBeenCalledWith(AssessmentRequest, { id: 'request-id' }, {
        asset: { id: 'version-id' }, assetToAuditBaseline: '2.0', groupId: 'new-group', applicantManagerId: member.id,
      });
    }
  });

  it('reassigns the destination manager before approval', async () => {
    const { service, manager, roles } = setup(RequestStates.Submitted, 'applicant', ActionEnum.SubmittedModify);
    mockAsset(manager, 'new-manager');
    await service.updateAssessmentRequest('request-id', assetDto, member, roles);
    expect(manager.update).toHaveBeenCalledWith(AssessmentRequest, { id: 'request-id' }, {
      asset: { id: 'version-id' }, assetToAuditBaseline: '2.0', groupId: 'new-group', applicantManagerId: 'new-manager',
    });
  });

  it('rejects a new manager in approved state without writing', async () => {
    const { service, manager, roles } = setup(RequestStates.Approved, 'applicant', ActionEnum.ApprovedModify);
    mockAsset(manager, 'new-manager');
    await expect(service.updateAssessmentRequest('request-id', assetDto, member, roles)).rejects.toBeInstanceOf(ForbiddenException);
    expect(manager.update).not.toHaveBeenCalled();
  });

  it.each(['ciso', 'STO'])('forbids asset changes by %s', async (role) => {
    const { service, manager, roles } = setup(RequestStates.Approved, role, ActionEnum.ApprovedModify);
    await expect(service.updateAssessmentRequest('request-id', assetDto, member, roles)).rejects.toBeInstanceOf(ForbiddenException);
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('rejects an asset update after acceptance', async () => {
    const { service, manager, roles } = setup(RequestStates.Accepted, 'applicant', ActionEnum.ApprovedModify);
    await expect(service.updateAssessmentRequest('request-id', assetDto, member, roles)).rejects.toBeInstanceOf(ForbiddenException);
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('requires both asset reference and baseline', async () => {
    const { service, manager, roles } = setup(RequestStates.Approved, 'applicant', ActionEnum.ApprovedModify);
    await expect(service.updateAssessmentRequest('request-id', { assessmentTypeIds: ['type-id'], assetReferenceId: 'asset-reference' }, member, roles)).rejects.toBeInstanceOf(BadRequestException);
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('rejects unknown asset-version pairs', async () => {
    const { service, manager, roles } = setup(RequestStates.Approved, 'applicant', ActionEnum.ApprovedModify);
    manager.findOne.mockResolvedValueOnce(null);
    await expect(service.updateAssessmentRequest('request-id', assetDto, member, roles)).rejects.toBeInstanceOf(BadRequestException);
    expect(manager.update).not.toHaveBeenCalled();
  });

  it.each<[RequestStates, ActionEnum, boolean]>([
    [RequestStates.Accepted, ActionEnum.ApprovedModify, true],
    [RequestStates.Approved, ActionEnum.DraftModify, true],
    [RequestStates.Approved, ActionEnum.ApprovedModify, false],
  ])('denies edits with state=%s, action=%s, scope=%s', async (state, action, scope) => {
    const { service, manager, roles } = setup(state, 'applicant', action, scope);
    await expect(service.updateAssessmentRequest('request-id', dto, member, roles)).rejects.toBeInstanceOf(ForbiddenException);
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.softDelete).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });
});
