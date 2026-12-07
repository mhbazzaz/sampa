import { NotFoundException } from '@nestjs/common';
import { Action } from 'src/action/entities/action.entity';
import { LayerStates, RequestStates } from 'src/common/enums';
import { ActionEnum } from 'src/common/enums/action.enum';
import { ProcessEnum } from 'src/common/enums/process.enum';
import { StateType } from 'src/common/types';
import { Process } from 'src/process/entities/process.entity';
import { StateTransition } from 'src/state-transition/entities/state-transition.entity';
import { State } from 'src/states/entities/state.entity';
import { DataSource } from 'typeorm';

const stateTransitions: {
  process: ProcessEnum;
  currentState: StateType;
  nextState: StateType;
  action: string;
}[] = [
  // Assessment Request Process Transitions
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Initiated,
    nextState: RequestStates.Draft,
    action: ActionEnum.InitiatedSave,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Initiated,
    nextState: RequestStates.Submitted,
    action: ActionEnum.InitiatedRegister,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Draft,
    nextState: RequestStates.Submitted,
    action: ActionEnum.DraftRegister,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Draft,
    nextState: RequestStates.Draft, // self-loop
    action: ActionEnum.DraftModify,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Submitted,
    nextState: RequestStates.Approved,
    action: ActionEnum.SubmittedApprove,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Submitted,
    nextState: RequestStates.Draft,
    action: ActionEnum.SubmittedDecline,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Submitted,
    nextState: RequestStates.Submitted, // self-loop
    action: ActionEnum.SubmittedModify,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Approved,
    nextState: RequestStates.Accepted,
    action: ActionEnum.ApprovedAccept,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Approved,
    nextState: RequestStates.Submitted,
    action: ActionEnum.ApprovedDisapprove,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Approved,
    nextState: RequestStates.Approved, // self-loop
    action: ActionEnum.ApprovedModify,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Accepted,
    nextState: RequestStates.GroupReady,
    action: ActionEnum.AcceptedArrangeTeam,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Accepted,
    nextState: RequestStates.Approved,
    action: ActionEnum.AcceptedReconsider,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.GroupReady,
    nextState: RequestStates.UnderAnalysis,
    action: ActionEnum.GroupReadyFinalizeSpecs,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.UnderAnalysis,
    nextState: RequestStates.StatusReported,
    action: ActionEnum.UnderAnalysisWrapUp,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.StatusReported,
    nextState: RequestStates.Closed,
    action: ActionEnum.StatusReportedFinalize,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.StatusReported,
    nextState: RequestStates.UnderAnalysis,
    action: ActionEnum.StatusReportedNeedChanges,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Closed,
    nextState: RequestStates.StatusReported,
    action: ActionEnum.ClosedReopen,
  },

  // Cancel transitions — CISO/STO can cancel from any active state after Accepted
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Accepted,
    nextState: RequestStates.Cancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.GroupReady,
    nextState: RequestStates.Cancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.Onboarding,
    nextState: RequestStates.Cancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentRequest,
    currentState: RequestStates.UnderAnalysis,
    nextState: RequestStates.Cancelled,
    action: ActionEnum.CancelRequest,
  },
  // {
  //   process: ProcessEnum.AssessmentRequest,
  //   currentState: RequestStates.StatusReported,
  //   nextState: RequestStates.Cancelled,
  //   action: ActionEnum.CancelRequest,
  // },

  // Assessment Layer Process Transitions
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Initiated,
    nextState: LayerStates.Approved,
    action: ActionEnum.InitiatedRegister,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Approved,
    nextState: LayerStates.SAM_Assigned,
    action: ActionEnum.ApprovedAssignSAM,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Approved,
    nextState: LayerStates.SAM_Assigned,
    action: ActionEnum.SAMAssignedAssignSAM,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.SAM_Assigned,
    nextState: LayerStates.SAM_Assigned,
    action: ActionEnum.ApprovedAssignSAM,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.SAM_Assigned,
    nextState: LayerStates.SAM_Assigned, // self-loop
    action: ActionEnum.SAMAssignedAssignSAM,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.SAM_Assigned,
    nextState: LayerStates.Supervised,
    action: ActionEnum.SAMAssignedAddSupervise,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Supervised,
    nextState: LayerStates.Supervised,
    action: ActionEnum.SupervisedAssignSupervisor,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Supervised,
    nextState: LayerStates.GroupReady,
    action: ActionEnum.SupervisedAssignOwnTeamAuditors,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Supervised,
    nextState: LayerStates.GroupReady,
    action: ActionEnum.SupervisedAssignAllTeamsAuditors,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.GroupReady,
    nextState: LayerStates.GroupReady,
    action: ActionEnum.GroupReadyAssignAuditor,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Onboarding,
    nextState: LayerStates.PendingLayerTestcases,
    action: ActionEnum.OnboardingFinalizeSpecs,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerReEvaluationRequested,
    nextState: LayerStates.LayerAssessmentCompleted,
    action: ActionEnum.PendingLayerTestcasesSubmit,
  },
  // {
  //   process: ProcessEnum.AssessmentLayer,
  //   currentState: 'groupReady',
  //   nextState: 'onboarding',
  //   action: ActionEnum.GroupReadyReferApplicant,
  // },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.PendingLayerTestcases,
    nextState: LayerStates.PendingLayerTestcases,
    action: ActionEnum.OnboardingFinalizeSpecs,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.PendingLayerTestcases,
    nextState: LayerStates.LayerAssessmentCompleted,
    action: ActionEnum.PendingLayerTestcasesSubmit,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentCompleted,
    nextState: LayerStates.LayerAssessmentReviewBySAM,
    action: ActionEnum.LayerAssessmentCompletedAccept,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentReviewBySAM,
    nextState: LayerStates.LayerAssessmentReviewBySAMDone,
    action: ActionEnum.LayerAssessmentReviewAcceptBySAM,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentReviewBySAM,
    nextState: LayerStates.LayerAssessmentCompleted,
    action: ActionEnum.LayerAssessmentReviewNeedModificationsBySAM,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentCompleted,
    nextState: LayerStates.PendingLayerTestcases,
    action: ActionEnum.LayerAssessmentCompletedFeedback,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentReviewBySAMDone,
    nextState: LayerStates.LayerAssessmentFinalReview,
    action: ActionEnum.LayerAssessmentFinalReview,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentFinalReview,
    nextState: LayerStates.LayerReportIssued,
    action: ActionEnum.LayerAssessmentReviewAccept,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentFinalReview,
    nextState: LayerStates.LayerAssessmentFulfilled,
    action: ActionEnum.LayerAssessmentReviewFinish,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentFinalReview,
    nextState: LayerStates.LayerAssessmentReviewBySAM,
    action: ActionEnum.LayerAssessmentReviewNeedModifications,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentReviewBySAMDone,
    nextState: LayerStates.LayerAssessmentReviewBySAM,
    action: ActionEnum.LayerAssessmentReviewNeedModifications,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentReviewBySAMDone,
    nextState: LayerStates.LayerAssessmentFulfilled,
    action: ActionEnum.LayerAssessmentReviewFinish,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentFulfilled,
    nextState: LayerStates.LayerAssessmentReviewBySAMDone,
    action: ActionEnum.LayerAssessmentFulfilledReinstate,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentFulfilled,
    nextState: LayerStates.LayerClosure,
    action: ActionEnum.LayerAssessmentFulfilledClose,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerReportIssued,
    nextState: LayerStates.RemediateLayerVulnerabilities,
    action: ActionEnum.LayerReportIssuedRefer,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentFinalReview,
    nextState: LayerStates.LayerAssessmentReviewBySAMDone,
    action: ActionEnum.LayerReportIssuedRemark,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.RemediateLayerVulnerabilities,
    nextState: LayerStates.ReviewLayerRemediates,
    action: ActionEnum.RemediateLayerVulnerabilitiesFinalize,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.RemediateLayerVulnerabilities,
    nextState: LayerStates.LayerReportIssued,
    action: ActionEnum.RemediateLayerVulnerabilitiesDecline,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.ReviewLayerRemediates,
    nextState: LayerStates.LayerReEvaluationRequested,
    action: ActionEnum.ReviewLayerRemediatesApprove,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.ReviewLayerRemediates,
    nextState: LayerStates.RemediateLayerVulnerabilities,
    action: ActionEnum.ReviewLayerRemediatesReject,
  },

  // Layer cancel transitions — fired atomically when CISO/STO cancels the request
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Initiated,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Approved,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.SAM_Assigned,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Supervised,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.GroupReady,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.Onboarding,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.PendingLayerTestcases,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentCompleted,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentReviewBySAM,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentReviewBySAMDone,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerAssessmentFinalReview,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerReportIssued,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.RemediateLayerVulnerabilities,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.ReviewLayerRemediates,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  {
    process: ProcessEnum.AssessmentLayer,
    currentState: LayerStates.LayerReEvaluationRequested,
    nextState: LayerStates.LayerCancelled,
    action: ActionEnum.CancelRequest,
  },
  // {
  //   process: ProcessEnum.AssessmentLayer,
  //   currentState: LayerStates.LayerAssessmentFulfilled,
  //   nextState: LayerStates.LayerCancelled,
  //   action: ActionEnum.CancelRequest,
  // },
];

export const stateTransitionSeeder = async (datasource: DataSource) => {
  const oldStateTransitions = await datasource
    .getRepository(StateTransition)
    .find({
      relations: {
        action: true,
        currentState: true,
        nextState: true,
        process: true,
      },
    });
  for (let i = 0; i < oldStateTransitions.length; i++) {
    const element = oldStateTransitions[i];
    const fi = stateTransitions.findIndex(
      (stateTransition) =>
        stateTransition.action === element.action?.name &&
        stateTransition.currentState === element.currentState?.name &&
        stateTransition.nextState === element.nextState?.name &&
        stateTransition.process === element.process?.name,
    );
    if (fi === -1) {
      try {
        await datasource.getRepository(StateTransition).remove(element);
      } catch (error) {
        console.log("couldn't delete", error);
      }
    }
  }
  for (let i = 0; i < stateTransitions.length; i++) {
    const element = stateTransitions[i];
    const currentState = await datasource.getRepository(State).findOne({
      where: {
        name: element.currentState,
        process: { name: element.process },
      },
    });
    if (!currentState) {
      console.log(element.currentState, element.process);
      throw new NotFoundException('currentState');
    }

    const nextState = await datasource.getRepository(State).findOne({
      where: { name: element.nextState, process: { name: element.process } },
    });
    if (!nextState) {
      console.log(element.nextState, element.process);
      throw new NotFoundException('nextState');
    }

    const process = await datasource
      .getRepository(Process)
      .findOne({ where: { name: element.process } });
    if (!process) {
      console.log(element.process);
      throw new NotFoundException('process');
    }

    const action = await datasource
      .getRepository(Action)
      .findOne({ where: { name: element.action, processId: process.id } });
    if (!action) {
      console.log(element.action);
      throw new NotFoundException(`${action} | ${element.action}`);
    }

    const record = await datasource.getRepository(StateTransition).findOne({
      where: {
        currentStateId: currentState.id,
        nextStateId: nextState.id,
        processId: process.id,
        actionId: action.id,
      },
    });

    if (record) {
      continue;
    }

    const stateTransition = new StateTransition({});
    stateTransition.currentStateId = currentState.id;
    stateTransition.nextStateId = nextState.id;
    stateTransition.processId = process.id;
    stateTransition.actionId = action.id;
    datasource.getRepository(StateTransition).save(stateTransition);
  }

  return true;
};
