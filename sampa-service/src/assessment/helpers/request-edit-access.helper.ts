import { RequestStates } from 'src/common/enums/request-states.enum';
import { ActionEnum } from 'src/common/enums/action.enum';

export function requestModifyAction(state: string | undefined) {
  switch (state) {
    case RequestStates.Draft:
      return ActionEnum.DraftModify;
    case RequestStates.Submitted:
      return ActionEnum.SubmittedModify;
    case RequestStates.Approved:
      return ActionEnum.ApprovedModify;
    default:
      return undefined;
  }
}

export function getRequestEditAccess(input: {
  state: string | undefined;
  roleNames: readonly string[];
  hasModifyAction: boolean;
  hasApplicantScope: boolean;
}) {
  const roles = input.roleNames.map((name) => name.toLowerCase());
  const applicant =
    roles.includes('applicant') || roles.includes('applicant manager');
  const reviewer = roles.includes('ciso') || roles.includes('sto');
  const approvedReviewer = input.state === RequestStates.Approved && reviewer;
  const canEditRequestFields =
    !!requestModifyAction(input.state) &&
    input.hasModifyAction &&
    ((applicant && input.hasApplicantScope) || approvedReviewer);

  const canEditApplicantFields =
    canEditRequestFields && applicant && input.hasApplicantScope && !approvedReviewer;

  return {
    canEditRequestFields,
    canEditRequestInfo: canEditApplicantFields,
    canEditRequestAsset: canEditApplicantFields,
  };
}
