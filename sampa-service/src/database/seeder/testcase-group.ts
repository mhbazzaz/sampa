import { AssessmentType } from 'src/assessment/entities/assessment-type.entity';
import { TestcaseGroup } from 'src/test-case/entities/testcase-group.entity';
import { DataSource, EntityManager, In } from 'typeorm';
import { assessmentTypes } from './assessment-type';

interface TestcaseGroupSeed {
  id: string;
  name: string;
  nameFa: string | null;
  legacyId: string | null;
  description: string | null;
  assessmentTypeId: string;
}

const testcaseGroups: TestcaseGroupSeed[] = [
  {
    id: '01d46136-c861-44fe-9b9f-a323e6b645f8',
    name: 'Accessibility',
    nameFa: 'دسترس‌پذيري',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '5',
  },
  {
    id: '0997a5f0-8c8b-4214-82b6-a95a68d0a2d2',
    name: 'Logging Audit in Operation',
    nameFa: 'مميزي در عمليات رويدادنگاري',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: '67',
  },
  {
    id: '0c78aebc-046f-4746-ba0e-5c6bbb3e3dba',
    name: 'Timestamping',
    nameFa: 'الصاق مهر زمانی',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '25',
  },
  {
    id: '0e3e6472-9de1-43e7-98e0-13d0edec5347',
    name: 'Compiler Protection',
    nameFa: 'حفاظت کامپايلر',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '14',
  },
  {
    id: '0f61dc64-03b0-4bd1-95c1-41051b7356c6',
    name: 'Fingerprint Sensor',
    nameFa: 'سنسور اثر انگشت',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '19',
  },
  {
    id: '1294a1b5-f10e-4100-9c5f-5a57b31cf9f3',
    name: 'Reverse Engineering',
    nameFa: 'مهندسي معکوس',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '9',
  },
  {
    id: '1877d272-bcf6-450e-9fad-d336a74166d6',
    name: 'Runtime Analysis',
    nameFa: 'آناليز Runtime',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '17',
  },
  {
    id: '29179b4a-6e12-4678-9eba-5ae8390cd932',
    name: 'Application',
    nameFa: 'موارد لایه کاربرد',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: '2b825412-e496-46c2-895b-8ac4128919a9',
    name: 'Binary Inspection',
    nameFa: ' بررسي باينري',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '13',
  },
  {
    id: '2baa415e-f8a1-4cc1-a12b-b05bc823c99e',
    name: 'Application Request and Responses',
    nameFa: 'درخواستها و پاسخهاي برنامه',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '56',
  },
  {
    id: '2bc0bbba-c496-41c4-bd4b-d2d25a6ea607',
    name: 'SessionManagement',
    nameFa: 'مديريت نشست',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '3',
  },
  {
    id: '2d826a70-0af1-4229-8e8f-aa7af46930a5',
    name: 'Digital Signature Generation and Verification',
    nameFa: 'عمليات امضا / اعتبارسنجي امضا',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '32',
  },
  {
    id: '2f800167-1405-4265-b327-f8e5bd959207',
    name: 'Proper Private Key and Certificate Usage',
    nameFa: 'استفاده از کليدخصوصي و گواهي درست و موردنظر',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '23',
  },
  {
    id: '3056d936-a991-45a2-bb15-d2cad3079a64',
    name: 'High Risk Operations',
    nameFa: 'عملکردهاي با ريسک بالا ',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '55',
  },
  {
    id: '308e22b9-ae97-425b-b2de-2d739893e3c1',
    name: 'CSA',
    nameFa: 'CSA بودن',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '8',
  },
  {
    id: '3094921e-beb4-42a0-9ef2-161942ab3729',
    name: 'Application Errors',
    nameFa: 'خطاهاي برنامه   ',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '47',
  },
  {
    id: '330c51e0-69db-4eaa-b07b-9e5084cf8ced',
    name: 'User Management',
    nameFa: 'مدیریت کاربران',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: '3452f557-b8a9-4a05-87b9-a258ffc1780a',
    name: 'IOValidation',
    nameFa: 'بررسي صحت ورودي و خروجي',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '4',
  },
  {
    id: '36e57b45-bb1d-4dd1-94f4-dd144cb641dd',
    name: 'File Storage',
    nameFa: 'ذخيره فايل',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '16',
  },
  {
    id: '37a1d504-c908-47b9-bf2b-afe3ab2fd252',
    name: 'File Upload',
    nameFa: 'آپلود فایل',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: '385f0147-7242-4584-818a-c7ed2d50808d',
    name: 'Confidentiality',
    nameFa: 'محرمانگي',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '6',
  },
  {
    id: '39e759b0-c776-4b97-8ed6-00c0155793d9',
    name: 'Secure Development and Deployment ',
    nameFa: 'پياده‌سازي و استقرار امن سامانه',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '61',
  },
  {
    id: '3b8e3dbe-8c79-4b4e-b66a-8fe43b1ea134',
    name: 'Application Server',
    nameFa: 'سرور سامانه',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '12',
  },
  {
    id: '3d25b96b-bf0a-4b10-a69a-61368579486a',
    name: 'Session Management',
    nameFa: 'مدیریت نشست کاربران',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: '4151f90d-16a4-4109-916a-6f9a7c5e9474',
    name: 'Process Automation',
    nameFa: 'خودکارسازي فرايندها',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '30',
  },
  {
    id: '4a6c7202-ea6d-4d16-adae-caeb5e83f456',
    name: 'Security Considerations',
    nameFa: 'ملاحظات امنيتي',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '40',
  },
  {
    id: '4ed94a25-e2d5-4742-b591-e44b21c23236',
    name: 'Logging',
    nameFa: 'رويدادنگاری',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '31',
  },
  {
    id: '57c5bdf4-bdfa-4815-8783-51598ca82b1c',
    name: 'Review and Logging',
    nameFa: 'مرور و رويدادنگاري مفهومي',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '7',
  },
  {
    id: '5a0b782f-c589-4ebb-b39a-f8f63e7d97a9',
    name: 'Authorization',
    nameFa: 'بررسی حقوق دسترسی',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: '5bf531cd-d85f-468e-91db-224b08385fdd',
    name: 'Cryptographic Module Utilization',
    nameFa: 'بکارگيری ماژول­(های) رمزنگاری سخت‌افزاری',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '26',
  },
  {
    id: '5d15aa80-490f-42d5-bc7e-dda6f49f2325',
    name: 'Identification',
    nameFa: 'احراز هويت',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '22',
  },
  {
    id: '5d77ddae-3eac-40be-bb06-5044cca0c19b',
    name: 'Audit Log File',
    nameFa: 'فایل رویدادنگاری',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: '6010ace1-e65a-45d9-8d61-22481ffc3814',
    name: 'Application Server',
    nameFa: 'سرور سامانه',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '12',
  },
  {
    id: '60f3ff85-0715-4d26-be0b-f2d2b057dab9',
    name: 'Authorization',
    nameFa: 'بررسي حقوق دسترسي',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '2',
  },
  {
    id: '6360c5f2-e68f-4780-adcc-1ee7b8eac1ab',
    name: 'Secure Configuration',
    nameFa: 'پيکربندي امن',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '20',
  },
  {
    id: '668b0694-dd6c-49ca-8dfe-809336b00237',
    name: 'Logging',
    nameFa: 'رويدادنگاري',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '31',
  },
  {
    id: '6866cf2f-2a28-4d18-bef8-7cfd21116048',
    name: 'Defense in Dept',
    nameFa: 'دفاع در عمق',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '62',
  },
  {
    id: '6874f14b-06e2-4218-a966-0cc223970722',
    name: 'PKI-based Encryption and Decryption',
    nameFa: 'عمليات رمزگذاري/ رمزگشايي مبتني بر PKI',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '33',
  },
  {
    id: '6b5a3a0d-2477-4d58-b95e-d316bcb19e8f',
    name: 'Design and Process Assessment',
    nameFa: 'ارزيابي طراحي و فرآيندهاي سامانه',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '21',
  },
  {
    id: '7793049a-1af3-4a0f-bb78-2ddfca46e50a',
    name: 'Certificate Chain Construction and Validation',
    nameFa: 'تشکيل و اعتبارسنجی زنجيره گواهی',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '29',
  },
  {
    id: '7a9a090f-5a0b-413d-82e6-75ea4bd00f3e',
    name: 'Logging Assessment',
    nameFa: 'ارزيابي رويدادنگاري',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: '65',
  },
  {
    id: '8433cbfb-5752-4f91-8cd7-57bcb9876158',
    name: 'Sensitive Data Change',
    nameFa: 'تغییر داده حساس',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: '852f6456-ab74-4188-9987-5bad876badb5',
    name: 'Authentication',
    nameFa: 'تصديق هويت',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '1',
  },
  {
    id: '8672a3cb-a5ec-4ea6-b4fb-2a718091c6ae',
    name: 'Sequence Error',
    nameFa: 'خطا در توالی برنامه',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: '8dbe2627-6909-4837-a112-7293b540ecac',
    name: 'Error and Exception Handling',
    nameFa: 'مديريت خطا و استثنائات',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '34',
  },
  {
    id: '94ef9938-1d30-40c4-be46-c022c0d595b0',
    name: 'Required Data Fields',
    nameFa: 'اقلام داده ای مورد نیاز',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: '9567a0e4-5342-4f8a-939b-664458cbfd91',
    name: 'Excessive Use',
    nameFa: 'استفاده بیش از حد از برنامه',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: '9956eb3a-231e-4271-a8c6-3a33b6215ceb',
    name: 'Event Logging',
    nameFa: 'رويدادنگاري',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '65',
  },
  {
    id: '9a5df377-b937-4c2d-9d9f-3d020dc354fe',
    name: 'Others',
    nameFa: 'ساير',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '57',
  },
  {
    id: '9d8cbeab-4ce3-4ea2-8237-95706ca295db',
    name: 'Authorization',
    nameFa: 'بررسي حقوق دسترسي',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '2',
  },
  {
    id: '9dbac82e-3160-4a03-8ac2-9c94d5c98011',
    name: 'Database',
    nameFa: 'پايگاه داده',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '18',
  },
  {
    id: 'a0594301-ba65-4d78-926b-bd9c375a5f77',
    name: 'Design and Process Assessment',
    nameFa: 'ارزيابي طراحي و فرآيندهاي سامانه',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '21',
  },
  {
    id: 'a46ffd51-102e-4260-97bb-15c8b3794070',
    name: 'Authentication',
    nameFa: 'تصدیق هویت',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: 'a870d6ce-afcd-44b1-9309-34bbb71144bf',
    name: 'Achitectural Considerations / External Libraries and Modules',
    nameFa: 'ملاحظات امنيتي معماري / ماژول و کتابخانه هاي خارجي',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '38',
  },
  {
    id: 'ad57a392-b058-4788-9947-e4d44ee36053',
    name: 'Errors',
    nameFa: 'خطاها',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: 'add30208-4b61-4970-b7b5-1838e55c5778',
    name: 'Exception Handling ',
    nameFa: 'مديريت خطا و استثنائات',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '34',
  },
  {
    id: 'af0d92e1-48bf-4d9b-8916-9799c7239e75',
    name: 'Application Control',
    nameFa: 'کنترل نرم افزار',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '11',
  },
  {
    id: 'b0d4d73f-053e-4c05-b092-5b36cd5e7517',
    name: 'IOValidation',
    nameFa: 'بررسي صحت ورودي و خروجي',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '4',
  },
  {
    id: 'b4c977c4-6441-4c98-a31f-a4e334746315',
    name: 'Key Management',
    nameFa: 'مديريت کليد',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '36',
  },
  {
    id: 'b508e762-7dec-43f2-be50-4cb5a9ccd376',
    name: 'Access Control',
    nameFa: 'کنترل دسترسي',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '60',
  },
  {
    id: 'c3475840-7b71-4a61-86eb-26dc2cee91ab',
    name: 'Validation',
    nameFa: 'اعتبار سنجي',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '58',
  },
  {
    id: 'c39531ae-ccc7-4663-80e8-06ba932dc2c1',
    name: 'Digital Certificate Management',
    nameFa: 'مديريت گواهي الکترونيکی',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '35',
  },
  {
    id: 'cd8b52d4-0f01-4763-952c-57e652eaef47',
    name: 'Validation',
    nameFa: 'اعتبارسنجی',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: 'd3835428-befb-40e3-bf44-1fea03a14a65',
    name: 'Masking',
    nameFa: 'پاکسازی اطلاعات محرمانه',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: 'd54989c5-6d5c-409e-9c25-c36255049cab',
    name: 'Input Validation',
    nameFa: 'بررسي صحت ورودي',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '63',
  },
  {
    id: 'd7f44500-e73b-42ac-a345-00a7feef232a',
    name: 'Accessibility',
    nameFa: 'دسترس‌پذيري',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '5',
  },
  {
    id: 'e07085bb-77ac-4d7a-a850-7ee874220741',
    name: 'Authentication',
    nameFa: 'احراز هويت',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '1',
  },
  {
    id: 'e134f836-3295-41f1-9e03-b2d2738afde9',
    name: 'Infrastructure',
    nameFa: 'موارد زیرساخت',
    description: null,
    assessmentTypeId: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    legacyId: null,
  },
  {
    id: 'e26ecba7-2ee3-49b1-a0a3-86f9fac9b4a8',
    name: 'Review and Logging',
    nameFa: 'مرور و رويدادنگاري مفهومي',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '7',
  },
  {
    id: 'e81c20ed-4335-4990-8450-570ac386f681',
    name: 'Access Control for PKI Configuration',
    nameFa: 'اعمال کنترل دسترسی جهت انجام پيکربندی‌های مربوط به PKI',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '24',
  },
  {
    id: 'e8bc4c8c-eb15-422b-93bb-d4c48f57ebf6',
    name: 'Cryptographic Messages',
    nameFa: 'پيام‌هاي رمزنگاري',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '28',
  },
  {
    id: 'ec5a977c-6ed1-4e9d-874d-5260604ca696',
    name: 'CSA',
    nameFa: 'CSA بودن',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '8',
  },
  {
    id: 'eceecbbb-f381-45e8-9ec5-917eac7c48aa',
    name: 'Secure Configuration',
    nameFa: 'پيکربندي امن',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '20',
  },
  {
    id: 'f11aca3e-93be-4f1a-9c34-7db3edcf80f0',
    name: 'SSL/TLS Communication Protocol',
    nameFa: 'پروتکل ارتباطي SSL/TLS',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '27',
  },
  {
    id: 'f36b5f12-d2fe-4beb-9116-f17ef96005fa',
    name: 'Architecture Inspection',
    nameFa: 'بررسي معماري',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '15',
  },
  {
    id: 'f765b1fb-63f7-4577-9259-b67d272187db',
    name: 'Update',
    nameFa: 'بروزرساني',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '10',
  },
  {
    id: 'fa938844-be56-48a1-a9e1-92d14ad833f6',
    name: 'Confidentiality',
    nameFa: 'محرمانگي',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '6',
  },
  {
    id: 'fecebf95-eafa-4f86-94ad-6963799c9442',
    name: 'End-user Controls',
    nameFa: 'کنترل‌هاي سمت کاربر نهايي',
    description: null,
    assessmentTypeId: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    legacyId: '64',
  },
  {
    id: 'ffec417f-d6bd-4720-bd96-d370200494be',
    name: 'SessionManagement',
    nameFa: 'مديريت نشست',
    description: null,
    assessmentTypeId: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    legacyId: '3',
  },
];

export async function resolveTestcaseGroups(manager: EntityManager) {
  const active = await manager.getRepository(AssessmentType).find();
  const ids = new Map(
    assessmentTypes.map(({ id, name }) => [
      id,
      active.find((type) => type.name === name)?.id,
    ]),
  );
  const groups = testcaseGroups.map((seed) => {
    const assessmentTypeId = ids.get(seed.assessmentTypeId);
    if (!assessmentTypeId) {
      throw new Error(
        `Missing assessment type for testcase group ${seed.name}. Run AssessmentTypeSeeder first.`,
      );
    }
    return { ...seed, assessmentTypeId };
  });

  // Match the active unique index. Imported groups can have different UUIDs.
  const existing = await manager.getRepository(TestcaseGroup).find({
    where: [
      { name: In(groups.map((group) => group.name)) },
      { id: In(groups.map((group) => group.id)) },
    ],
    withDeleted: true,
  });
  return groups.map((seed) => {
    const match = existing.find(
      (row) =>
        !row.deletedAt &&
        row.name === seed.name &&
        row.assessmentTypeId === seed.assessmentTypeId,
    );
    const record = match ?? existing.find((row) => row.id === seed.id);
    if (
      record &&
      (record.name !== seed.name ||
        record.assessmentTypeId !== seed.assessmentTypeId)
    ) {
      throw new Error(
        `Testcase group ID ${seed.id} is already used by another group`,
      );
    }
    return { seed, record };
  });
}

export const TestcaseGroupSeeder = async (datasource: DataSource) =>
  datasource.transaction(async (manager) => {
    const repository = manager.getRepository(TestcaseGroup);
    const groups = await resolveTestcaseGroups(manager);
    for (const { seed, record } of groups) {
      if (record) {
        const { nameFa, legacyId, description } = seed;
        await repository.save(
          repository.merge(record, {
            nameFa,
            legacyId,
            description: description ?? undefined,
            deletedAt: null,
          }),
        );
      } else {
        await repository.insert({
          ...seed,
          description: seed.description ?? undefined,
        });
      }
    }
    return true;
  });
