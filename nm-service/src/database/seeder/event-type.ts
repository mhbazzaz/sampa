import { ProviderTypeEnum } from 'src/common/enums/provider-type.enum';
import { ScheduleCronType } from 'src/common/enums/schedule-cron-type.enum';
import { EventType } from 'src/event-type/entities/event-type.entity';
import { DataSource } from 'typeorm';

function buildEmailTemplate(opts: {
  documentTitle: string;
  brand: string;
  detailsTitle: string;
  negative: boolean;
  titleText: string;
  subtitleText: string;
  salutation: string;
  introParagraph: string;
  bannerContent: string;
  detailRows: { label: string; value: string }[];
}): string {
  const accent = opts.negative ? '#c0392b' : '#087e8b';
  const tint = opts.negative ? '#fdf2f0' : '#f3f7fb';
  const EMAIL_FONT = "'B Nazanin', Tahoma, serif";

  const rows = opts.detailRows
    .map(
      (r, i) =>
        `<tr class="detail" style="background-color:${i % 2 === 0 ? '#f7f9fb' : '#ffffff'};" dir="rtl">` +
        `<td dir="rtl" align="right" style="width:42%;vertical-align:top;line-height:1.7;padding:12px 14px;border-bottom:1px solid #e3e8ee;font-family:${EMAIL_FONT};font-size:16px;font-weight:600;color:#526174;text-align:right;direction:rtl;">${r.label}</td>` +
        `<td dir="rtl" align="right" style="vertical-align:top;line-height:1.7;padding:12px 14px;border-bottom:1px solid #e3e8ee;font-family:${EMAIL_FONT};font-size:16px;color:#263746;text-align:right;direction:rtl;">${r.value}</td>` +
        `</tr>`,
    )
    .join('');

  return (
    `<!DOCTYPE html><html lang="fa" dir="rtl"><head>` +
    `<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">` +
    `<title>${opts.documentTitle}</title>` +
    `<style type="text/css">` +
    `html,body{margin:0!important;padding:0!important;width:100%!important;min-width:100%!important;` +
    `font-family:${EMAIL_FONT}!important;background-color:#eef2f6!important;` +
    `direction:rtl!important;text-align:right!important;` +
    `-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}` +
    `table{border-collapse:collapse!important;border-spacing:0!important;mso-table-lspace:0pt;mso-table-rspace:0pt;}` +
    `td,th{overflow-wrap:anywhere;word-wrap:break-word;direction:rtl;}` +
    `body>table{width:100%!important;max-width:100%!important;margin:0!important;}` +
    `p,h1,h2,td{font-family:${EMAIL_FONT}!important;direction:rtl;text-align:right;}` +
    `@media only screen and (max-width:600px){` +
    `.px-band{padding-left:20px!important;padding-right:20px!important;}` +
    `tr.detail td{padding:10px 8px!important;font-size:15px!important;}` +
    `h1{font-size:24px!important;line-height:32px!important;}}` +
    `</style></head>` +
    `<body dir="rtl" style="margin:0;padding:0;background-color:#eef2f6;font-family:${EMAIL_FONT};color:#263746;direction:rtl;text-align:right;">` +
    // Top accent bar
    `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background-color:${accent};">` +
    `<tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr></table>` +
    // Header band
    `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background-color:${accent};">` +
    `<tr><td class="px-band" dir="rtl" align="right" style="padding:32px 40px;text-align:right;direction:rtl;font-family:${EMAIL_FONT};">` +
    `<p dir="rtl" style="margin:0 0 8px;font-size:15px;font-weight:700;letter-spacing:0;color:#ffffff;text-align:right;">${opts.brand}</p>` +
    `<h1 dir="rtl" style="margin:0;font-size:26px;font-weight:700;color:#ffffff;line-height:1.5;text-align:right;">${opts.titleText}</h1>` +
    `<p dir="rtl" style="margin:10px 0 0;font-size:17px;color:#ffffff;text-align:right;">${opts.subtitleText}</p>` +
    `</td></tr></table>` +
    // Content band
    `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background-color:#ffffff;">` +
    `<tr><td class="px-band" dir="rtl" align="right" style="padding:36px 40px 12px;text-align:right;direction:rtl;font-family:${EMAIL_FONT};">` +
    `<p dir="rtl" style="margin:0 0 20px;font-size:18px;font-weight:600;color:#263746;text-align:right;">${opts.salutation}</p>` +
    `<p dir="rtl" style="margin:0 0 20px;font-family:${EMAIL_FONT};font-size:18px;line-height:1.8;color:#263746;text-align:right;">${opts.introParagraph}</p>` +
    // Notification banner
    `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background-color:${tint};border-right:5px solid ${accent};">` +
    `<tr><td dir="rtl" align="right" style="padding:16px 20px;font-family:${EMAIL_FONT};font-size:18px;line-height:1.8;color:#263746;text-align:right;direction:rtl;">${opts.bannerContent}</td></tr></table>` +
    `</td></tr>` +
    // Details table
    `<tr><td class="px-band" dir="rtl" style="padding:8px 40px 32px;text-align:right;direction:rtl;">` +
    `<h2 dir="rtl" style="margin:0 0 14px;font-family:${EMAIL_FONT};font-size:20px;font-weight:700;color:${accent};padding-bottom:10px;border-bottom:3px solid ${accent};text-align:right;">${opts.detailsTitle}</h2>` +
    `<table dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;border-collapse:collapse;border:1px solid #e3e8ee;direction:rtl;">` +
    rows +
    `</table>` +
    `</td></tr></table>` +
    // Footer
    `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background-color:#f1f3f5;border-top:1px solid #e3e8ee;">` +
    `<tr><td class="px-band" dir="rtl" align="right" style="padding:20px 40px;text-align:right;direction:rtl;font-family:${EMAIL_FONT};">` +
    `<p dir="rtl" style="margin:0;font-family:${EMAIL_FONT};font-size:15px;line-height:1.8;color:#687789;text-align:right;">` +
    `این ایمیل به‌صورت خودکار توسط سامانه <strong style="color:#455568;">سمپا</strong> ارسال شده است. لطفاً به این ایمیل پاسخ ندهید.</p>` +
    `</td></tr></table>` +
    `</body></html>`
  );
}

function buildDataSchema(opts: {
  subject: string;
  templateHtml: string;
  templateDataProperties: Record<
    string,
    {
      type: string;
      format?: string;
      properties?: Record<string, { type: string }>;
      required?: string[];
    }
  >;
  templateDataRequired: string[];
}): string {
  const emailProps: Record<string, unknown> = {
    To: {
      type: 'array',
      items: { type: 'string', format: 'email' },
      minItems: 1,
      uniqueItems: true,
    },
    Cc: {
      type: 'array',
      items: { type: 'string', format: 'email' },
      uniqueItems: true,
    },
    Bcc: {
      type: 'array',
      items: { type: 'string', format: 'email' },
      uniqueItems: true,
    },
    ReplyTo: {
      type: 'array',
      items: { type: 'string', format: 'email' },
      uniqueItems: true,
    },
    Subject: { type: 'string', default: opts.subject },
    From: { type: 'string', format: 'email' },
    Priority: {
      type: 'string',
      enum: ['low', 'normal', 'high'],
      default: 'normal',
    },
    Template: { type: 'string', default: opts.templateHtml },
  };

  const schema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    properties: {
      Email: {
        type: 'object',
        properties: emailProps,
        required: ['To'],
        additionalProperties: false,
      },
      Template_Data: {
        type: 'object',
        properties: opts.templateDataProperties,
        required: opts.templateDataRequired,
        additionalProperties: false,
      },
    },
    required: ['Email', 'Template_Data'],
    additionalProperties: false,
  };
  return JSON.stringify(schema, null, 2);
}

const CAT = '3fdedee4-3754-4738-b5d0-2778d9274b79';
const CRON = ScheduleCronType.Daily;
const PROVIDER = ProviderTypeEnum.SampaEmailProvider;

const BASE_ENTRY = {
  isActive: true,
  defaultDelaySeconds: 1,
  eventCategoryId: CAT,
  isMultiValue: false,
  isFinite: true,
  defaultScheduleCronType: CRON,
  providerKey: PROVIDER,
};

const eventTypes: {
  id: string;
  code: string;
  name: string;
  description: string;
  dataSchema: string;
  isActive: boolean;
  defaultDelaySeconds: number;
  eventCategoryId: string;
  nameFa: string;
  isMultiValue: boolean;
  isFinite: boolean;
  defaultScheduleCronType: ScheduleCronType;
  providerKey: ProviderTypeEnum;
}[] = [
  {
    ...BASE_ENTRY,
    id: '017f94da-0f13-4abb-a36d-011ffe69baff',
    code: 'ASSESSMENT_REQUEST_SAM_ACCEPTANCE',
    name: 'Assessment Request SAM Acceptance',
    nameFa: 'اعلام اتمام ارزیابی لایه و انتظار برای تأیید سرپرست لایه',
    description:
      'Notifies the Security Assessment Manager when assessment on a layer has been completed and is waiting for their acceptance.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Completed — SAM Acceptance Required',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'اتمام ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'اتمام ارزیابی امنیتی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار پذیرش سرپرست',
        salutation: 'سرپرست گرامی،',
        introParagraph:
          'ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} در لایه {{AssessmentLayer}}  پایان یافته و توسط ناظر مرتبط تائید شده است. ',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده جزئیات ارزیابی انجام شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تعیین تکلیف درخواست اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (تائید ناظر)',
            value: '{{LayerAssessmentCompletedAcceptDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentCompletedAcceptDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentCompletedAcceptDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '0f85d6fb-a430-4758-87cc-6a6ccded5f94',
    code: 'ASSESSMENT_REQUEST_LAYER_REVIEW_NEED_MODIFICATIONS',
    name: 'Assessment Request Layer Review Needs Modifications',
    nameFa: 'اعلام نیاز به اصلاح بازبینی لایه ارزیابی',
    description:
      'Notifies the Security Assessment Manager when a review of an assessment layer requires modifications.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Layer Review — Modifications Required',
      templateHtml: buildEmailTemplate({
        negative: true,
        documentTitle: 'نیاز به اصلاح بازبینی ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'عودت ارزیابی امنیتی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار بازبینی مجدد',
        salutation: 'ناظر گرامی،',
        introParagraph:
          'ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} در لایه {{AssessmentLayer}} سرپرست ارزیابی لایه عودت داده شده است.',
        bannerContent:
          'اقدام مورد انتظار: جهت بررسی مجدد و مشاهده ملاحظات ثبت شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تعیین تکلیف درخواست اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (عودت درخواست توسط سرپرست)',
            value: '{{LayerAssessmentReviewNeedModificationsDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentReviewNeedModificationsDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentReviewNeedModificationsDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '12a3e6c7-a917-4e5c-a845-9cfb872ec436',
    code: 'ASSESSMENT_REQUEST_SUPERVISOR_ASSIGNED',
    name: 'Assessment Request Supervisor Assigned',
    nameFa: 'اعلام تخصیص سرپرست لایه ارزیابی',
    description:
      'Notifies a Supervisor when they are assigned to an assessment layer.',
    dataSchema: buildDataSchema({
      subject: 'You Have Been Assigned as an Assessment Supervisor',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'تخصیص سرپرست ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'تخصیص ناظر ارزیابی لایه {{AssessmentLayer}}',
        subtitleText: 'اطلاع رسانی',
        salutation: 'ناظر گرامی،',
        introParagraph:
          'اختصاص شما به عنوان ناظر ارزیابی لایه {{AssessmentLayer}} برای درخواست به شماره {{RequestNumber}} با موفقیت انجام شد.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده جزئیات درخواست به بخش درخواست‌ها در سامانه سمپا مراجعه فرمایید. ارجاعات آتی برای درخواست اشاره شده اطلاع رسانی خواهد شد.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (اختصاص شما به تیم ارزیابی)',
            value: '{{SubmissionDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        ApplicantName: { type: 'string' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        SubmissionDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'ApplicantName',
        'Applicant',
        'SubmissionDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '284d9350-34c9-4c51-8963-1e05f1724b70',
    code: 'ASSESSMENT_REQUEST_LAYER_REPORT_REFERRED_FOR_REMEDIATION',
    name: 'Assessment Request Layer Report Referred for Remediation',
    nameFa: 'اعلام ارجاع گزارش لایه برای رفع آسیب‌پذیری',
    description:
      'Notifies the Applicant when an assessment report for a specific layer has been issued and referred for remediation.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Report Referred for Remediation',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'گزارش ارزیابی - نیازمند رفع آسیب‌پذیری',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'ارجاع گزارش ارزیابی امنیتی لایه {{AssessmentLayer}}',
        subtitleText:
          'در انتظار رفع آسیب پذیری‌ها / موارد عدم انطباق توسط متقاضی',
        salutation: 'متقاضی گرامی،',
        introParagraph:
          'گزارش ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} منتشر شده و توسط مسئول متقاضی به شما ارجاع شده است.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده آسیب پذیری‌های اعلام شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به رفع آنها اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (ارجاع مسئول متقاضی)',
            value: '{{LayerReportIssuedReferDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerReportIssuedReferDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerReportIssuedReferDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '307c4ad1-cda6-46e5-b930-493ebb136a82',
    code: 'ASSESSMENT_REQUEST_AUDITOR_ASSIGNED',
    name: 'Assessment Request Auditor Assigned',
    nameFa: 'اعلام تخصیص ارزیاب لایه ارزیابی',
    description:
      'Notifies an Auditor when they are assigned to an assessment layer.',
    dataSchema: buildDataSchema({
      subject: 'You Have Been Assigned as an Auditor',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'تخصیص ارزیاب ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'تخصیص ارزیاب لایه {{AssessmentLayer}}',
        subtitleText: 'اطلاع رسانی',
        salutation: 'ارزیاب گرامی،',
        introParagraph:
          'اختصاص شما به عنوان ارزیاب لایه {{AssessmentLayer}} برای درخواست به شماره {{RequestNumber}} با موفقیت انجام شد.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده جزئیات درخواست به کارتابل خود در سامانه سمپا مراجعه فرمایید. ارجاعات آتی برای درخواست اشاره شده اطلاع رسانی خواهد شد.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{ApplicantName}}',
          },
          {
            label: 'نام متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (اختصاص شما به تیم ارزیابی)',
            value: '{{SubmissionDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        ApplicantName: { type: 'string' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        SubmissionDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'ApplicantName',
        'Applicant',
        'SubmissionDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '3ab41ff6-27ba-44ef-942e-0b9f25611677',
    code: 'ASSESSMENT_REQUEST_LAYER_REVIEW_ACCEPTED',
    name: 'Assessment Request Layer Review Accepted',
    nameFa: 'اعلام تأیید بازبینی لایه ارزیابی',
    description:
      'Notifies the Applicant Manager when the SAM has accepted the assessment layer review.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Layer Review Accepted',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'تأیید بازبینی لایه ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'انتشار گزارش ارزیابی برای لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار بررسی گزارش ارزیابی توسط مسئول متقاضی',
        salutation: 'مسئول متقاضی گرامی،',
        introParagraph:
          'گزارش ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} منتشر شده است.',
        bannerContent:
          'اقدام مورد انتظار: برای بررسی آسیب پذیری‌های اعلام شده به کارتابل خود در سامانه سمپا مراجعه نموده و جهت رفع آنها درخواست را به متقاضی ارجاع دهید.',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ آخرین اقدام (انتشار گزارش ارزیابی)',
            value: '{{LayerAssessmentReviewAcceptDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentReviewAcceptDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentReviewAcceptDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '3d6c75a7-6328-4ccc-b4b4-38333333c272',
    code: 'ASSESSMENT_REQUEST_ONBOARDING_FINALIZED',
    name: 'Assessment Request Onboarding Finalized',
    nameFa: 'اعلام نهایی‌شدن جلسه شناخت',
    description:
      'Notifies the Applicant and assessment team when the onboarding session has been finalized and the assessment is ready to begin.',
    dataSchema: buildDataSchema({
      subject: 'Onboarding Session Finalized — Assessment Starting',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'پایان جلسه شناخت و آغاز ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'پایان جلسه شناخت ',
        subtitleText: 'در انتظار تامین پیش نیازهای ارزیابی توسط متقاضی',
        salutation: 'متقاضی و مسئول متقاضی گرامی،',
        introParagraph:
          'جلسه شناخت برای ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} پایان یافته و فرآیند ارزیابی پس از فراهم شدن کلیه پیش نیازهای محیط ارزیابی (مشخص شده در درخواست) آغاز خواهد شد. ',
        bannerContent:
          'اقدام مورد انتظار: لازم است کلیه پیش نیازهای محیط ارزیابی توسط متقاضی تامین شده باشد، در غیر این صورت درخواست ارزیابی عودت داده خواهد شد. پس از اتمام ارزیابی و اخذ تائیدیه‌های لازم، گزارش ارزیابی منتشر و در اختیار شما قرار خواهد گرفت.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (پایان جلسه شناخت)',
            value: '{{OnboardingFinalizedDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        OnboardingFinalizedDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssetName',
        'AssetBaseline',
        'AssessmentLayer',
        'OnboardingFinalizedDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '4ed03115-c095-497b-a343-5536626f2544',
    code: 'ASSESSMENT_REQUEST_LAYER_REVIEW_FINISHED',
    name: 'Assessment Request Layer Review Finished',
    nameFa: 'اعلام اتمام بازبینی لایه ارزیابی',
    description:
      'Notifies assessment stakeholders when the review of a layer has been completed.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Layer Review Finished',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'اتمام بازبینی لایه ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'اعلام اتمام ارزیابی لایه(ها) {{AssessmentLayers}}',
        subtitleText: 'اطلاع‌رسانی',
        salutation: 'ذی‌نفعان محترم،',
        introParagraph:
          'فرآیند ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه(های) {{AssessmentLayers}} به اتمام رسید.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده نتایج ارزیابی به بخش درخواست‌ها در سامانه سمپا مراجعه فرمایید. ',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه(های) مورد ارزیابی', value: '{{AssessmentLayers}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (اعلام اتمام ارزیابی)',
            value: '{{LayerAssessmentReviewFinishDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssessmentLayers: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentReviewFinishDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssessmentLayers',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentReviewFinishDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '5a775bb1-ef63-45be-a2ce-5de43ece2d59',
    code: 'ASSESSMENT_REQUEST_LAYER_REASSESSMENT_REQUESTED',
    name: 'Assessment Request Layer Reassessment Requested',
    nameFa: 'اعلام درخواست ارزیابی مجدد لایه',
    description:
      'Notifies the Assessment Supervisor when reassessment of a layer has been requested.',
    dataSchema: buildDataSchema({
      subject: 'Reassessment Requested for Assessment Layer',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'درخواست ارزیابی مجدد لایه',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'درخواست ارزیابی مجدد لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار تائید درخواست ارزیابی مجدد',
        salutation: 'ناظر گرامی،',
        introParagraph:
          'رفع آسیب پذیری‌های اعلام شده برای {{AssetName}} در شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} انجام شده و درخواست ارزیابی مجدد به شما ارجاع شده است.',
        bannerContent:
          'اقدام مورد انتظار: برای بررسی نحوه رفع آسیب پذیری‌ها توسط متقاضی به کارتابل خود در سامانه سمپا مراجعه نموده و در صورت تامین الزامات، جهت ارزیابی مجدد لایه توسط ارزیاب(ها) نسبت به تائید درخواست اقدام فرمایید. ',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (درخواست ارزیابی مجدد)',
            value: '{{ReviewLayerRemediatesApproveDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        ReviewLayerRemediatesApproveDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'ReviewLayerRemediatesApproveDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '649b5ab8-b29b-4ad0-9e89-e844461dcdf2',
    code: 'ASSESSMENT_REQUEST_SAM_ASSIGNED',
    name: 'Assessment Request SAM Assigned',
    nameFa: 'اعلام تخصیص سرپرست لایه',
    description:
      'Notifies the Security Assessment Manager when they are assigned to an assessment layer.',
    dataSchema: buildDataSchema({
      subject: 'You Have Been Assigned as Security Assessment Manager',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'تخصیص سرپرست لایه',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'تخصیص سرپرست ارزیابی لایه {{AssessmentLayer}}',
        subtitleText: 'اطلاع رسانی',
        salutation: 'سرپرست گرامی،',
        introParagraph:
          'اختصاص شما به عنوان سرپرست ارزیابی لایه {{AssessmentLayer}} برای درخواست به شماره {{RequestNumber}} با موفقیت انجام شد.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده جزئیات درخواست به بخش درخواست‌ها در سامانه سمپا مراجعه فرمایید. ارجاعات آتی برای درخواست اشاره شده اطلاع رسانی خواهد شد.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (اختصاص شما به تیم ارزیابی)',
            value: '{{SubmissionDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        ApplicantName: { type: 'string' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        SubmissionDateTime: { type: 'string' },
        AssessmentLayer: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssetName',
        'AssetBaseline',
        'ApplicantName',
        'Applicant',
        'SubmissionDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '7398b10e-51a1-47ea-ad05-c07be0c1909a',
    code: 'ASSESSMENT_REQUEST_LAYER_REMEDIATION_REJECTED',
    name: 'Assessment Request Layer Remediation Rejected',
    nameFa: 'اعلام رد درخواست رفع آسیب‌پذیری لایه',
    description:
      'Notifies the Applicant when their remediation submission for an assessment layer has been rejected.',
    dataSchema: buildDataSchema({
      subject: 'Remediation Submission Rejected',
      templateHtml: buildEmailTemplate({
        negative: true,
        documentTitle: 'رد درخواست رفع آسیب‌پذیری',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'عدم پذیرش درخواست ارزیابی مجدد لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار بازبینی درخواست توسط متقاضی',
        salutation: 'متقاضی گرامی،',
        introParagraph:
          'درخواست ارزیابی مجدد {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} عودت داده شد.',
        bannerContent:
          'اقدام مورد انتظار: جهت بررسی مجدد و مشاهده ملاحظات ثبت شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به اصلاح موارد مطالبه شده اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (رد درخواست ارزیابی مجدد)',
            value: '{{ReviewLayerRemediatesRejectDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        ReviewLayerRemediatesRejectDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'ReviewLayerRemediatesRejectDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '7dbd2f1b-5cc1-4e69-960b-1bf4b92b51be',
    code: 'ASSESSMENT_REQUEST_SUBMITTED',
    name: 'Assessment Request Submitted',
    nameFa: 'ثبت درخواست ارزیابی',
    description:
      'Notifies the Applicant Manager when an Assessment Request is submitted and awaiting approval.',
    dataSchema: buildDataSchema({
      subject: 'Approval Required — Assessment Request Submitted',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'درخواست ارزیابی - نیازمند تأیید',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'ثبت درخواست ارزیابی جدید',
        subtitleText: 'در انتظار تأیید مسئول متقاضی',
        salutation: 'مدیر متقاضی گرامی،',
        introParagraph:
          'درخواست ارزیابی جدیدی برای {{AssetName}} به شماره درخواست {{RequestNumber}} ثبت شده است. ',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده درخواست به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تائید آن اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه(های) مورد ارزیابی', value: '{{AssessmentLayers}}' },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (اعلام اتمام ارزیابی)',
            value: '{{SubmissionDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        ApplicantName: { type: 'string' },
        SubmissionDateTime: { type: 'string' },
        RequestUrl: { type: 'string', format: 'uri' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        AssessmentLayers: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssetName: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'ApplicantName',
        'SubmissionDateTime',
        'RequestUrl',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '97ca6eee-d29a-4b9c-b1f3-cb019bbe33a4',
    code: 'ASSESSMENT_REQUEST_ACCEPTED',
    name: 'Assessment Request Accepted',
    nameFa: 'پذیرش درخواست ارزیابی',
    description:
      'Notifies the Applicant and Applicant Manager when an assessment request is accepted for assessment.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Request Accepted',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'پذیرش درخواست ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'پذیرش درخواست ارزیابی',
        subtitleText: 'اطلاع‌رسانی',
        salutation: 'متقاضی و مدیر متقاضی گرامی،',
        introParagraph:
          'درخواست ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} در امنیت پذیرفته شده است.',
        bannerContent:
          'اقدام مورد انتظار: پس از اختصاص تیم ارزیابی به درخواست شما، جهت شرکت در جلسه شناخت با شما هماهنگ خواهد شد.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه(های) مورد ارزیابی', value: '{{AssessmentLayers}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (پذیرش در امنیت)',
            value: '{{AccpetionDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AcceptionDateTime: { type: 'string' },
        AssessmentLayers: { type: 'string' },
        AccpetionDateTime: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssetName: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AcceptionDateTime',
        'AssessmentLayers',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '98fd5175-b5b9-478f-b2cc-bf71defc57cf',
    code: 'ASSESSMENT_REQUEST_SUBMITTED_APPROVE',
    name: 'Assessment Request Submitted Approve',
    nameFa: 'تأیید درخواست ارزیابی توسط مدیر متقاضی',
    description:
      'Notifies CISO/STO when an assessment request has been approved by the Applicant Manager and is awaiting security acceptance.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Request Approved — Security Acceptance Required',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'تأیید درخواست ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'پذیرش درخواست ارزیابی',
        subtitleText:
          'در انتظار پذیرش درخواست توسط مدیر امنیت / ناظر ارشد امنیت',
        salutation: 'مدیر امنیت / ناظر ارشد امنیت گرامی،',
        introParagraph:
          'درخواست ارزیابی جدیدی برای {{AssetName}} به شماره درخواست {{RequestNumber}} ارسال شده است. ',
        bannerContent:
          'اقدام مورد انتظار: برای بررسی و پذیرش درخواست ارزیابی جدید در امنیت، به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تائید آن اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (ارسال درخواست جدید)',
            value: '{{ApprovalDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        ApplicantName: { type: 'string' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        ApprovalDateTime: { type: 'string' },
        RequestUrl: { type: 'string' },
        AssetName: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'ApplicantName',
        'Applicant',
        'ApprovalDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '9b44d888-2f2e-4ee4-8f40-261cae6fe38d',
    code: 'ASSESSMENT_REQUEST_REOPENED',
    name: 'Assessment Request Reopened',
    nameFa: 'بازگشایی درخواست ارزیابی',
    description:
      'Notifies the Security Assessment Manager when a closed assessment request is reopened.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Request Reopened',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'بازگشایی درخواست ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'فعال‌سازی مجدد درخواست ارزیابی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار اقدام سرپرست ',
        salutation: 'سرپرست گرامی،',
        introParagraph:
          'فرآیند ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} مجددا فعال گردید.',
        bannerContent:
          'اقدام مورد انتظار: جهت بررسی علت فعال شدن مجدد درخواست به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به موارد مطالبه شده اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (فعال سازی مجدد درخواست)',
            value: '{{ReopenDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        ReopenDateTime: { type: 'string' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        ApplicantName: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssetName: { type: 'string' },
      },
      templateDataRequired: ['RequestNumber', 'ReopenDateTime'],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '9be41e3c-221d-4844-b0a6-1981d19f11f0',
    code: 'ASSESSMENT_REQUEST_LAYER_REPORT_ISSUED_REMARK',
    name: 'Assessment Request Layer Report Issued Remark',
    nameFa: 'اعلام ارائه ملاحظه گزارش لایه ارزیابی',
    description:
      'Notifies the Security Assessment Manager when a remark is added to an issued layer assessment report.',
    dataSchema: buildDataSchema({
      subject: 'Remark Added to Layer Assessment Report',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'ثبت ملاحظه برای گزارش لایه ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'ثبت ملاحظه برای گزارش ارزیابی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار اعلام نظر مدیر امنیت',
        salutation: 'مدیر امنیت گرامی،',
        introParagraph:
          'ملاحظاتی در رابطه با گزارش ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} توسط مسئول متقاضی ثبت شده است.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده ملاحظات مربوط به گزارش ارزیابی، به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تعیین تکلیف درخواست اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayers}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (اعلام اتمام ارزیابی)',
            value: '{{LayerReportIssuedRemarkDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerReportIssuedRemarkDateTime: { type: 'string' },
        AssessmentLayers: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerReportIssuedRemarkDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'a4db0451-6ea4-4a0b-8824-2541e1535f43',
    code: 'ASSESSMENT_REQUEST_LAYER_FINAL_REVIEW',
    name: 'Assessment Request Layer Final Review',
    nameFa: 'اعلام بررسی نهایی لایه ارزیابی توسط CISO/STO',
    description:
      'Notifies CISO/STO that an assessment layer has entered the final review stage.',
    dataSchema: buildDataSchema({
      subject: 'Layer Assessment Ready for Final Review',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'لایه ارزیابی - نیازمند بررسی نهایی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'جمع‌بندی نهایی ارزیابی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار بررسی نهایی توسط مدیر امنیت / ناظر ارشد امنیت',
        salutation: 'مدیر امنیت / ناظر ارشد امنیت گرامی',
        introParagraph:
          'نتایج ارزیابی {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} توسط ناظر و سرپرست ارزیابی لایه تائید و برای اظهار نظر نهایی به شما ارجاع شده است.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده نتایج ارزیابی انجام شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تعیین تکلیف درخواست جهت انتشار گزارش ارزیابی اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssessmentLayer}}',
          },
          {
            label: 'نام متقاضی درخواست ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (تائید سرپرست)',
            value: '{{LayerAssessmentFinalReviewDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentFinalReviewDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentFinalReviewDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'ab3ec84c-71f6-41ab-8d77-8fc76096917a',
    code: 'ASSESSMENT_REQUEST_AUDITOR_FEEDBACK_PROVIDED',
    name: 'Assessment Request Auditor Feedback Provided',
    nameFa: 'اعلام ارائه بازخورد ارزیاب لایه ارزیابی',
    description:
      'Notifies the Auditor when feedback has been provided on their assessment work.',
    dataSchema: buildDataSchema({
      subject: 'Feedback Provided on Your Assessment',
      templateHtml: buildEmailTemplate({
        negative: true,
        documentTitle: 'ثبت بازخورد درباره ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'ثبت بازخورد برای نتایج ارزیابی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار اصلاح نتایج ارزیابی توسط ارزیاب',
        salutation: 'ارزیاب گرامی،',
        introParagraph:
          'بازخورد برای گزارش ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} در لایه {{AssessmentLayer}} توسط ناظر ارزیابی لایه  ثبت شده است.',
        bannerContent:
          'اقدام مورد انتظار: جهت بررسی مجدد و مشاهده ملاحظات ثبت شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به اصلاح نتایج ارزیابی اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (ارائه بازخورد)',
            value: '{{LayerAssessmentCompletedFeedbackDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentCompletedFeedbackDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentCompletedFeedbackDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'afd3be8e-380c-41cc-b6d8-80d5ae0daea8',
    code: 'ASSESSMENT_REQUEST_SUBMITTED_DECLINE',
    name: 'Assessment Request Submitted Decline',
    nameFa: 'رد درخواست ارزیابی توسط مدیر متقاضی',
    description:
      'Notifies the Applicant when their submitted assessment request has been declined by the Applicant Manager.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Request Declined',
      templateHtml: buildEmailTemplate({
        negative: true,
        documentTitle: 'رد درخواست ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'عدم پذیرش درخواست ارزیابی',
        subtitleText: 'در انتظار اصلاح درخواست ارزیابی',
        salutation: 'متقاضی گرامی،',
        introParagraph:
          'درخواست ارزیابی جدید برای {{AssetName}} به شماره درخواست {{RequestNumber}} عودت داده شده است.',
        bannerContent:
          'اقدام مورد انتظار: جهت بررسی علت عدم پذیرش به کارتابل خود در سامانه سمپا مراجعه نموده و پس از اعمال اصلاحات نسبت به ارسال مجدد درخواست اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'نام شخص عودت دهنده', value: '{{ApplicantManagerName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (عودت درخواست ارزیابی)',
            value: '{{DeclineDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        ApplicantManagerName: { type: 'string' },
        DeclineDateTime: { type: 'string' },
        LatestRequestComment: { type: 'string' },
        RequestUrl: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssetName: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'ApplicantManagerName',
        'DeclineDateTime',
        'LatestRequestComment',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'b2f8b445-397c-4757-a951-96e8a49387cb',
    code: 'ASSESSMENT_REQUEST_SAM_REVIEW_ACCEPTED',
    name: 'Assessment Request SAM Review Accepted',
    nameFa: 'اعلام تأیید بازبینی توسط سرپرست لایه',
    description:
      'Notifies CISO/STO when the Security Assessment Manager has accepted a layer review.',
    dataSchema: buildDataSchema({
      subject: 'SAM Review Accepted',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'تأیید بازبینی توسط سرپرست لایه',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'تأیید بازبینی توسط سرپرست لایه {{AssessmentLayer}}',
        subtitleText: 'اطلاع‌رسانی به مدیر امنیت / ناظر ارشد امنیت',
        salutation: 'مدیر امنیت / ناظر ارشد امنیت گرامی،',
        introParagraph:
          'فرآیند ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} مورد تائید ناظر و سرپرست ارزیابی لایه قرار گرفت.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده نتایج ارزیابی انجام شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تعیین تکلیف درخواست جهت انتشار گزارش ارزیابی اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (تائید سرپرست)',
            value: '{{LayerAssessmentReviewAcceptBySAMDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentReviewAcceptBySAMDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentReviewAcceptBySAMDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'd8547eed-bae6-4395-b2c9-f32a0b3da6df',
    code: 'ASSESSMENT_REQUEST_LAYER_REMEDIATION_SUBMITTED_FOR_REVIEW',
    name: 'Assessment Request Layer Remediation Submitted for Review',
    nameFa: 'اعلام ارسال رفع آسیب‌پذیری برای بررسی',
    description:
      'Notifies the Applicant Manager when the Applicant has submitted a remediation for supervisor review.',
    dataSchema: buildDataSchema({
      subject: 'Remediation Submitted for Review',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'ارسال اقدامات رفع آسیب‌پذیری برای بررسی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'رفع آسیب‌پذیری های لایه {{AssessmentLayer}} ',
        subtitleText: 'در انتظار بررسی نحوه رفع آسیب پذیری‌ها توسط مدیر متقاضی',
        salutation: 'مدیر متقاضی گرامی،',
        introParagraph:
          'رفع آسیب پذیری‌های اعلام شده برای {{AssetName}} در شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} انجام شده و درخواست ارزیابی مجدد به شما ارجاع شده است.',
        bannerContent:
          'اقدام مورد انتظار: برای بررسی نحوه رفع آسیب پذیری‌ها توسط متقاضی به کارتابل خود در سامانه سمپا مراجعه نموده و در صورت تامین الزامات، نسبت به تائید درخواست اقدام فرمایید. ',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایخ مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (ارسال آسیب پذیری‌های رفع شده)',
            value: '{{RemediateLayerVulnerabilitiesFinalizeDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        RemediateLayerVulnerabilitiesFinalizeDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'RemediateLayerVulnerabilitiesFinalizeDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'd8d8c5ed-e7ab-4ea1-b4a9-42673e108e92',
    code: 'ASSESSMENT_REQUEST_LAYER_REVIEW_CHANGES_REQUIRED',
    name: 'Assessment Request Layer Review Changes Required',
    nameFa: 'اعلام نیاز به تغییرات در بازبینی لایه ارزیابی',
    description:
      'Notifies the Security Assessment Manager when changes are required on a layer review.',
    dataSchema: buildDataSchema({
      subject: 'Layer Review — Changes Required',
      templateHtml: buildEmailTemplate({
        negative: true,
        documentTitle: 'بازبینی لایه - نیازمند اصلاح',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'عودت ارزیابی امنیتی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار بازبینی مجدد توسط سرپرست',
        salutation: 'سرپرست لایه گرامی،',
        introParagraph:
          'ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} در لایه {{AssessmentLayer}} توسط مدیر امنیت عودت داده شده است.',
        bannerContent:
          'اقدام مورد انتظار: جهت بررسی مجدد و مشاهده ملاحظات ثبت شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تعیین تکلیف درخواست اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (عودت درخواست توسط مدیر امنیت)',
            value: '{{LayerAssessmentReviewNeedModificationsDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentReviewNeedModificationsDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentReviewNeedModificationsDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'dc270efc-c03d-4ea6-835f-fa09c6e0a1fc',
    code: 'ASSESSMENT_REQUEST_SECURITY_DISAPPROVED',
    name: 'Assessment Request Security Disapproved',
    nameFa: 'عدم تأیید درخواست ارزیابی توسط امنیت',
    description:
      'Notifies the Applicant Manager when an assessment request is disapproved by the security team.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Request Disapproved by Security',
      templateHtml: buildEmailTemplate({
        negative: true,
        documentTitle: 'عدم تأیید درخواست ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'عدم تأیید درخواست ارزیابی',
        subtitleText: 'اطلاع‌رسانی به مدیر متقاضی',
        salutation: 'مدیر متقاضی گرامی،',
        introParagraph:
          'درخواست ارزیابی {{AssetName}} به شماره درخواست {{RequestNumber}} مورد تائید امنیت قرار نگرفت. ',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده ملاحظات ارائه شده به کارتابل خود در سامانه سمپا مراجعه نموده و پس از بررسی آنها، نسبت به ارسال مجدد درخواست اقدام فرمایید.',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (عدم تائید درخواست)',
            value: '{{DisapproveDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        DisapproveDateTime: { type: 'string' },
        LatestRequestComment: { type: 'string' },
        ApplicantName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssetName: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'DisapproveDateTime',
        'LatestRequestComment',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'e2697395-28cb-4208-97ab-cf54877bab4e',
    code: 'ASSESSMENT_REQUEST_LAYER_REMEDIATION_DECLINED',
    name: 'Assessment Request Layer Remediation Declined',
    nameFa: 'اعلام رد رفع آسیب‌پذیری لایه توسط CISO/STO',
    description:
      'Notifies CISO/STO when a remediation for an assessment layer has been declined.',
    dataSchema: buildDataSchema({
      subject: 'Layer Remediation Declined',
      templateHtml: buildEmailTemplate({
        negative: true,
        documentTitle: 'رد اقدامات رفع آسیب‌پذیری لایه',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'عدم پذیرش نتایج گزارش ارزیابی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار اقدام مدیر امنیت',
        salutation: 'مدیر امنیت / ناظر ارشد امنیت گرامی',
        introParagraph:
          'نتایج ارزیابی {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} به دلیل عدم پذیرش توسط مسئول متقاضی به شما ارجاع شده است.',
        bannerContent:
          'اقدام مورد انتظار: جهت مشاهده علت عدم پذیرش نتایج گزارش ارزیابی به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تعیین تکلیف نتایج گزارش اقدام فرمایید.',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه(های) مورد ارزیابی', value: '{{AssessmentLayers}}' },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (عدم پذیرش نتایج گزارش ارزیابی)',
            value: '{{RemediateLayerVulnerabilitiesDeclineDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        RemediateLayerVulnerabilitiesDeclineDateTime: { type: 'string' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        ApplicantName: { type: 'string' },
        AssessmentLayers: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'RemediateLayerVulnerabilitiesDeclineDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'e5fcc0be-5a61-4a4e-b293-28c193dd81bb',
    code: 'ASSESSMENT_REQUEST_SAM_REVIEW_NEED_MODIFICATIONS',
    name: 'Assessment Request SAM Review Needs Modifications',
    nameFa: 'اعلام نیاز به اصلاح بازبینی توسط سرپرست',
    description:
      'Notifies the Supervisor when the SAM review requires modifications.',
    dataSchema: buildDataSchema({
      subject: 'SAM Review — Modifications Required',
      templateHtml: buildEmailTemplate({
        negative: true,
        documentTitle:
          'نتیجه بازبینی مدیر امنیت / کارشناس ارشد امنیت - نیازمند اصلاح',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'عودت ارزیابی امنیتی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار بررسی مجدد نتایج ارزیابی توسط سرپرست',
        salutation: 'سرپرست گرامی،',
        introParagraph:
          'ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} در لایه {{AssessmentLayer}} توسط مدیر امنیت عودت داده شده است.',
        bannerContent:
          'اقدام مورد انتظار: جهت بررسی مجدد و مشاهده ملاحظات ثبت شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تعیین تکلیف موارد مطالبه شده اقدام فرمایید.',
        detailsTitle: 'مشخصات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (عودت درخواست توسط مدیر امنیت)',
            value: '{{LayerAssessmentReviewNeedModificationsBySAMDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentReviewNeedModificationsBySAMDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentReviewNeedModificationsBySAMDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'ea72e9c1-072e-41df-98eb-208c616e4579',
    code: 'ASSESSMENT_REQUEST_SUPERVISOR_ACCEPTANCE_PENDING',
    name: 'Assessment Request Supervisor Acceptance Pending',
    nameFa: 'در انتظار تأیید سرپرست لایه ارزیابی',
    description:
      'Notifies the Supervisor that their acceptance is pending for a completed assessment layer.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Layer — Supervisor Acceptance Pending',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'در انتظار تأیید سرپرست',
        brand: 'سامانه مدیریت ارزیابی امنیتی (سمپا)',
        titleText: 'تکمیل ارزیابی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار تائید ناظر ',
        salutation: 'ناظر گرامی،',
        introParagraph:
          'نتایج ارزیابی {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} توسط ارزیاب لایه تکمیل و برای اظهار نظر به شما ارجاع شده است.',
        bannerContent:
          '.اقدام موردنیاز: برای مشاهده نتایج ارزیابی انجام شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به بررسی درخواست اقدام فرمایید.',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (تکمیل ارزیابی توسط ارزیاب)',
            value: '{{AssessmentCompletedDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssessmentCompletedDateTime: { type: 'string' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        ApplicantName: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'AssessmentCompletedDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'f30e4f2d-852c-4935-a38d-1991621bcc23',
    code: 'ASSESSMENT_REQUEST_LAYER_REOPENED',
    name: 'Assessment Request Layer Reopened',
    nameFa: 'بازگشایی لایه ارزیابی',
    description:
      'Notifies the Supervisor when an assessment layer has been reopened.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Layer Reopened',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'بازگشایی لایه ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'فعالسازی مجدد لایه ارزیابی {{AssessmentLayer}}',
        subtitleText: 'در انتظار اقدام سرپرست',
        salutation: 'سرپرست گرامی،',
        introParagraph:
          'ارزیابی لایه {{AssessmentLayer}} برای {{AssetName}} به شماره درخواست {{RequestNumber}} مجددا توسط مدیر امنیت / ناظر ارشد امنیت فعال شده است.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده درخواست فعال شده به کارتابل خود در سامانه سمپا مراجعه نموده و با بررسی ملاحظات نسبت به تعیین تکلیف نحوه ادامه درخواست ارزیابی اقدام فرمایید.',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه مورد ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (فعال سازی مجدد ارزیابی لایه)',
            value: '{{LayerAssessmentFulfilledReinstateDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentFulfilledReinstateDateTime: { type: 'string' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        ApplicantName: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentFulfilledReinstateDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'ff8cf81b-5948-4ebf-8282-126552d75e1b',
    code: 'ASSESSMENT_REQUEST_CLOSED',
    name: 'Assessment Request Closed',
    nameFa: 'اعلام بسته شدن درخواست ارزیابی',
    description:
      'Notifies all relevant stakeholders when an assessment request is closed.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Request Closed',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'بسته شدن درخواست ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'اختتام درخواست ارزیابی',
        subtitleText: 'اطلاع‌رسانی',
        salutation: 'متقاضی و مدیر متقاضی گرامی،',
        introParagraph:
          'درخواست ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} اختتام یافت.',
        bannerContent:
          'اقدام مورد انتظار: جهت مشاهده نتایج نهایی درخواست ارزیابی. به کارتابل خود در سامانه سمپا مراجعه نمایید.',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (اختتام درخواست)',
            value: '{{ClosureDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        ClosureDateTime: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssetName: { type: 'string' },
      },
      templateDataRequired: ['RequestNumber', 'ClosureDateTime'],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'a1cee9cb-4178-4f01-ba82-3ac3b92a7bba',
    code: 'ASSESSMENT_REQUEST_SUPERVISOR_ACCEPTANCE',
    name: 'Assessment Request Supervisor Acceptance',
    nameFa: 'اعلام اتمام ارزیابی و انتظار برای تأیید سرپرست',
    description:
      'Notifies an assigned Supervisor when assessment on a layer has been completed and is waiting for their acceptance.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Completed — Supervisor Acceptance Required',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'نیازمند تأیید سرپرست',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'تکمیل ارزیابی لایه {{AssessmentLayer}}',
        subtitleText: 'در انتظار تائید ناظر',
        salutation: 'ناظر گرامی،',
        introParagraph:
          ' ارزیابی امنیتی {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} توسط ارزیاب تکمیل شده است',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده نتایج ارزیابی، به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت به تعیین تکلیف درخواست اقدام فرمایید.',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه(های) مورد ارزیابی', value: '{{AssessmentLayers}}' },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (اعلام اتمام ارزیابی)',
            value: '{{OnboardingFinalizeSpecsDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        OnboardingFinalizeSpecsDateTime: { type: 'string' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        ApplicantName: { type: 'string' },
        AssessmentLayers: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'OnboardingFinalizeSpecsDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: '6887c478-2bb6-4526-b5fe-f082df62d586',
    code: 'ASSESSMENT_REQUEST_LAYER_REMEDIATION_ACCEPTED',
    name: 'Assessment Request Layer Remediation Accepted',
    nameFa: 'اعلام تأیید اصلاحات و آمادگی لایه ارزیابی برای ارزیابی مجدد',
    description:
      'Notifies the assigned Auditors when the Supervisor accepts the remediation of an assessment layer and the layer is ready for reassessment.',
    dataSchema: buildDataSchema({
      subject: 'Remediation Accepted — Layer Ready for Reassessment',
      templateHtml: buildEmailTemplate({
        negative: false,
        documentTitle: 'تأیید اقدامات رفع آسیب‌پذیری',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'تأیید ارزیابی مجدد لایه {{AssessmentLayer}} ',
        subtitleText: 'در انتظار ارزیابی مجدد توسط ارزیاب',
        salutation: 'ارزیاب گرامی،',
        introParagraph:
          'درخواست ارزیابی مجدد برای {{AssetName}} به شماره درخواست {{RequestNumber}} برای لایه {{AssessmentLayer}} توسط ناظر لرزیلبی لایه مورد تائید قرار گرفت.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده آسیب پذیری‌های رفع شده به کارتابل خود در سامانه سمپا مراجعه نموده و نسبت ارزیابی مجدد لایه اقدام فرمایید.',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          { label: 'لایه(های) مورد ارزیابی', value: '{{AssessmentLayers}}' },
          {
            label: 'واحد سازمانی متقاضی درخواست ارزیابی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'نام متقاضی درخواست ارزیابی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان آخرین اقدام (تائید ارزیابی مجدد)',
            value: '{{ReviewLayerRemediatesAcceptDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        ReviewLayerRemediatesAcceptDateTime: { type: 'string' },
        Applicant: {
          type: 'object',
          properties: { OrganizationUnit: { type: 'string' } },
          required: ['OrganizationUnit'],
        },
        ApplicantName: { type: 'string' },
        AssessmentLayers: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssetName',
        'AssetBaseline',
        'AssessmentLayer',
        'ReviewLayerRemediatesAcceptDateTime',
      ],
    }),
  },
  {
    ...BASE_ENTRY,
    id: 'b4c72e91-3f5d-4a8b-9e1c-0d7f83a2c564',
    code: 'ASSESSMENT_REQUEST_CANCELLED',
    name: 'Assessment Request Cancelled',
    nameFa: 'اعلام لغو درخواست ارزیابی توسط CISO/STO',
    description:
      'Notifies the Applicant and Applicant Manager when an in-progress assessment request has been cancelled by CISO or STO. All assessment layers are simultaneously moved to the cancelled state.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Request Cancelled',
      templateHtml: buildEmailTemplate({
        negative: true,
        documentTitle: 'لغو درخواست ارزیابی',
        brand: 'سامانه مدیریت و پایش امنیت (سمپا)',
        titleText: 'لغو درخواست ارزیابی',
        subtitleText: 'اطلاع‌رسانی',
        salutation: 'متقاضی و مدیر متقاضی گرامی،',
        introParagraph:
          'درخواست ارزیابی برای {{AssetName}} به شماره درخواست {{RequestNumber}} لغو گردید.',
        bannerContent:
          'اقدام مورد انتظار: برای مشاهده علت لغو درخواست، به کارتابل خود در سامانه سمپا مراجعه نمایید.',
        detailsTitle: 'جزئیات درخواست',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'نام و نسخه مبنای دارایی مورد ارزیابی',
            value: '{{AssetName}} ({{AssetBaseline}})',
          },
          {
            label: 'تاریخ و زمان آخرین اقدام (لغو درخواست)',
            value: '{{CancellationDateTime}}',
          },
        ],
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        CancellationDateTime: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssetName: { type: 'string' },
      },
      templateDataRequired: ['RequestNumber', 'CancellationDateTime'],
    }),
  },
];

export const EventTypeSeeder = async (datasource: DataSource) => {
  const repository = datasource.getRepository(EventType);

  for (const element of eventTypes) {
    const record = await repository.findOne({
      where: {
        id: element.id,
        code: element.code,
      },
    });

    if (record) {
      repository.merge(record, element);
      await repository.save(record);
      continue;
    }

    await repository.save(element);
  }

  return true;
};
