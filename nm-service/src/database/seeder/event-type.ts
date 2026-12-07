import { ProviderTypeEnum } from 'src/common/enums/provider-type.enum';
import { ScheduleCronType } from 'src/common/enums/schedule-cron-type.enum';
import { EventType } from 'src/event-type/entities/event-type.entity';
import { DataSource } from 'typeorm';

function buildEmailTemplate(opts: {
  titleText: string;
  subtitleText: string;
  accentColor: string;
  bannerColor: string;
  bannerBorderColor: string;
  salutation: string;
  introParagraph: string;
  bannerContent: string;
  detailRows: { label: string; value: string }[];
  closingNote: string;
}): string {
  const EMAIL_FONT = "'B Nazanin', Tahoma, serif";

  const rows = opts.detailRows
    .map(
      (r, i) =>
        `<tr style="background-color:${i % 2 === 0 ? '#f7f9fb' : '#ffffff'};" dir="rtl">` +
        `<td dir="rtl" align="right" style="width:32%;padding:13px 16px;border-bottom:1px solid #e3e8ee;font-family:${EMAIL_FONT};font-size:16px;font-weight:600;color:#526174;text-align:right;direction:rtl;">${r.label}</td>` +
        `<td dir="rtl" align="right" style="padding:13px 16px;border-bottom:1px solid #e3e8ee;font-family:${EMAIL_FONT};font-size:16px;color:#263746;text-align:right;direction:rtl;">${r.value}</td>` +
        `</tr>`,
    )
    .join('');

  return (
    `<!DOCTYPE html><html lang="fa" dir="rtl"><head>` +
    `<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">` +
    `<title>${opts.titleText}</title>` +
    `<style type="text/css">` +
    `html,body{margin:0!important;padding:0!important;width:100%!important;min-width:100%!important;` +
    `font-family:${EMAIL_FONT}!important;background-color:#eef2f6!important;` +
    `direction:rtl!important;text-align:right!important;` +
    `-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}` +
    `table{border-collapse:collapse!important;border-spacing:0!important;mso-table-lspace:0pt;mso-table-rspace:0pt;}` +
    `td,th{overflow-wrap:break-word;word-wrap:break-word;direction:rtl;}` +
    `body>table{width:100%!important;max-width:100%!important;margin:0!important;}` +
    `p,h1,h2,td{font-family:${EMAIL_FONT}!important;direction:rtl;text-align:right;}` +
    `@media only screen and (max-width:600px){` +
    `.px-band{padding-left:20px!important;padding-right:20px!important;}` +
    `h1{font-size:24px!important;line-height:32px!important;}}` +
    `</style></head>` +
    `<body dir="rtl" style="margin:0;padding:0;background-color:#eef2f6;font-family:${EMAIL_FONT};color:#263746;direction:rtl;text-align:right;">` +
    // Top accent bar
    `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background-color:${opts.accentColor};">` +
    `<tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr></table>` +
    // Header band
    `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background-color:${opts.accentColor};">` +
    `<tr><td class="px-band" dir="rtl" align="right" style="padding:32px 40px;text-align:right;direction:rtl;font-family:${EMAIL_FONT};">` +
    `<p dir="rtl" style="margin:0 0 8px;font-size:15px;font-weight:700;letter-spacing:0;color:#ffffff;text-align:right;">سامانه مدیریت ارزیابی امنیتی (سمپا)</p>` +
    `<h1 dir="rtl" style="margin:0;font-size:26px;font-weight:700;color:#ffffff;line-height:1.5;text-align:right;">${opts.titleText}</h1>` +
    `<p dir="rtl" style="margin:10px 0 0;font-size:17px;color:#ffffff;text-align:right;">${opts.subtitleText}</p>` +
    `</td></tr></table>` +
    // Content band
    `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background-color:#ffffff;">` +
    `<tr><td class="px-band" dir="rtl" align="right" style="padding:36px 40px 12px;text-align:right;direction:rtl;font-family:${EMAIL_FONT};">` +
    `<p dir="rtl" style="margin:0 0 20px;font-size:18px;font-weight:600;color:#263746;text-align:right;">${opts.salutation}</p>` +
    // Notification banner
    `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background-color:${opts.bannerColor};border-right:5px solid ${opts.bannerBorderColor};">` +
    `<tr><td dir="rtl" align="right" style="padding:16px 20px;font-family:${EMAIL_FONT};font-size:18px;line-height:1.8;color:#263746;text-align:right;direction:rtl;">${opts.bannerContent}</td></tr></table>` +
    `<p dir="rtl" style="margin:24px 0 8px;font-family:${EMAIL_FONT};font-size:18px;line-height:1.8;color:#263746;text-align:right;">${opts.introParagraph}</p>` +
    `</td></tr>` +
    // Details table
    `<tr><td class="px-band" dir="rtl" style="padding:8px 40px 32px;text-align:right;direction:rtl;">` +
    `<h2 dir="rtl" style="margin:0 0 14px;font-family:${EMAIL_FONT};font-size:20px;font-weight:700;color:${opts.accentColor};padding-bottom:10px;border-bottom:3px solid ${opts.accentColor};text-align:right;">جزئیات درخواست</h2>` +
    `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;border:1px solid #e3e8ee;direction:rtl;">` +
    rows +
    `</table>` +
    `<p dir="rtl" style="margin:20px 0 0;font-family:${EMAIL_FONT};font-size:16px;line-height:1.8;color:#687789;text-align:right;">${opts.closingNote}</p>` +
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
  // ─── 01. SAM Acceptance ──────────────────────────────────────────────────
  {
    ...BASE_ENTRY,
    id: '017f94da-0f13-4abb-a36d-011ffe69baff',
    code: 'ASSESSMENT_REQUEST_SAM_ACCEPTANCE',
    name: 'Assessment Request SAM Acceptance',
    nameFa:
      'اعلام اتمام ارزیابی لایه و انتظار برای تأیید مسئول مدیریت ارزیابی امنیتی',
    description:
      'Notifies the Security Assessment Manager when assessment on a layer has been completed and is waiting for their acceptance.',
    dataSchema: buildDataSchema({
      subject: 'Assessment Completed — SAM Acceptance Required',
      templateHtml: buildEmailTemplate({
        titleText: 'اتمام ارزیابی',
        subtitleText: 'در انتظار تأیید مسئول مدیریت ارزیابی امنیتی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'مسئول مدیریت ارزیابی امنیتی گرامی،',
        bannerContent:
          '<strong>اقدام موردنیاز:</strong> ارزیابی لایه <strong>{{AssessmentLayer}}</strong> برای درخواست شماره <strong>{{RequestNumber}}</strong> به پایان رسیده و در انتظار تأیید شماست.',
        introParagraph:
          'لطفاً جزئیات ارزیابی تکمیل‌شده را در ادامه بررسی کرده و تأیید خود را در سامپا ثبت کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان تکمیل',
            value: '{{LayerAssessmentCompletedAcceptDateTime}}',
          },
        ],
        closingNote:
          'برای بررسی ارزیابی تکمیل‌شده و انجام اقدام لازم جهت تأیید، به درخواست مربوطه در سامپا مراجعه کنید.',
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

  // ─── 02. Layer Review Needs Modifications ────────────────────────────────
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
        titleText: 'نیاز به اصلاح بازبینی ارزیابی',
        subtitleText: 'اطلاع‌رسانی درخواست ارزیابی',
        accentColor: '#c0392b',
        bannerColor: '#fdf3f3',
        bannerBorderColor: '#c0392b',
        salutation: 'مسئول مدیریت ارزیابی امنیتی گرامی،',
        bannerContent:
          '<strong>نیازمند توجه:</strong> بازبینی لایه <strong>{{AssessmentLayer}}</strong> انجام شده و نیازمند اصلاح است. لطفاً ارزیابی را بررسی کرده و اقدامات لازم را انجام دهید.',
        introParagraph: 'درخواست ارزیابی زیر نیازمند بررسی و اقدام شماست:',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان بازبینی',
            value: '{{LayerAssessmentReviewNeedModificationsDateTime}}',
          },
        ],
        closingNote:
          'لطفاً موارد اصلاحی اعلام‌شده را بررسی کرده و اقدامات موردنیاز را در سامپا انجام دهید.',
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

  // ─── 03. Supervisor Assigned ─────────────────────────────────────────────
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
        titleText: 'تخصیص سرپرست ارزیابی',
        subtitleText: 'سامانه مدیریت ارزیابی امنیتی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'سرپرست گرامی،',
        bannerContent:
          '<strong>اطلاع‌رسانی تخصیص:</strong> شما به‌عنوان سرپرست لایه <strong>{{AssessmentLayer}}</strong> منصوب شده‌اید.',
        introParagraph: 'لطفاً جزئیات درخواست ارزیابی را در ادامه بررسی کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          { label: 'نام متقاضی', value: '{{ApplicantName}}' },
          {
            label: 'واحد سازمانی متقاضی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          {
            label: 'تاریخ و زمان ثبت درخواست',
            value: '{{SubmissionDateTime}}',
          },
        ],
        closingNote:
          'برای بررسی درخواست و انجام مسئولیت‌های مربوط به سرپرستی، به سامپا مراجعه کنید.',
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

  // ─── 04. Layer Report Referred for Remediation ───────────────────────────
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
        titleText: 'گزارش ارزیابی - نیازمند رفع آسیب‌پذیری',
        subtitleText: 'اقدام موردنیاز از سوی متقاضی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'متقاضی گرامی،',
        bannerContent:
          '<strong>نیازمند رفع آسیب‌پذیری:</strong> گزارش ارزیابی لایه <strong>{{AssessmentLayer}}</strong> از درخواست شماره <strong>{{RequestNumber}}</strong> صادر شده و برای رفع آسیب‌پذیری به شما ارجاع داده شده است.',
        introParagraph:
          'لطفاً جزئیات گزارش را در ادامه بررسی کرده و فرایند رفع آسیب‌پذیری را در سامپا پیگیری کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان ارجاع',
            value: '{{LayerReportIssuedReferDateTime}}',
          },
        ],
        closingNote:
          'برای مشاهده گزارش ارزیابی و آغاز مراحل رفع آسیب‌پذیری، به سامپا مراجعه کنید.',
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

  // ─── 05. Auditor Assigned ────────────────────────────────────────────────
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
        titleText: 'تخصیص ارزیاب ارزیابی',
        subtitleText: 'سامانه مدیریت ارزیابی امنیتی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'ارزیاب گرامی،',
        bannerContent:
          '<strong>اطلاع‌رسانی تخصیص:</strong> شما به‌عنوان ارزیاب لایه <strong>{{AssessmentLayer}}</strong> منصوب شده‌اید.',
        introParagraph: 'لطفاً جزئیات درخواست ارزیابی را در ادامه بررسی کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          { label: 'نام متقاضی', value: '{{ApplicantName}}' },
          {
            label: 'واحد سازمانی متقاضی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          {
            label: 'تاریخ و زمان ثبت درخواست',
            value: '{{SubmissionDateTime}}',
          },
        ],
        closingNote:
          'برای مشاهده جزئیات درخواست و آغاز فرایند ارزیابی، به سامپا مراجعه کنید.',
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

  // ─── 06. Layer Review Accepted ───────────────────────────────────────────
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
        titleText: 'تأیید بازبینی لایه ارزیابی',
        subtitleText: 'اطلاع‌رسانی وضعیت درخواست ارزیابی به مدیر متقاضی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'مدیر متقاضی گرامی،',
        bannerContent:
          '<strong>بازبینی تأیید شد:</strong> مسئول مدیریت ارزیابی امنیتی، بازبینی لایه <strong>{{AssessmentLayer}}</strong> از درخواست شماره <strong>{{RequestNumber}}</strong> را تأیید کرده است.',
        introParagraph: 'جزئیات ارزیابی در ادامه ارائه شده است.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان تأیید',
            value: '{{LayerAssessmentReviewAcceptDateTime}}',
          },
        ],
        closingNote:
          'برای مشاهده جزئیات بیشتر این درخواست ارزیابی، به سامپا مراجعه کنید.',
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

  // ─── 07. Onboarding Finalized ────────────────────────────────────────────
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
        titleText: 'پایان جلسه شناخت و آغاز ارزیابی',
        subtitleText: 'فرایند ارزیابی آماده شروع است',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'متقاضی و اعضای تیم ارزیابی گرامی،',
        bannerContent:
          '<strong>آغاز ارزیابی:</strong> جلسه شناخت مربوط به درخواست شماره <strong>{{RequestNumber}}</strong> نهایی شده است و فرایند ارزیابی آغاز می‌شود.',
        introParagraph: 'جزئیات ارزیابی در ادامه ارائه شده است.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          { label: 'لایه‌های ارزیابی', value: '{{AssessmentLayers}}' },
          {
            label: 'تاریخ و زمان نهایی‌سازی جلسه شناخت',
            value: '{{OnboardingFinalizeSpecsDateTime}}',
          },
        ],
        closingNote:
          'برای پیگیری روند پیشرفت این درخواست ارزیابی، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssessmentLayers: { type: 'string' },
        OnboardingFinalizeSpecsDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssetName',
        'AssetBaseline',
        'AssessmentLayers',
        'OnboardingFinalizeSpecsDateTime',
      ],
    }),
  },

  // ─── 08. Layer Review Finished ───────────────────────────────────────────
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
        titleText: 'اتمام بازبینی لایه ارزیابی',
        subtitleText: 'اطلاع‌رسانی به ذی‌نفعان درخواست ارزیابی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'ذی‌نفعان محترم ارزیابی،',
        bannerContent:
          '<strong>بازبینی تکمیل شد:</strong> بازبینی لایه <strong>{{AssessmentLayer}}</strong> از درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> به پایان رسیده است.',
        introParagraph: 'جزئیات بازبینی در ادامه ارائه شده است.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان اتمام بازبینی',
            value: '{{LayerAssessmentReviewFinishDateTime}}',
          },
        ],
        closingNote:
          'برای مشاهده جزئیات بیشتر این درخواست ارزیابی، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentReviewFinishDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerAssessmentReviewFinishDateTime',
      ],
    }),
  },
  // ─── 09. Layer Reassessment Requested ────────────────────────────────────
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
        titleText: 'درخواست ارزیابی مجدد لایه',
        subtitleText: 'اقدام موردنیاز از سوی سرپرست ارزیابی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'سرپرست ارزیابی گرامی،',
        bannerContent:
          '<strong>درخواست ارزیابی مجدد:</strong> ارزیابی مجدد لایه <strong>{{AssessmentLayer}}</strong> از درخواست شماره <strong>{{RequestNumber}}</strong> درخواست شده است.',
        introParagraph:
          'لطفاً جزئیات زیر را بررسی کرده و فرایند ارزیابی مجدد را در سامپا انجام دهید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان درخواست',
            value: '{{LayerReEvaluationRequestedDateTime}}',
          },
        ],
        closingNote:
          'برای بررسی درخواست ارزیابی مجدد و انجام اقدامات مربوطه، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerReEvaluationRequestedDateTime: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AssessmentLayer',
        'AssetName',
        'AssetBaseline',
        'LayerReEvaluationRequestedDateTime',
      ],
    }),
  },

  // ─── 10. SAM Assigned ────────────────────────────────────────────────────
  {
    ...BASE_ENTRY,
    id: '649b5ab8-b29b-4ad0-9e89-e844461dcdf2',
    code: 'ASSESSMENT_REQUEST_SAM_ASSIGNED',
    name: 'Assessment Request SAM Assigned',
    nameFa: 'اعلام تخصیص مسئول مدیریت ارزیابی امنیتی',
    description:
      'Notifies the Security Assessment Manager when they are assigned to an assessment layer.',
    dataSchema: buildDataSchema({
      subject: 'You Have Been Assigned as Security Assessment Manager',
      templateHtml: buildEmailTemplate({
        titleText: 'تخصیص مسئول مدیریت ارزیابی امنیتی',
        subtitleText: 'سامانه مدیریت ارزیابی امنیتی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'مسئول مدیریت ارزیابی امنیتی گرامی،',
        bannerContent:
          '<strong>اطلاع‌رسانی تخصیص:</strong> شما به‌عنوان مسئول مدیریت ارزیابی امنیتی منصوب شده‌اید.',
        introParagraph: 'لطفاً جزئیات درخواست ارزیابی را در ادامه بررسی کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          { label: 'نام متقاضی', value: '{{ApplicantName}}' },
          {
            label: 'واحد سازمانی متقاضی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          {
            label: 'تاریخ و زمان ثبت درخواست',
            value: '{{SubmissionDateTime}}',
          },
        ],
        closingNote:
          'برای بررسی درخواست و انجام مسئولیت‌های مربوط به نقش مسئول مدیریت ارزیابی، به سامپا مراجعه کنید.',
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

  // ─── 11. Layer Remediation Rejected ──────────────────────────────────────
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
        titleText: 'رد درخواست رفع آسیب‌پذیری',
        subtitleText: 'اقدام موردنیاز از سوی متقاضی',
        accentColor: '#c0392b',
        bannerColor: '#fdf3f3',
        bannerBorderColor: '#c0392b',
        salutation: 'متقاضی گرامی،',
        bannerContent:
          '<strong>درخواست رفع آسیب‌پذیری رد شد:</strong> درخواست شما برای رفع آسیب‌پذیری لایه <strong>{{AssessmentLayer}}</strong> از درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> رد شده است.',
        introParagraph:
          'لطفاً جزئیات رد درخواست را در ادامه بررسی کرده و اصلاحات لازم را انجام دهید و مجدداً در سامپا ارسال کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان رد درخواست',
            value: '{{RemediateLayerVulnerabilitiesDeclineDateTime}}',
          },
        ],
        closingNote:
          'برای مشاهده علت رد درخواست و ارسال مجدد اطلاعات اصلاح‌شده، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        RemediateLayerVulnerabilitiesDeclineDateTime: { type: 'string' },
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

  // ─── 12. Assessment Request Submitted ────────────────────────────────────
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
        titleText: 'درخواست ارزیابی - نیازمند تأیید',
        subtitleText: 'درخواست ارزیابی جدید در انتظار تأیید شماست',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'مدیر متقاضی گرامی،',
        bannerContent:
          '<strong>نیازمند تأیید:</strong> درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> توسط <strong>{{ApplicantName}}</strong> ثبت شده و در انتظار تأیید شماست.',
        introParagraph:
          'لطفاً جزئیات درخواست را در ادامه بررسی کرده و اقدام لازم برای تأیید آن را در سامپا انجام دهید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'متقاضی', value: '{{ApplicantName}}' },
          {
            label: 'تاریخ و زمان ثبت درخواست',
            value: '{{SubmissionDateTime}}',
          },
        ],
        closingNote:
          'لطفاً در اولین فرصت به درخواست ارزیابی ثبت‌شده در سامپا مراجعه و آن را بررسی کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        ApplicantName: { type: 'string' },
        SubmissionDateTime: { type: 'string' },
        RequestUrl: { type: 'string', format: 'uri' } as any,
      },
      templateDataRequired: [
        'RequestNumber',
        'ApplicantName',
        'SubmissionDateTime',
        'RequestUrl',
      ],
    }),
  },

  // ─── 13. Assessment Request Accepted ─────────────────────────────────────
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
        titleText: 'پذیرش درخواست ارزیابی',
        subtitleText: 'درخواست شما برای انجام ارزیابی پذیرفته شده است',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'متقاضی و مدیر متقاضی گرامی،',
        bannerContent:
          '<strong>درخواست پذیرفته شد:</strong> درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> در تاریخ و زمان <strong>{{AcceptionDateTime}}</strong> برای ارزیابی در لایه‌های مشخص‌شده در ادامه پذیرفته شده است. جلسه شناخت به‌زودی با شما هماهنگ خواهد شد.',
        introParagraph: 'جزئیات پذیرش درخواست در ادامه ارائه شده است.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'تاریخ و زمان پذیرش', value: '{{AcceptionDateTime}}' },
          { label: 'لایه‌های ارزیابی', value: '{{AssessmentLayers}}' },
        ],
        closingNote:
          'اطلاعات تکمیلی مربوط به جلسه شناخت در زمان مناسب به شما اعلام خواهد شد.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AcceptionDateTime: { type: 'string' },
        AssessmentLayers: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'AcceptionDateTime',
        'AssessmentLayers',
      ],
    }),
  },

  // ─── 14. Submitted Approve ────────────────────────────────────────────────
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
        titleText: 'تأیید درخواست ارزیابی',
        subtitleText:
          'در انتظار تأیید امنیتی توسط مدیر امنیت / ناظر ارشد امنیت',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'مدیر امنیت / ناظر ارشد امنیت گرامی،',
        bannerContent:
          '<strong>نیازمند تأیید:</strong> درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> که توسط <strong>{{ApplicantName}}</strong> ثبت شده است، تأیید مدیر متقاضی را دریافت کرده و در انتظار تأیید امنیتی شماست.',
        introParagraph: 'لطفاً جزئیات درخواست را در ادامه بررسی کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'متقاضی', value: '{{ApplicantName}}' },
          {
            label: 'واحد سازمانی متقاضی',
            value: '{{Applicant.OrganizationUnit}}',
          },
          { label: 'تاریخ و زمان تأیید', value: '{{ApprovalDateTime}}' },
        ],
        closingNote:
          'برای بررسی درخواست و ثبت تأیید امنیتی، به سامپا مراجعه کنید.',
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
        RequestUrl: { type: 'string' } as any,
      },
      templateDataRequired: [
        'RequestNumber',
        'ApplicantName',
        'Applicant',
        'ApprovalDateTime',
      ],
    }),
  },

  // ─── 15. Assessment Reopened ──────────────────────────────────────────────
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
        titleText: 'بازگشایی درخواست ارزیابی',
        subtitleText: 'اطلاع‌رسانی به مسئول مدیریت ارزیابی امنیتی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'مسئول مدیریت ارزیابی امنیتی گرامی،',
        bannerContent:
          '<strong>درخواست بازگشایی شد:</strong> درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> در تاریخ و زمان <strong>{{ReopenDateTime}}</strong> مجدداً بازگشایی شده است.',
        introParagraph:
          'لطفاً درخواست را بررسی کرده و اقدامات لازم را در سامپا انجام دهید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'تاریخ و زمان بازگشایی', value: '{{ReopenDateTime}}' },
        ],
        closingNote:
          'برای بررسی درخواست بازگشایی‌شده و انجام اقدامات لازم، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        ReopenDateTime: { type: 'string' },
      },
      templateDataRequired: ['RequestNumber', 'ReopenDateTime'],
    }),
  },

  // ─── 16. Layer Report Issued Remark ──────────────────────────────────────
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
        titleText: 'ثبت ملاحظه برای گزارش لایه ارزیابی',
        subtitleText: 'اطلاع‌رسانی به مسئول مدیریت ارزیابی امنیتی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'مسئول مدیریت ارزیابی امنیتی گرامی،',
        bannerContent:
          '<strong>ملاحظه جدید ثبت شد:</strong> ملاحظه‌ای برای گزارش لایه <strong>{{AssessmentLayer}}</strong> از درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> ثبت شده است.',
        introParagraph:
          'لطفاً ملاحظه ثبت‌شده را بررسی کرده و اقدامات لازم را در سامپا انجام دهید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان ثبت ملاحظه',
            value: '{{LayerReportIssuedRemarkDateTime}}',
          },
        ],
        closingNote:
          'برای مشاهده ملاحظه و انجام اقدامات موردنیاز، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerReportIssuedRemarkDateTime: { type: 'string' },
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

  // ─── 17. Layer Final Review ───────────────────────────────────────────────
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
        titleText: 'لایه ارزیابی - نیازمند بررسی نهایی',
        subtitleText: 'اقدام موردنیاز از سوی مدیر امنیت / ناظر ارشد امنیت',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'مدیر امنیت / ناظر ارشد امنیت گرامی',
        bannerContent:
          '<strong>نیازمند بررسی نهایی:</strong> لایه <strong>{{AssessmentLayer}}</strong> از درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> برای بررسی نهایی به شما ارجاع شده است.',
        introParagraph:
          'لطفاً جزئیات ارزیابی را بررسی کرده و بررسی نهایی را در سامپا انجام دهید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان بررسی',
            value: '{{LayerAssessmentFinalReviewDateTime}}',
          },
        ],
        closingNote:
          'برای تکمیل بررسی نهایی این لایه ارزیابی، به سامپا مراجعه کنید.',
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

  // ─── 18. Auditor Feedback Provided ───────────────────────────────────────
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
        titleText: 'ثبت بازخورد درباره ارزیابی',
        subtitleText: 'اطلاع‌رسانی به ارزیاب',
        accentColor: '#c0392b',
        bannerColor: '#fdf3f3',
        bannerBorderColor: '#c0392b',
        salutation: 'ارزیاب گرامی،',
        bannerContent:
          '<strong>بازخورد ثبت شد:</strong> درباره فعالیت ارزیابی شما در لایه <strong>{{AssessmentLayer}}</strong> از درخواست شماره <strong>{{RequestNumber}}</strong> بازخوردی ثبت شده است. لطفاً بازخورد را بررسی کرده و موارد مطرح‌شده را پیگیری کنید.',
        introParagraph: 'لطفاً جزئیات بازخورد را در ادامه بررسی کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان ثبت بازخورد',
            value: '{{LayerAssessmentCompletedFeedbackDateTime}}',
          },
        ],
        closingNote:
          'برای مشاهده بازخورد و اعمال اصلاحات لازم در ارزیابی، به سامپا مراجعه کنید.',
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

  // ─── 19. Submitted Decline ────────────────────────────────────────────────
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
        titleText: 'رد درخواست ارزیابی',
        subtitleText: 'اطلاع‌رسانی به متقاضی',
        accentColor: '#c0392b',
        bannerColor: '#fdf3f3',
        bannerBorderColor: '#c0392b',
        salutation: 'متقاضی گرامی،',
        bannerContent:
          '<strong>درخواست رد شد:</strong> درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> توسط مدیر متقاضی رد شده است. لطفاً دلیل رد را بررسی کرده و درخواست را مجدداً ارسال کنید.',
        introParagraph: 'لطفاً جزئیات رد درخواست را در ادامه بررسی کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'نام مدیر متقاضی', value: '{{ApplicantManagerName}}' },
          { label: 'تاریخ و زمان رد درخواست', value: '{{DeclineDateTime}}' },
          { label: 'آخرین توضیح ثبت‌شده', value: '{{LatestRequestComment}}' },
        ],
        closingNote:
          'برای بررسی دلیل رد درخواست و ثبت مجدد آن، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        ApplicantManagerName: { type: 'string' },
        DeclineDateTime: { type: 'string' },
        LatestRequestComment: { type: 'string' },
        RequestUrl: { type: 'string' } as any,
      },
      templateDataRequired: [
        'RequestNumber',
        'ApplicantManagerName',
        'DeclineDateTime',
        'LatestRequestComment',
      ],
    }),
  },

  // ─── 20. SAM Review Accepted ──────────────────────────────────────────────
  {
    ...BASE_ENTRY,
    id: 'b2f8b445-397c-4757-a951-96e8a49387cb',
    code: 'ASSESSMENT_REQUEST_SAM_REVIEW_ACCEPTED',
    name: 'Assessment Request SAM Review Accepted',
    nameFa: 'اعلام تأیید بازبینی توسط مسئول مدیریت ارزیابی امنیتی',
    description:
      'Notifies CISO/STO when the Security Assessment Manager has accepted a layer review.',
    dataSchema: buildDataSchema({
      subject: 'SAM Review Accepted',
      templateHtml: buildEmailTemplate({
        titleText: 'تأیید بازبینی توسط مسئول مدیریت ارزیابی امنیتی',
        subtitleText: 'اطلاع‌رسانی به مدیر امنیت / ناظر ارشد امنیت',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'مدیر امنیت / ناظر ارشد امنیت گرامی،',
        bannerContent:
          '<strong>بازبینی توسط مسئول مدیریت ارزیابی تأیید شد:</strong> مسئول مدیریت ارزیابی امنیتی، بازبینی لایه <strong>{{AssessmentLayer}}</strong> از درخواست شماره <strong>{{RequestNumber}}</strong> را تأیید کرده است.',
        introParagraph: 'جزئیات تأیید در ادامه ارائه شده است.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان تأیید',
            value: '{{LayerAssessmentReviewAcceptBySAMDateTime}}',
          },
        ],
        closingNote:
          'برای مشاهده جزئیات بیشتر این درخواست ارزیابی، به سامپا مراجعه کنید.',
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
  // ─── 21. Layer Remediation Submitted for Review ───────────────────────────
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
        titleText: 'ارسال اقدامات رفع آسیب‌پذیری برای بررسی',
        subtitleText: 'اقدام موردنیاز از سوی مدیر متقاضی',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'مدیر متقاضی گرامی،',
        bannerContent:
          '<strong>اقدامات رفع آسیب‌پذیری ارسال شد:</strong> متقاضی، اقدامات مربوط به رفع آسیب‌پذیری لایه <strong>{{AssessmentLayer}}</strong> از درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> را ارسال کرده است. این موارد اکنون در انتظار بررسی شماست.',
        introParagraph:
          'لطفاً جزئیات اقدامات ارسال‌شده برای رفع آسیب‌پذیری را در ادامه بررسی کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان ارسال',
            value: '{{RemediateLayerVulnerabilitiesFinalizeDateTime}}',
          },
        ],
        closingNote:
          'برای بررسی اقدامات ارسال‌شده جهت رفع آسیب‌پذیری و انجام اقدام لازم، به سامپا مراجعه کنید.',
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

  // ─── 22. Layer Review Changes Required ───────────────────────────────────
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
        titleText: 'بازبینی لایه - نیازمند اصلاح',
        subtitleText: 'اطلاع‌رسانی به مسئول مدیریت ارزیابی امنیتی',
        accentColor: '#c0392b',
        bannerColor: '#fdf3f3',
        bannerBorderColor: '#c0392b',
        salutation: 'مسئول مدیریت ارزیابی امنیتی گرامی،',
        bannerContent:
          '<strong>نیازمند اصلاح:</strong> بازبینی لایه <strong>{{AssessmentLayer}}</strong> از درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> نیازمند اعمال تغییرات است.',
        introParagraph:
          'لطفاً جزئیات زیر را بررسی کرده و اصلاحات موردنیاز را در سامپا انجام دهید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان درخواست اصلاح',
            value: '{{LayerAssessmentReviewNeedModificationsDateTime}}',
          },
        ],
        closingNote:
          'برای بررسی موارد اصلاحی و به‌روزرسانی ارزیابی لایه مربوطه، به سامپا مراجعه کنید.',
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

  // ─── 23. Security Disapproved ─────────────────────────────────────────────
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
        titleText: 'عدم تأیید درخواست ارزیابی',
        subtitleText: 'اطلاع‌رسانی به مدیر متقاضی',
        accentColor: '#c0392b',
        bannerColor: '#fdf3f3',
        bannerBorderColor: '#c0392b',
        salutation: 'مدیر متقاضی گرامی،',
        bannerContent:
          '<strong>درخواست ارزیابی تأیید نشد:</strong> درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> توسط تیم امنیت تأیید نشده است. لطفاً توضیحات ثبت‌شده را بررسی کرده و درخواست را مجدداً ارسال کنید.',
        introParagraph:
          'لطفاً جزئیات عدم تأیید درخواست را در ادامه بررسی کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'تاریخ و زمان عدم تأیید', value: '{{DisapproveDateTime}}' },
          { label: 'آخرین توضیح ثبت‌شده', value: '{{LatestRequestComment}}' },
        ],
        closingNote:
          'برای بررسی علت عدم تأیید و ارسال مجدد درخواست ارزیابی، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        DisapproveDateTime: { type: 'string' },
        LatestRequestComment: { type: 'string' },
      },
      templateDataRequired: [
        'RequestNumber',
        'DisapproveDateTime',
        'LatestRequestComment',
      ],
    }),
  },

  // ─── 24. Layer Remediation Declined ──────────────────────────────────────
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
        titleText: 'رد اقدامات رفع آسیب‌پذیری لایه',
        subtitleText: 'اطلاع‌رسانی به مدیر امنیت / ناظر ارشد امنیت',
        accentColor: '#c0392b',
        bannerColor: '#fdf3f3',
        bannerBorderColor: '#c0392b',
        salutation: 'مدیر امنیت / ناظر ارشد امنیت گرامی',
        bannerContent:
          '<strong>اقدامات رفع آسیب‌پذیری رد شد:</strong> اقدامات مربوط به رفع آسیب‌پذیری لایه <strong>{{AssessmentLayer}}</strong> از درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> رد شده است.',
        introParagraph:
          'لطفاً جزئیات رد اقدامات رفع آسیب‌پذیری را در ادامه بررسی کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان رد',
            value: '{{ReviewLayerRemediatesRejectDateTime}}',
          },
        ],
        closingNote:
          'برای مشاهده جزئیات بیشتر درباره اقدامات رفع آسیب‌پذیری این لایه، به سامپا مراجعه کنید.',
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

  // ─── 25. SAM Review Needs Modifications ───────────────────────────────────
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
        titleText: 'بازبینی مسئول مدیریت ارزیابی - نیازمند اصلاح',
        subtitleText: 'اقدام موردنیاز از سوی سرپرست',
        accentColor: '#c0392b',
        bannerColor: '#fdf3f3',
        bannerBorderColor: '#c0392b',
        salutation: 'سرپرست گرامی،',
        bannerContent:
          '<strong>نیازمند اصلاح:</strong> بازبینی مسئول مدیریت ارزیابی امنیتی برای لایه <strong>{{AssessmentLayer}}</strong> از درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> نیازمند اصلاح است.',
        introParagraph:
          'لطفاً جزئیات اصلاحات موردنیاز را در ادامه بررسی کرده و اقدامات لازم را در سامپا انجام دهید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان درخواست اصلاح',
            value: '{{LayerAssessmentReviewNeedModificationsBySAMDateTime}}',
          },
        ],
        closingNote:
          'برای بررسی اصلاحات موردنیاز و به‌روزرسانی ارزیابی، به سامپا مراجعه کنید.',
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

  // ─── 26. Supervisor Acceptance Pending ────────────────────────────────────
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
        titleText: 'در انتظار تأیید سرپرست',
        subtitleText: 'اقدام موردنیاز از سوی سرپرست',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'سرپرست گرامی،',
        bannerContent:
          '<strong>اقدام موردنیاز:</strong> ارزیابی لایه <strong>{{AssessmentLayer}}</strong> از درخواست شماره <strong>{{RequestNumber}}</strong> به پایان رسیده و در انتظار تأیید شماست.',
        introParagraph:
          'لطفاً جزئیات ارزیابی را بررسی کرده و تأیید خود را در سامپا ثبت کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان تکمیل',
            value: '{{OnboardingFinalizeSpecsDateTime}}',
          },
        ],
        closingNote:
          'برای بررسی ارزیابی تکمیل‌شده و ثبت تأیید خود، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        OnboardingFinalizeSpecsDateTime: { type: 'string' },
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

  // ─── 27. Layer Reopened ───────────────────────────────────────────────────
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
        titleText: 'بازگشایی لایه ارزیابی',
        subtitleText: 'اطلاع‌رسانی به سرپرست',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'سرپرست گرامی،',
        bannerContent:
          '<strong>لایه ارزیابی بازگشایی شد:</strong> لایه <strong>{{AssessmentLayer}}</strong> از درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> مجدداً بازگشایی شده است.',
        introParagraph:
          'لطفاً جزئیات زیر را بررسی کرده و اقدامات لازم را در سامپا انجام دهید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان بازگشایی',
            value: '{{LayerAssessmentFulfilledReinstateDateTime}}',
          },
        ],
        closingNote:
          'برای بررسی لایه بازگشایی‌شده و انجام اقدامات موردنیاز، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        LayerAssessmentFulfilledReinstateDateTime: { type: 'string' },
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

  // ─── 28. Assessment Request Closed ───────────────────────────────────────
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
        titleText: 'بسته شدن درخواست ارزیابی',
        subtitleText: 'فرایند درخواست ارزیابی نهایی شده است',
        accentColor: '#c0392b',
        bannerColor: '#fdf3f3',
        bannerBorderColor: '#c0392b',
        salutation: 'متقاضی و مدیر متقاضی گرامی،',
        bannerContent:
          '<strong>درخواست بسته شد:</strong> درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> در تاریخ و زمان <strong>{{ClosureDateTime}}</strong> بسته شده است.',
        introParagraph:
          'فرایند ارزیابی نهایی شده است. لطفاً جزئیات مربوط به بسته شدن درخواست را در ادامه بررسی کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'تاریخ و زمان بسته شدن', value: '{{ClosureDateTime}}' },
        ],
        closingNote:
          'برای مشاهده گزارش نهایی ارزیابی و اطلاعات تکمیلی، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        ClosureDateTime: { type: 'string' },
      },
      templateDataRequired: ['RequestNumber', 'ClosureDateTime'],
    }),
  },

  // ─── 29. Supervisor Acceptance ────────────────────────────────────────────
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
        titleText: 'نیازمند تأیید سرپرست',
        subtitleText: 'ارزیابی لایه تکمیل شده و در انتظار تأیید سرپرست است',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'سرپرست گرامی،',
        bannerContent:
          '<strong>نیازمند تأیید:</strong> ارزیابی لایه <strong>{{AssessmentLayer}}</strong> از درخواست شماره <strong>{{RequestNumber}}</strong> برای دارایی <strong>{{AssetName}}:{{AssetBaseline}}</strong> به پایان رسیده و در انتظار تأیید شماست.',
        introParagraph:
          'لطفاً جزئیات ارزیابی تکمیل‌شده را در ادامه بررسی کرده و تأیید خود را در سامپا ثبت کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          {
            label: 'تاریخ و زمان تکمیل',
            value: '{{OnboardingFinalizeSpecsDateTime}}',
          },
        ],
        closingNote:
          'برای بررسی نتایج ارزیابی و تکمیل مرحله تأیید، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        OnboardingFinalizeSpecsDateTime: { type: 'string' },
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

  // ─── 30. Layer Remediation Accepted ──────────────────────────────────────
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
        titleText: 'تأیید اقدامات رفع آسیب‌پذیری',
        subtitleText: 'لایه ارزیابی آماده ارزیابی مجدد است',
        accentColor: '#087e8b',
        bannerColor: '#f3f7fb',
        bannerBorderColor: '#087e8b',
        salutation: 'ارزیاب گرامی،',
        bannerContent:
          '<strong>اقدامات رفع آسیب‌پذیری تأیید شد:</strong> اقدامات ارسال‌شده برای رفع آسیب‌پذیری لایه <strong>{{AssessmentLayer}}</strong> توسط سرپرست بررسی و تأیید شده است. این لایه اکنون آماده ارزیابی مجدد است.',
        introParagraph:
          'لطفاً درخواست ارزیابی زیر را بررسی کرده و فرایند ارزیابی مجدد را آغاز کنید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          { label: 'نام دارایی', value: '{{AssetName}}' },
          { label: 'خط مبنای دارایی', value: '{{AssetBaseline}}' },
          { label: 'لایه ارزیابی', value: '{{AssessmentLayer}}' },
          {
            label: 'تاریخ و زمان تأیید',
            value: '{{ReviewLayerRemediatesAcceptDateTime}}',
          },
        ],
        closingNote:
          'لطفاً ارزیابی مجدد اقدامات تأییدشده را انجام داده و نتایج ارزیابی را در سامپا به‌روزرسانی کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        AssetName: { type: 'string' },
        AssetBaseline: { type: 'string' },
        AssessmentLayer: { type: 'string' },
        ReviewLayerRemediatesAcceptDateTime: { type: 'string' },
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

  // ─── 31. Assessment Request Cancelled  ───────────────────────────────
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
        titleText: 'لغو درخواست ارزیابی',
        subtitleText: 'درخواست توسط مدیر امنیت / ناظر ارشد امنیت لغو شده است',
        accentColor: '#c0392b',
        bannerColor: '#fdf3f3',
        bannerBorderColor: '#c0392b',
        salutation: 'متقاضی و مدیر متقاضی گرامی،',
        bannerContent:
          '<strong>درخواست لغو شد:</strong> درخواست ارزیابی شماره <strong>{{RequestNumber}}</strong> در تاریخ و زمان <strong>{{CancellationDateTime}}</strong> توسط مدیر امنیت / ناظر ارشد امنیت لغو شده است. تمامی لایه‌های ارزیابی متوقف شده‌اند.',
        introParagraph:
          'لطفاً جزئیات لغو درخواست را در ادامه بررسی کنید. در صورت تصور اشتباه بودن این اقدام، لطفاً با تیم مدیر امنیت / ناظر ارشد امنیت تماس بگیرید.',
        detailRows: [
          { label: 'شماره درخواست', value: '{{RequestNumber}}' },
          {
            label: 'تاریخ و زمان لغو',
            value: '{{CancellationDateTime}}',
          },
        ],
        closingNote:
          'برای دریافت اطلاعات تکمیلی درباره این درخواست ارزیابی، به سامپا مراجعه کنید.',
      }),
      templateDataProperties: {
        RequestNumber: { type: 'string' },
        CancellationDateTime: { type: 'string' },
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
