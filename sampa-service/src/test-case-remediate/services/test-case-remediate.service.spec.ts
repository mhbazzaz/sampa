import { BadRequestException } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { ActionLogBufferService } from 'src/action-log/services/action-log-buffer.service';
import { ContentStatus } from 'src/common/enums/test-case-content-status.enum';
import { TestCaseRemediateApproachEnum } from 'src/common/enums/test-case-remediate-approach.enum';
import { Member } from 'src/member/entities/member.entity';
import { TestcaseContentRepository } from 'src/test-case/repositories/test-case-content.repository';
import { TestcaseRemediateRepository } from '../repositories/test-case-remediate.repository';
import { TestcaseRemediateService } from './test-case-remediate.service';

describe('TestcaseRemediateService status restriction', () => {
  const member = { id: 'member-1' } as Member;
  const dto = {
    testcaseContentId: 'content-1',
    approach: TestCaseRemediateApproachEnum.Mitigate,
    solution: 'Fix the issue',
    reason: '',
    dueDate: new Date('2027-01-01'),
  };
  const migrationDto = { ...dto, dueDate: '1/1/2027', memberId: member.id };
  const save = jest.fn();
  const findOne = jest.fn();
  const addChange = jest.fn();
  let service: TestcaseRemediateService;

  beforeEach(() => {
    jest.resetAllMocks();
    save.mockResolvedValue({ id: 'remediation-1' });
    service = new TestcaseRemediateService(
      { save } as unknown as TestcaseRemediateRepository,
      { findOne } as unknown as TestcaseContentRepository,
      { t: (key: string) => key } as unknown as I18nService,
      { addChange } as unknown as ActionLogBufferService,
    );
  });

  it.each([ContentStatus.Failed, ContentStatus.NotPerforming])(
    'allows creation and migration for %s',
    async (status) => {
      findOne.mockResolvedValue({ status });
      await expect(service.create(member, dto)).resolves.toBeDefined();
      await expect(service.createForDataMigration(migrationDto)).resolves.toBeDefined();
      expect(save).toHaveBeenCalledTimes(2);
    },
  );

  it.each([ContentStatus.Accepted, ContentStatus.NotApplicable, null, undefined])(
    'rejects creation and migration for %s',
    async (status) => {
      findOne.mockResolvedValue({ status });
      await expect(service.create(member, dto)).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.createForDataMigration(migrationDto)).rejects.toBeInstanceOf(BadRequestException);
      expect(save).not.toHaveBeenCalled();
      expect(addChange).not.toHaveBeenCalled();
    },
  );
});
