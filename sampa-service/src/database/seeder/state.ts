import { NotFoundException } from '@nestjs/common';
import { LayerStates, RequestStates } from 'src/common/enums';
import { ProcessEnum } from 'src/common/enums/process.enum';
import { StateSideEnum } from 'src/common/enums/state-side.enum';
import { Process } from 'src/process/entities/process.entity';
import { State } from 'src/states/entities/state.entity';
import { DataSource } from 'typeorm';

export const states: {
  id?: string;
  name: RequestStates | LayerStates;
  nameFa: string;
  processName: ProcessEnum;
  side: StateSideEnum | null;
  order?: number;
}[] = [
  // Assessment Request States
  {
    id: 'b83ee177-0af1-4525-b606-b5c9c5dc2482',
    name: RequestStates.Initiated,
    nameFa: 'ایجاد درخواست',
    processName: ProcessEnum.AssessmentRequest,
    order: 1,
    side: StateSideEnum.Applicant,
  },
  {
    name: RequestStates.Draft,
    nameFa: 'پیش نویس',
    processName: ProcessEnum.AssessmentRequest,
    order: 2,
    side: StateSideEnum.Applicant,
  },
  {
    name: RequestStates.Submitted,
    nameFa: 'ثبت شده',
    processName: ProcessEnum.AssessmentRequest,
    order: 3,
    side: StateSideEnum.Applicant,
  },
  {
    name: RequestStates.Approved,
    nameFa: 'تأیید شده',
    processName: ProcessEnum.AssessmentRequest,
    order: 4,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.Accepted,
    nameFa: 'پذیرفته شده در امنیت',
    processName: ProcessEnum.AssessmentRequest,
    order: 5,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.GroupReady,
    nameFa: 'آمادگی گروه ارزیابی',
    processName: ProcessEnum.AssessmentRequest,
    order: 6,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.Onboarding,
    nameFa: 'جلسه شناخت',
    processName: ProcessEnum.AssessmentRequest,
    order: 7,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.UnderAnalysis,
    nameFa: 'در حال ارزیابی',
    processName: ProcessEnum.AssessmentRequest,
    order: 8,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.StatusReported,
    nameFa: 'جمع بندی نتایج ارزیابی',
    processName: ProcessEnum.AssessmentRequest,
    order: 9,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.Closed,
    nameFa: 'اختتام یافته',
    processName: ProcessEnum.AssessmentRequest,
    order: 10,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.ReportIssued,
    nameFa: 'انتشار گزارش ارزیابی',
    processName: ProcessEnum.AssessmentRequest,
    side: StateSideEnum.Applicant,
  },
  {
    name: RequestStates.Supervised,
    nameFa: 'ناظر تعیین شده',
    processName: ProcessEnum.AssessmentRequest,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.LayerAssessmentCompleted,
    nameFa: 'تکمیل ارزیابی لایه',
    processName: ProcessEnum.AssessmentRequest,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.PendingLayerTestcases,
    nameFa: 'در انتظار تکمیل تست های ارزیابی',
    processName: ProcessEnum.AssessmentRequest,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.RemediateVulnerabilities,
    nameFa: 'رفع آسیب پذیری ها',
    processName: ProcessEnum.AssessmentRequest,
    side: StateSideEnum.Applicant,
  },
  {
    name: RequestStates.ReviewRemediates,
    nameFa: 'بررسی رفع آسیب پذیری ها',
    processName: ProcessEnum.AssessmentRequest,
    side: StateSideEnum.Assessment,
  },
  {
    name: RequestStates.ReEvaluationRequested,
    nameFa: 'درخواست ارزیابی مجدد',
    processName: ProcessEnum.AssessmentRequest,
    side: StateSideEnum.Applicant,
  },
  {
    name: RequestStates.Cancelled,
    nameFa: 'لغو شده',
    processName: ProcessEnum.AssessmentRequest,
    order: 11,
    side: StateSideEnum.Assessment,
  },

  // Assessment Layer States
  {
    name: LayerStates.Initiated,
    id: '300fec67-95ce-4bc3-9bcf-8c3b6c6c3d06',
    nameFa: 'ایجاد لایه',
    processName: ProcessEnum.AssessmentLayer,
    order: 1,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.Approved,
    nameFa: 'تأیید شده',
    processName: ProcessEnum.AssessmentLayer,
    order: 2,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.SAM_Assigned,
    nameFa: 'سرپرست تعیین شده',
    processName: ProcessEnum.AssessmentLayer,
    order: 3,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.Supervised,
    nameFa: 'ناظر تعیین شده',
    processName: ProcessEnum.AssessmentLayer,
    order: 4,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.GroupReady,
    nameFa: 'آمادگی گروه ارزیابی',
    processName: ProcessEnum.AssessmentLayer,
    order: 5,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.Onboarding,
    nameFa: 'جلسه شناخت',
    processName: ProcessEnum.AssessmentLayer,
    order: 6,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.LayerAssessmentCompleted,
    nameFa: 'تکمیل تست های ارزیابی',
    processName: ProcessEnum.AssessmentLayer,
    order: 7,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.LayerAssessmentReviewBySAM,
    nameFa: 'بررسی ارزیابی توسط ناظر',
    processName: ProcessEnum.AssessmentLayer,
    order: 8,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.LayerAssessmentReviewBySAMDone,
    nameFa: 'ارزیابی لایه توسط سرپرست تحقق یافته',
    processName: ProcessEnum.AssessmentLayer,
    order: 9,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.LayerAssessmentFinalReview,
    nameFa: 'ارزیابی نهایی لایه',
    processName: ProcessEnum.AssessmentLayer,
    order: 10,
    side: StateSideEnum.Applicant,
  },
  {
    name: LayerStates.LayerReportIssued,
    nameFa: 'انتشار گزارش لایه ارزیابی',
    processName: ProcessEnum.AssessmentLayer,
    order: 11,
    side: StateSideEnum.Applicant,
  },
  {
    name: LayerStates.RemediateLayerVulnerabilities,
    nameFa: 'بررسی آسیب پذیری های اعلام شده لایه',
    processName: ProcessEnum.AssessmentLayer,
    order: 12,
    side: StateSideEnum.Applicant,
  },
  {
    name: LayerStates.ReviewLayerRemediates,
    nameFa: 'رفع آسیب پذیری های لایه',
    processName: ProcessEnum.AssessmentLayer,
    order: 13,
    side: StateSideEnum.Applicant,
  },
  {
    name: LayerStates.LayerReEvaluationRequested,
    nameFa: 'بررسی رفع آسیب پذیری های لایه',
    processName: ProcessEnum.AssessmentLayer,
    order: 14,
    side: StateSideEnum.Applicant,
  },
  {
    name: LayerStates.LayerAssessmentFulfilled,
    nameFa: 'ارزیابی لایه تحقق یافته',
    processName: ProcessEnum.AssessmentLayer,
    order: 15,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.PendingLayerTestcases,
    nameFa: 'در انتظار تکمیل تست های ارزیابی',
    processName: ProcessEnum.AssessmentLayer,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.LayerClosure,
    nameFa: 'بسته',
    order: 16,
    processName: ProcessEnum.AssessmentLayer,
    side: StateSideEnum.Assessment,
  },
  {
    name: LayerStates.LayerCancelled,
    nameFa: 'لغو شده',
    order: 17,
    processName: ProcessEnum.AssessmentLayer,
    side: StateSideEnum.Assessment,
  },
];

export const StateSeeder = async (datasource: DataSource) => {
  const oldState = await datasource
    .getRepository(State)
    .find({ relations: { process: true } });
  for (let i = 0; i < oldState.length; i++) {
    const element = oldState[i];
    const fi = states.findIndex(
      (state) =>
        state.name === element.name &&
        state.processName === element.process?.name,
    );
    if (fi === -1) {
      try {
        await datasource.getRepository(State).remove(element);
      } catch (error) {
        console.log("couldn't delete", error);
      }
    }
  }
  for (let i = 0; i < states.length; i++) {
    const { processName, ...element } = states[i];

    const process = await datasource
      .getRepository(Process)
      .findOne({ where: { name: processName } });
    if (!process) {
      console.log(processName);
      throw new NotFoundException('process');
    }

    const record = await datasource
      .getRepository(State)
      .findOne({ where: { name: element.name, processId: process.id } });

    if (record) {
      await datasource
        .getRepository(State)
        .update({ name: element.name, processId: process.id }, element);
      continue;
    }
    const state = new State(element);

    await datasource
      .getRepository(State)
      .save({ ...state, processId: process.id });
  }

  return true;
};
