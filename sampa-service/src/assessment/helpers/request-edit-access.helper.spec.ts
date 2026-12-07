import { ActionEnum } from 'src/common/enums/action.enum';
import { RequestStates } from 'src/common/enums/request-states.enum';
import { getRequestEditAccess, requestModifyAction } from './request-edit-access.helper';

const editable = { canEditRequestFields: true, canEditRequestInfo: true, canEditRequestAsset: true };
const readOnly = { canEditRequestFields: false, canEditRequestInfo: false, canEditRequestAsset: false };
const reviewer = { canEditRequestFields: true, canEditRequestInfo: false, canEditRequestAsset: false };
const access = (state: string, roleNames: string[], hasModifyAction = true, hasApplicantScope = true) =>
  getRequestEditAccess({ state, roleNames, hasModifyAction, hasApplicantScope });

describe('request information edit permissions', () => {
  it.each([
    [RequestStates.Draft, ActionEnum.DraftModify],
    [RequestStates.Submitted, ActionEnum.SubmittedModify],
    [RequestStates.Approved, ActionEnum.ApprovedModify],
  ])('uses the exact modify action for %s', (state, action) => {
    expect(requestModifyAction(state)).toBe(action);
    expect(access(state, ['applicant'])).toEqual(editable);
    expect(access(state, ['applicant manager'])).toEqual(editable);
    expect(access(state, ['applicant'], false)).toEqual(readOnly);
    expect(access(state, ['applicant manager'], true, false)).toEqual(readOnly);
  });

  it.each(['ciso', 'STO'])('locks requestInfo for %s in approved state', (role) => {
    expect(access(RequestStates.Approved, [role], true, false)).toEqual(reviewer);
    expect(access(RequestStates.Approved, [role, 'applicant'])).toEqual(reviewer);
    expect(access(RequestStates.Approved, [role], false)).toEqual(readOnly);
    expect(access(RequestStates.Submitted, [role])).toEqual(readOnly);
    expect(access(RequestStates.Draft, [role])).toEqual(readOnly);
  });

  it.each(Object.values(RequestStates).filter((state) => !requestModifyAction(state)))('locks all fields in %s', (state) => {
    for (const role of ['applicant', 'applicant manager', 'ciso', 'STO']) {
      expect(access(state, [role])).toEqual(readOnly);
    }
  });

  it('denies unknown roles and unknown states', () => {
    expect(access(RequestStates.Approved, ['ava auditor'])).toEqual(readOnly);
    expect(access('unknown', ['applicant'])).toEqual(readOnly);
  });
});
