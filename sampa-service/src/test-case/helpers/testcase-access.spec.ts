import { LayerStates } from 'src/common/enums/layer-states.enum';
import { Role } from 'src/role/entities/role.entity';
import { DataSource } from 'typeorm';
import { TestcaseContent } from '../entities/testcase-content.entity';
import {
  editableTestcaseStates,
  filterTestcaseContents,
  submittedTestcaseStates,
  visibleTestcaseLayersQuery,
} from './testcase-access';

describe('test-case visibility policy', () => {
  const queryFor = (names: string[], editable = false, submitted = false) => {
    const builder = {
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
    };
    const source = {
      getRepository: () => ({ createQueryBuilder: () => builder }),
    } as unknown as DataSource;
    visibleTestcaseLayersQuery(
      source,
      'member-1',
      names.map((name) => ({ name }) as Role),
      editable,
      submitted,
    );
    return builder.where.mock.calls[0];
  };

  it('opens for the auditor at pendingLayerTestcases, not before', () => {
    expect(editableTestcaseStates).toEqual([
      LayerStates.PendingLayerTestcases,
      LayerStates.LayerReEvaluationRequested,
    ]);
    for (const state of [
      LayerStates.Initiated,
      LayerStates.Onboarding,
      LayerStates.PendingLayerTestcases,
      LayerStates.LayerReEvaluationRequested,
      LayerStates.LayerCancelled,
    ]) {
      expect(submittedTestcaseStates).not.toContain(state);
    }
    expect(submittedTestcaseStates).toContain(
      LayerStates.LayerAssessmentCompleted,
    );
    expect(submittedTestcaseStates).toContain(LayerStates.LayerClosure);
  });

  it('requires the matching assigned auditor role for edits, even with a global read role', () => {
    const [condition, parameters] = queryFor(['ava auditor', 'ciso'], true);
    expect(condition).toContain('editableTestcaseStates');
    expect(condition).not.toContain('submittedTestcaseStates');
    expect(condition).toContain("|| ' auditor'");
    expect(condition).toContain('team."memberId" = :testcaseMemberId');
    expect(parameters.testcaseRoleNames).toEqual(['ava auditor', 'ciso']);
  });

  it('does not publish editable states in request scope', () => {
    const [condition] = queryFor(['applicant', 'ava auditor'], false, true);
    expect(condition).toContain('submittedTestcaseStates');
    expect(condition).not.toContain('editableTestcaseStates');
    expect(condition).toContain('"visibleRequest"."applicantId"');
  });

  it('scopes SAM access to a SAM assignment on the same request', () => {
    const [condition] = queryFor(['ava SAM']);
    expect(condition).toContain(
      'sam_layer."assessmentRequestId" = "visibleLayer"."assessmentRequestId"',
    );
    expect(condition).toContain('team."isSAM" = true');
    expect(condition).toContain("sam_type.name || ' SAM'");
  });

  it('fails closed for a member without roles', () => {
    expect(queryFor([])).toEqual(['1 = 0']);
  });

  it('filters embedded contents by the actual testcase group type and excludes missing relations', () => {
    const make = (assessmentTypeId: string) =>
      ({
        testcaseItem: { testcaseGroup: { assessmentTypeId } },
      }) as TestcaseContent;
    const allowed = make('ava');
    expect(
      filterTestcaseContents(
        [allowed, make('soc'), {} as TestcaseContent],
        ['ava'],
      ),
    ).toEqual([allowed]);
    expect(filterTestcaseContents([allowed], [])).toEqual([]);
  });
});
