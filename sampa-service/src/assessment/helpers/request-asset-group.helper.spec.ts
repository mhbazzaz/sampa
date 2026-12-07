import { GroupMembership } from 'src/group-membership/entities/group-membership.entity';
import { selectRequestAssetLead } from './request-asset-group.helper';

const membership = (groupId: string, userId: string, isLead = false, isMember = true) =>
  new GroupMembership({ groupId, userId, isLead, isMember });
const input = {
  actorId: 'actor', actorIsManager: false, applicantId: 'applicant',
  currentGroupId: 'old', currentManagerId: 'old-lead', approved: false,
};
const group = [membership('new', 'actor'), membership('new', 'applicant'),
  membership('new', 'new-lead', true, false)];

describe('replacement asset applicant team', () => {
  it('finds the lead of an eligible destination group', () => {
    expect(selectRequestAssetLead(group, input)?.userId).toBe('new-lead');
  });
  it('rejects an asset outside the actor scope', () => {
    expect(selectRequestAssetLead(group.slice(1), input)).toBeUndefined();
  });
  it('does not move the original applicant into a group they do not belong to', () => {
    expect(selectRequestAssetLead([group[0], group[2]], input)).toBeUndefined();
  });
  it('accepts a lead-only actor only as applicant manager', () => {
    const members = [membership('new', 'actor', true, false), group[1]];
    expect(selectRequestAssetLead(members, input)).toBeUndefined();
    expect(selectRequestAssetLead(members, { ...input, actorIsManager: true })?.userId).toBe('actor');
  });
  it('does not transfer an approved request to a different manager', () => {
    expect(selectRequestAssetLead(group, { ...input, approved: true })).toBeUndefined();
    const members = [...group, membership('new', 'old-lead', true, false)];
    expect(selectRequestAssetLead(members, { ...input, approved: true })?.userId).toBe('old-lead');
  });
  it('prefers the existing group and manager when both are eligible', () => {
    const members = [...group, membership('old', 'actor'), membership('old', 'applicant'),
      membership('old', 'old-lead', true, false)];
    expect(selectRequestAssetLead(members, input)?.groupId).toBe('old');
  });
  it('rejects a group without a lead', () => {
    expect(selectRequestAssetLead(group.slice(0, 2), input)).toBeUndefined();
  });
});
