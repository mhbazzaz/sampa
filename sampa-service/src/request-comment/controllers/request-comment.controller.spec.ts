import { ForbiddenException } from '@nestjs/common';
import { ActionRepository } from 'src/action/repositories/action.repository';
import { AssessmentRequestRepository } from 'src/assessment/repositories/assessment-request.repository';
import { Member } from 'src/member/entities/member.entity';
import { Role } from 'src/role/entities/role.entity';
import { RequestCommentService } from '../services/request-comment.service';
import { RequestCommentController } from './request-comment.controller';

describe('RequestCommentController read access', () => {
  const member = { id: 'member-1' } as Member;
  const findAllPagination = jest.fn();
  const findAccessibleRequest = jest.fn();
  const findAll = jest.fn();
  let controller: RequestCommentController;

  beforeEach(() => {
    jest.resetAllMocks();
    findAll.mockResolvedValue([]);
    findAllPagination.mockResolvedValue([[{ comment: 'Review comment' }], 1]);
    controller = new RequestCommentController(
      { findAllPagination } as unknown as RequestCommentService,
      { getRequestWhetherUserCanReadItOrItIsUsers: findAccessibleRequest } as unknown as AssessmentRequestRepository,
      { findAll } as unknown as ActionRepository,
    );
  });

  it.each(['applicant', 'applicant manager'])('returns comments for an accessible request (%s)', async (name) => {
    const roles = [{ id: 'role-1', name }] as Role[];
    findAccessibleRequest.mockResolvedValue({ id: 'request-1' });
    const result = await controller.findAll({ skip: 0, take: 10 }, 'request-1', member, roles);
    expect(result.data.count).toBe(1);
    expect(findAllPagination).toHaveBeenCalledWith(0, 10, 'request-1');
    expect(findAccessibleRequest).toHaveBeenCalledWith('request-1', member, roles, [], ['assessmentLayers.assessmentTeams']);
  });

  it('does not expose comments on an inaccessible request', async () => {
    findAccessibleRequest.mockResolvedValue(null);
    await expect(controller.findAll({ skip: 0, take: 10 }, 'request-2', member, [{ id: 'role-1', name: 'applicant' } as Role])).rejects.toBeInstanceOf(ForbiddenException);
    expect(findAllPagination).not.toHaveBeenCalled();
  });
});
