import type { GroupMembership } from 'src/group-membership/entities/group-membership.entity';

/** Match the creation flow's membership rules, while keeping the original applicant. */
export function selectRequestAssetLead(
  memberships: readonly GroupMembership[],
  input: {
    actorId: string;
    actorIsManager: boolean;
    applicantId: string;
    currentGroupId?: string;
    currentManagerId: string;
    approved: boolean;
  },
): GroupMembership | undefined {
  const actorGroups = new Set(
    memberships.filter((m) => m.userId === input.actorId &&
      (m.isMember || (input.actorIsManager && m.isLead))).map((m) => m.groupId),
  );
  const applicantGroups = new Set(
    memberships.filter((m) => m.userId === input.applicantId &&
      (m.isMember || m.isLead)).map((m) => m.groupId),
  );
  const eligible = memberships.filter((m) => m.isLead && !!m.userId &&
    actorGroups.has(m.groupId) && applicantGroups.has(m.groupId) &&
    (!input.approved || m.userId === input.currentManagerId));
  // Keep the current group/manager when possible; otherwise use a stable choice.
  return eligible.find((m) => m.groupId === input.currentGroupId && m.userId === input.currentManagerId)
    ?? eligible.find((m) => m.userId === input.currentManagerId)
    ?? eligible[0];
}
