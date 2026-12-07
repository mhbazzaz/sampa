import { ForbiddenException } from '@nestjs/common';
import { AssessmentLayer } from 'src/assessment/entities/assessment-layer.entity';
import { LayerStates } from 'src/common/enums/layer-states.enum';
import { Role } from 'src/role/entities/role.entity';
import { DataSource } from 'typeorm';
import { TestcaseContent } from '../entities/testcase-content.entity';
import { TestcaseItem } from '../entities/testcase-item.entity';

// iterationCount is incremented at final review, not at auditor submission.
// Use explicit states so a new workflow state does not accidentally publish drafts.
export const submittedTestcaseStates = [
  LayerStates.LayerAssessmentCompleted,
  LayerStates.LayerAssessmentReviewBySAM,
  LayerStates.LayerAssessmentReviewBySAMDone,
  LayerStates.LayerAssessmentFinalReview,
  LayerStates.LayerReportIssued,
  LayerStates.RemediateLayerVulnerabilities,
  LayerStates.ReviewLayerRemediates,
  LayerStates.LayerAssessmentFulfilled,
  LayerStates.LayerClosure,
];

export const editableTestcaseStates = [
  LayerStates.PendingLayerTestcases,
  LayerStates.LayerReEvaluationRequested,
];

/**
 * The same row-level policy is used by the board, embedded assessment data,
 * and direct content endpoints. An assessment team assignment alone is not
 * enough: the member must also have the corresponding layer-specific role.
 */
export function visibleTestcaseLayersQuery(
  dataSource: DataSource,
  memberId: string,
  roles: Role[],
  editableOnly = false,
  submittedOnly = false,
) {
  const roleNames = roles.map((role) => role.name);
  const qb = dataSource
    .getRepository(AssessmentLayer)
    .createQueryBuilder('visibleLayer')
    .innerJoin('visibleLayer.state', 'visibleState')
    .innerJoin('visibleLayer.assessmentType', 'visibleType')
    .innerJoin('visibleLayer.assessmentRequest', 'visibleRequest');

  if (!roleNames.length) return qb.where('1 = 0');

  const ownAuditor = `EXISTS (
    SELECT 1 FROM assessment_team team
    WHERE team."assessmentLayerId" = "visibleLayer".id
      AND team."memberId" = :testcaseMemberId AND team."deletedAt" IS NULL
      AND team."isMember" = true AND team."isSAM" = false AND team."isLead" = false
      AND ("visibleType".name || ' auditor') IN (:...testcaseRoleNames)
  )`;
  const ownSupervisor = `EXISTS (
    SELECT 1 FROM assessment_team team
    WHERE team."assessmentLayerId" = "visibleLayer".id
      AND team."memberId" = :testcaseMemberId AND team."deletedAt" IS NULL
      AND team."isLead" = true
      AND ("visibleType".name || ' supervisor') IN (:...testcaseRoleNames)
  )`;
  const assignedSAM = `EXISTS (
    SELECT 1 FROM assessment_team team
    JOIN assessment_layer sam_layer ON sam_layer.id = team."assessmentLayerId"
    JOIN assessment_type sam_type ON sam_type.id = sam_layer."assessmentTypeId"
    WHERE sam_layer."assessmentRequestId" = "visibleLayer"."assessmentRequestId"
      AND team."memberId" = :testcaseMemberId AND team."isSAM" = true
      AND team."deletedAt" IS NULL AND sam_layer."deletedAt" IS NULL
      AND sam_type."deletedAt" IS NULL
      AND (sam_type.name || ' SAM') IN (:...testcaseRoleNames)
  )`;
  // Match the existing request detail team access for external users.
  const applicantTeam = `EXISTS (
    SELECT 1 FROM group_membership mine
    JOIN group_membership teammate ON teammate."groupId" = mine."groupId"
    WHERE mine."userId" = :testcaseMemberId AND mine."isMember" = true
      AND mine."deletedAt" IS NULL AND teammate."deletedAt" IS NULL
      AND teammate."userId" = "visibleRequest"."applicantId"
  )`;

  const submittedReaders = [ownAuditor, ownSupervisor, assignedSAM];
  if (roleNames.includes('ciso') || roleNames.includes('STO')) {
    submittedReaders.push('1 = 1');
  }
  if (roleNames.includes('applicant manager')) {
    submittedReaders.push(
      `("visibleRequest"."applicantManagerId" = :testcaseMemberId OR ${applicantTeam})`,
    );
  }
  if (roleNames.includes('applicant')) {
    submittedReaders.push(
      `("visibleRequest"."applicantId" = :testcaseMemberId OR ${applicantTeam})`,
    );
  }

  const editable = `(visibleState.name IN (:...editableTestcaseStates) AND ${ownAuditor})`;
  const submitted = `(visibleState.name IN (:...submittedTestcaseStates) AND (${submittedReaders.join(' OR ')}))`;
  qb.where(
    editableOnly
      ? editable
      : submittedOnly
        ? submitted
        : `(${editable} OR ${submitted})`,
    {
      editableTestcaseStates,
      submittedTestcaseStates,
      testcaseMemberId: memberId,
      testcaseRoleNames: roleNames,
    },
  );
  return qb;
}

export async function getVisibleTestcaseTypes(
  dataSource: DataSource,
  requestId: string,
  memberId: string,
  roles: Role[],
  editableOnly = false,
  submittedOnly = false,
) {
  const layers = await visibleTestcaseLayersQuery(
    dataSource,
    memberId,
    roles,
    editableOnly,
    submittedOnly,
  )
    .andWhere('visibleLayer.assessmentRequestId = :testcaseRequestId', {
      testcaseRequestId: requestId,
    })
    .getMany();
  return layers.map((layer) => layer.assessmentTypeId);
}

export function filterTestcaseContents(
  contents: TestcaseContent[] | undefined,
  visibleTypes: string[],
) {
  return (contents ?? []).filter((content) => {
    const type = content.testcaseItem?.testcaseGroup?.assessmentTypeId;
    return !!type && visibleTypes.includes(type);
  });
}

/** Apply the layer policy before pagination or returning a content by ID. */
export function visibleTestcaseContentsQuery(
  dataSource: DataSource,
  memberId: string,
  roles: Role[],
  editableOnly = false,
) {
  const layers = visibleTestcaseLayersQuery(
    dataSource,
    memberId,
    roles,
    editableOnly,
  )
    .select('1')
    .andWhere(
      '"visibleLayer"."assessmentRequestId" = "content"."assessmentRequestId"',
    )
    .andWhere(
      '"visibleLayer"."assessmentTypeId" = "contentGroup"."assessmentTypeId"',
    );

  return dataSource
    .getRepository(TestcaseContent)
    .createQueryBuilder('content')
    .innerJoinAndSelect('content.testcaseItem', 'contentItem')
    .innerJoin('contentItem.testcaseGroup', 'contentGroup')
    .leftJoinAndSelect('content.assessmentRequest', 'contentRequest')
    .where(`EXISTS (${layers.getQuery()})`)
    .setParameters(layers.getParameters());
}

export async function requireTestcaseContentAccess(
  dataSource: DataSource,
  contentId: string,
  memberId: string,
  roles: Role[],
  editableOnly = false,
) {
  const content = await visibleTestcaseContentsQuery(
    dataSource,
    memberId,
    roles,
    editableOnly,
  )
    .andWhere('content.id = :contentId', { contentId })
    .getOne();
  if (!content) throw new ForbiddenException();
  return content;
}

export async function requireTestcaseItemEditable(
  dataSource: DataSource,
  requestId: string | undefined,
  itemId: string | undefined,
  memberId: string,
  roles: Role[],
) {
  if (!requestId || !itemId) throw new ForbiddenException();
  const item = await dataSource.getRepository(TestcaseItem).findOne({
    where: { id: itemId },
    relations: { testcaseGroup: true },
  });
  const types = await getVisibleTestcaseTypes(
    dataSource,
    requestId,
    memberId,
    roles,
    true,
  );
  if (
    !item?.testcaseGroup?.assessmentTypeId ||
    !types.includes(item.testcaseGroup.assessmentTypeId)
  ) {
    throw new ForbiddenException();
  }
}
