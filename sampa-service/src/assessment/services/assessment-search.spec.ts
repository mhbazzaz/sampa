import { ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { RequestStates } from 'src/common/enums';
import { Member } from 'src/member/entities/member.entity';
import { In, Not } from 'typeorm';
import { GetAssetsSearchDto } from '../dto/input/get-assets-search.dto';
import { AssessmentRequestService } from './assessment-request.service';

describe('Assessment search', () => {
  const member = new Member({ id: 'applicant-id' });
  const findOne = jest.fn();
  const service: AssessmentRequestService = Object.assign(
    Object.create(AssessmentRequestService.prototype),
    { assessmentRequestRepository: { findOne } },
  );
  const query = {
    assetReference: 'asset-reference',
    assetToAuditBaseline: '1.0',
    onlyActiveRequests: true,
  };

  beforeEach(() => {
    findOne.mockReset();
  });

  it('scopes active requests to the applicant, asset and baseline', async () => {
    const request = { id: 'request-id', requestNumber: 'REQ-1' };
    findOne.mockResolvedValue(request);

    await expect(service.assessmentSearch(query, [], member)).resolves.toBe(
      request,
    );
    expect(findOne).toHaveBeenCalledWith({
      where: {
        applicantId: member.id,
        asset: { referenceId: query.assetReference },
        assetToAuditBaseline: query.assetToAuditBaseline,
        state: {
          name: Not(In([RequestStates.Closed, RequestStates.Cancelled])),
        },
      },
      order: { createdAt: 'DESC', id: 'DESC' },
    });
  });

  it('preserves the single-result or null response and optional filters', async () => {
    findOne.mockResolvedValue(null);

    await expect(
      service.assessmentSearch(
        { assetReference: query.assetReference, onlyActiveRequests: false },
        [],
        member,
      ),
    ).resolves.toBeNull();
    expect(findOne).toHaveBeenCalledWith({
      where: {
        applicantId: member.id,
        asset: { referenceId: query.assetReference },
      },
      order: { createdAt: 'DESC', id: 'DESC' },
    });
  });

  it('never searches without an authenticated applicant ID', async () => {
    await expect(
      service.assessmentSearch(query, [], new Member({})),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(findOne).not.toHaveBeenCalled();
  });
});

describe('GetAssetsSearchDto', () => {
  it.each([
    ['true', true],
    ['false', false],
  ])('parses onlyActiveRequests=%s correctly', (value, expected) => {
    const dto = plainToInstance(GetAssetsSearchDto, {
      assetReference: 'asset-reference',
      assetToAuditBaseline: '1.0',
      onlyActiveRequests: value,
    });

    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.onlyActiveRequests).toBe(expected);
  });

  it('rejects invalid boolean values', () => {
    const dto = plainToInstance(GetAssetsSearchDto, {
      assetReference: 'asset-reference',
      onlyActiveRequests: 'invalid',
    });

    expect(validateSync(dto).map((error) => error.property)).toContain(
      'onlyActiveRequests',
    );
  });

  it('rejects a missing asset reference', () => {
    const dto = plainToInstance(GetAssetsSearchDto, {});

    expect(validateSync(dto).map((error) => error.property)).toContain(
      'assetReference',
    );
  });
});
