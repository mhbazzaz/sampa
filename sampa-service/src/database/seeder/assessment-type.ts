import { AssessmentType } from 'src/assessment/entities/assessment-type.entity';
import { DataSource } from 'typeorm';

const assessmentTypes = [
  {
    // id: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    name: 'ava',
    description: 'برنامه کاربردی',
  },
  {
    // id: '139db555-41cb-4001-93ac-8f853699ab24',
    name: 'sca',
    description: 'سیستم و سرویس',
  },
  {
    // id: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    name: 'csa',
    description: 'احراز هویت رمزنگاری',
  },
  {
    // id: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    name: 'soc',
    description: 'عملیات امنیت',
  },
  {
    // id: 'e207dca3-8984-4454-a416-4a61fc52ee94',
    name: 'bcm',
    description: 'تداوم کسب و کار',
  },
];

export const AssessmentTypeSeeder = async (datasource: DataSource) => {
  const oldAssessmentType = await datasource
    .getRepository(AssessmentType)
    .find();
  for (let i = 0; i < oldAssessmentType.length; i++) {
    const element = oldAssessmentType[i];
    const fi = assessmentTypes.findIndex(
      (assessmentType) =>
        assessmentType.name === element.name &&
        assessmentType.description === element.description,
    );

    if (fi === -1) {
      try {
        await datasource.getRepository(AssessmentType).remove(element);
      } catch (error) {
        console.log('could not delete', error);
      }
    }
  }

  for (let i = 0; i < assessmentTypes.length; i++) {
    const element = assessmentTypes[i];

    const record = await datasource.getRepository(AssessmentType).findOne({
      where: {
        name: element.name,
        description: element.description,
      },
    });
    if (record) {
      continue;
    }

    await datasource.getRepository(AssessmentType).save(element);
  }

  return true;
};

// import { AssessmentType } from 'src/assessment/entities/assessment-type.entity';
// import { DataSource } from 'typeorm';

// const assessmentTypes = [
//   {
//     // id: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
//     name: 'ava',
//     description: 'برنامه کاربردی',
//   },
//   {
//     // id: '139db555-41cb-4001-93ac-8f853699ab24',
//     name: 'sca',
//     description: 'سیستم و سرویس',
//   },
//   {
//     // id: '8822ffd9-6a5c-454e-b256-53c7094b366c',
//     name: 'csa',
//     description: 'احراز هویت رمزنگاری',
//   },
//   {
//     // id: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
//     name: 'soc',
//     description: 'عملیات امنیت',
//   },
//   {
//     // id: 'e207dca3-8984-4454-a416-4a61fc52ee94',
//     name: 'bcm',
//     description: 'تداوم کسب و کار',
//   },
// ];

// export const AssessmentTypeSeeder = async (datasource: DataSource) => {
//   const oldAssessmentType = await datasource
//     .getRepository(AssessmentType)
//     .find();
//   for (let i = 0; i < oldAssessmentType.length; i++) {
//     const element = oldAssessmentType[i];
//     const fi = assessmentTypes.findIndex(
//       (assessmentType) =>
//         assessmentType.name === element.name &&
//         assessmentType.description === element.description,
//     );

//     if (fi === -1) {
//       try {
//         await datasource.getRepository(AssessmentType).remove(element);
//       } catch (error) {
//         console.log('could not delete', error);
//       }
//     }
//   }

//   for (let i = 0; i < assessmentTypes.length; i++) {
//     const element = assessmentTypes[i];

//     const record = await datasource.getRepository(AssessmentType).findOne({
//       where: {
//         name: element.name,
//         description: element.description,
//       },
//     });
//     if (record) {
//       continue;
//     }

//     await datasource.getRepository(AssessmentType).save(element);
//   }

//   return true;
// };
