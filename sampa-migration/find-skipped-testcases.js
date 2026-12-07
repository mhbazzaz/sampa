const ExcelJS = require("exceljs");
const axios = require("axios");
const https = require("https");

// ---------------------------------------------------------------------------
// CONFIG
// ---------------------------------------------------------------------------
const CONFIG = {
  EXCEL_FILE: "./test2.xlsx",

  INPUT_SHEET_NAME: "Testcase_Remediate",
  OUT_SKIPPED_CONTENT_SHEET: "SkippedContent",
  OUT_CONTENT_OK_REMEDIATE_SKIPPED_SHEET: "ContentOk_RemediateSkipped",

  BASE_URL: "https://sampa-api-development.secuscope.iranet.net",

  API_CONCURRENCY: 10,
  MAX_RETRIES: 3,
  RETRY_BASE_MS: 500,
  PROGRESS_EVERY: 25,

  MAX_COLS: 300,
  MAX_ROWS_SCAN: 200_000,
  MAX_HEADER_SCAN: 100,

  DEBUG_EXCEL: true,
};

// ---------------------------------------------------------------------------
// TOKENS (paste your tokens here)
// ---------------------------------------------------------------------------
const TOKENS = {
  USER: {
    value:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxNmNlNDAzNi04MDQ0LTRkOTctOTAxNy0wNjk2YjYxNTQ3M2UiLCJpYXQiOjE3OTI0NzQxNjgsImV4cCI6MTc5MjU2MDU2OH0.SRFSRir5btgoCEj9lBHa-o_vg0wJVM0Gn_ZIYl7pvk0",
    cookieName: "access_token",
  },
  ADMIN: {
    value:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZWI5NmYyNi00NGZmLTQ0YmMtOTYyNi1iYTg5YWQ0YmIxMGIiLCJpYXQiOjE3OTIzMDE5NzYsImV4cCI6MTc5NDg5Mzk3Nn0.hZrrLdV3st8bOd7JvhmZ8ehfEVtfu9YRB7wCY_Or6H8",
    cookieName: "admin_access_token",
  },
};

// ---------------------------------------------------------------------------
// HTTP CLIENTS
// ---------------------------------------------------------------------------
const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
  keepAlive: true,
  maxSockets: CONFIG.API_CONCURRENCY * 2,
});

const httpUser = axios.create({
  httpsAgent,
  timeout: 60000,
  headers: {
    Cookie: `${TOKENS.USER.cookieName}=${TOKENS.USER.value}`,
    "Content-Type": "application/json",
    accept: "*/*",
  },
});

const httpAdmin = axios.create({
  httpsAgent,
  timeout: 60000,
  headers: {
    Cookie: `${TOKENS.ADMIN.cookieName}=${TOKENS.ADMIN.value}`,
    "Content-Type": "application/json",
    accept: "*/*",
  },
});

// ---------------------------------------------------------------------------
// HELPERS
// ---------------------------------------------------------------------------
function cellToString(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text ?? "").join("");
    }
    if ("result" in value) return cellToString(value.result);
    if ("text" in value) return cellToString(value.text);
    if ("hyperlink" in value) return value.text ?? value.hyperlink ?? "";
  }
  try {
    return String(value);
  } catch {
    return "";
  }
}

function normalizeHeader(value) {
  return String(value ?? "")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isNullString(value) {
  return (
    value !== null &&
    value !== undefined &&
    String(value).trim().toUpperCase() === "NULL"
  );
}

function isPassValue(value) {
  return (
    value !== null &&
    value !== undefined &&
    String(value).trim().toUpperCase() === "PASS"
  );
}

function isNaValue(value) {
  if (value === null || value === undefined) return false;
  const key = String(value)
    .trim()
    .toUpperCase()
    .replace(/[\s_-]+/g, "");
  return key === "NA" || key === "NOTAPPLICABLE";
}

function isNotSetValue(value) {
  if (value === null || value === undefined) return false;
  const key = String(value)
    .trim()
    .toUpperCase()
    .replace(/[\s_-]+/g, "");
  return key === "NOTSET" || key === "NOTSETVALUE";
}

function isSkippedPassFailValue(value) {
  return isNaValue(value) || isNotSetValue(value);
}

function isRetriable(err) {
  const status = err?.response?.status;
  if (status === 429 || (status >= 500 && status < 600)) return true;
  return [
    "ECONNRESET",
    "ETIMEDOUT",
    "ECONNABORTED",
    "EAI_AGAIN",
    "ENOTFOUND",
  ].includes(err?.code);
}

async function withRetry(fn, label) {
  let attempt = 0;
  while (attempt <= CONFIG.MAX_RETRIES) {
    try {
      return await fn();
    } catch (err) {
      const canRetry = attempt < CONFIG.MAX_RETRIES && isRetriable(err);
      if (!canRetry) throw err;
      await new Promise((r) =>
        setTimeout(r, CONFIG.RETRY_BASE_MS * 2 ** attempt),
      );
      attempt++;
    }
  }
  throw new Error(`Retry loop exhausted for ${label}`);
}

// ---------------------------------------------------------------------------
// COLUMN DEFINITIONS
// ---------------------------------------------------------------------------
const TESTCASE_COLUMNS = {
  Number: ["Number", "number"],
  SubClassId: ["SubClassId", "subClassId"],
  className: ["className", "ClassName", "class"],
  SubClassName: ["SubClassName", "subClassName"],
  Template: ["Template", "template"],
  PentestId: ["PentestId", "pentestId", "PentestID"],
  ParentSubClassId: ["ParentSubClassId", "parentSubClassId"],
  IsBase: ["IsBase", "isBase"],
  resultItemId: ["resultItemId", "ResultItemId"],
  PassFail: ["PassFail", "passFail"],
  PassFailValue: ["PassFailValue", "passFailValue"],
  Risk: ["Risk", "risk"],
  RiskType: ["RiskType", "riskType", "RiskTypeId", "riskTypeId"],
  OprStatusId: ["OprStatusId", "oprStatusId"],
  ResultDescription: ["ResultDescription", "resultDescription"],
  Description: ["Description", "description"],
  Remediate: ["Remediate", "remediate"],
  Responsible: ["Responsible", "responsible"],
  NotCompletedReason: ["NotCompletedReason", "notCompletedReason"],
  DoDateTime: ["DoDateTime", "doDateTime"],
  StartDate: ["StartDate", "startDate"],
  RequesterEmail: ["RequesterEmail", "requesterEmail", "Email"],
};

function canonicalFromAliases(aliases, headerMap) {
  for (const alias of aliases) {
    const key = normalizeHeader(alias);
    if (headerMap[key] !== undefined) return headerMap[key];
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// WORKBOOK READER
// ---------------------------------------------------------------------------
async function readSheet(
  workbook,
  sheetName,
  columnDefs,
  { debug = false } = {},
) {
  const worksheet = workbook.getWorksheet(sheetName);
  if (!worksheet) {
    console.error(
      `Sheet "${sheetName}" not found. Available: ${workbook.worksheets
        .map((w) => w.name)
        .join(", ")}`,
    );
    return [];
  }

  const totalRows = Math.min(worksheet.rowCount, CONFIG.MAX_ROWS_SCAN);
  const totalCols = Math.min(worksheet.columnCount, CONFIG.MAX_COLS);

  console.log(
    `Reading "${sheetName}": rows=${worksheet.rowCount} cols=${worksheet.columnCount}`,
  );

  const rows = [];
  let headerMap = null;

  for (let r = 1; r <= totalRows; r++) {
    const row = worksheet.getRow(r);
    const cellByCol = new Map();

    for (let c = 1; c <= totalCols; c++) {
      const scalar = cellToString(row.getCell(c).value);
      if (scalar !== "") cellByCol.set(c, scalar);
    }

    if (cellByCol.size === 0) continue;

    if (!headerMap) {
      if (r > CONFIG.MAX_HEADER_SCAN) break;

      const normalizedByCol = {};
      for (const [c, header] of cellByCol) {
        normalizedByCol[c] = normalizeHeader(header);
      }

      const lookup = {};
      for (const [c, h] of Object.entries(normalizedByCol)) {
        if (h) lookup[h] = Number(c);
      }

      const resolved = {};
      for (const [canonical, aliases] of Object.entries(columnDefs)) {
        const col = canonicalFromAliases(aliases, lookup);
        if (col !== undefined) resolved[canonical] = col;
      }

      if (Object.keys(resolved).length === 0) continue;

      headerMap = resolved;

      if (debug) {
        console.log(
          `Header detected in "${sheetName}" at row ${r}; matched columns:`,
          Object.keys(resolved),
        );
      }
      continue;
    }

    const obj = { __rowNumber: r };
    for (const [canonical, colNumber] of Object.entries(headerMap)) {
      const scalar = cellToString(row.getCell(colNumber).value);
      if (scalar !== "") obj[canonical] = scalar;
    }

    if (Object.keys(obj).length > 1) rows.push(obj);
  }

  console.log(`Read ${rows.length} data rows from "${sheetName}".`);
  return rows;
}

// ---------------------------------------------------------------------------
// CONTENT PAYLOAD LOGIC (mirrors migration script)
// ---------------------------------------------------------------------------
const CONTENT_CRITICALITY = {
  blocker: "blocker",
  high: "high",
  medium: "medium",
  low: "low",
};
const ALLOWED_CRITICALITY_VALUES = Object.values(CONTENT_CRITICALITY);

const CONTENT_STATUS = {
  accepted: "accepted",
  failed: "failed",
  notApplicable: "notApplicable",
  notPerforming: "notPerforming",
};

const DISALLOWED_CRITICALITY_STATUSES = [
  CONTENT_STATUS.notApplicable,
  CONTENT_STATUS.accepted,
];
const REQUIRED_CRITICALITY_STATUSES = [
  CONTENT_STATUS.notPerforming,
  CONTENT_STATUS.failed,
];

function mapCriticality(riskValue) {
  if (riskValue === null || riskValue === undefined)
    return CONTENT_CRITICALITY.low;
  const key = String(riskValue).trim().toLowerCase();
  if (key === "critical" || key === "blocker")
    return CONTENT_CRITICALITY.blocker;
  if (key === "high") return CONTENT_CRITICALITY.high;
  if (key === "medium") return CONTENT_CRITICALITY.medium;
  return CONTENT_CRITICALITY.low;
}

function mapStatus(passFailValue) {
  if (passFailValue === null || passFailValue === undefined)
    return CONTENT_STATUS.notApplicable;
  const key = String(passFailValue).trim().toLowerCase().replace(/\s+/g, "");
  if (key === "fail" || key === "failed") return CONTENT_STATUS.failed;
  if (key === "pass" || key === "passed") return CONTENT_STATUS.accepted;
  if (key === "na" || key === "n/a" || key === "notapplicable")
    return CONTENT_STATUS.notApplicable;
  if (key === "notperforming" || key === "notperformed")
    return CONTENT_STATUS.notPerforming;
  if (key === "notset" || key === "notsetvalue" || key === "")
    return CONTENT_STATUS.notApplicable;
  return CONTENT_STATUS.notApplicable;
}

function buildContentPayload(tc, { assessmentRequestId, testcaseItemId }) {
  const status = mapStatus(tc.PassFail);
  const payload = {
    observations: tc.ResultDescription ?? "",
    status,
    assessmentRequestId,
    testcaseItemId,
  };
  if (DISALLOWED_CRITICALITY_STATUSES.includes(status)) {
    return { ok: true, payload, status, criticality: null };
  }
  if (REQUIRED_CRITICALITY_STATUSES.includes(status)) {
    const criticality = mapCriticality(tc.Risk);
    if (!ALLOWED_CRITICALITY_VALUES.includes(criticality)) {
      return {
        ok: false,
        status,
        criticality,
        error: `criticality "${criticality}" not allowed`,
      };
    }
    payload.criticality = criticality;
    return { ok: true, payload, status, criticality };
  }
  return { ok: false, status, error: `unknown mapped status "${status}"` };
}

// ---------------------------------------------------------------------------
// API CALLS
// ---------------------------------------------------------------------------
async function fetchAssessmentRequestIdDetailed(requestNumber) {
  try {
    const response = await withRetry(
      () =>
        httpUser.get(
          `${CONFIG.BASE_URL}/sampa/api/v1/assessment/data-migration`,
          { params: { requestNumber } },
        ),
      `GET assessment ${requestNumber}`,
    );

    const statusCode = response.data?.statusCode;
    const id = response.data?.data?.id ?? null;

    if (statusCode !== 200) {
      return {
        ok: false,
        reason: "ASSESSMENT_STATUS_NOT_OK",
        detail: `statusCode=${statusCode}`,
        httpStatus: response.status,
      };
    }
    if (!id) {
      return {
        ok: false,
        reason: "ASSESSMENT_NOT_FOUND",
        detail: `No assessment row for Number=${requestNumber}`,
        httpStatus: response.status,
      };
    }
    return { ok: true, id };
  } catch (err) {
    return {
      ok: false,
      reason: "ASSESSMENT_API_ERROR",
      detail: err?.response?.status
        ? `HTTP ${err.response.status}: ${JSON.stringify(
            err.response.data,
          ).slice(0, 200)}`
        : err.message,
      httpStatus: err?.response?.status ?? null,
    };
  }
}

async function fetchTestcaseItemId(legacyId) {
  const response = await withRetry(
    () =>
      httpAdmin.get(
        `${CONFIG.BASE_URL}/sampa/api/v1/admin/test-case/item/data-migration`,
        { params: { legacyId } },
      ),
    `GET testcase item ${legacyId}`,
  );
  const itemId = response.data?.data?.id ?? response.data?.id;
  if (!itemId) {
    throw new Error(`No testcase item id for legacyId=${legacyId}`);
  }
  return itemId;
}

// ---------------------------------------------------------------------------
// CONTENT ELIGIBILITY
// ---------------------------------------------------------------------------
async function evaluateContentSkip(tc) {
  // Rule A: NA / NotSet
  if (isSkippedPassFailValue(tc.PassFail)) {
    return {
      willCreate: false,
      reason: "PASSFAIL_SKIPPED",
      detail: `PassFail="${tc.PassFail}" (NA/NotSet)`,
    };
  }

  // Rule: missing SubClassId
  if (
    tc.SubClassId === undefined ||
    tc.SubClassId === null ||
    String(tc.SubClassId).trim() === ""
  ) {
    return {
      willCreate: false,
      reason: "MISSING_SUBCLASSID",
      detail: "SubClassId is empty",
    };
  }

  // Rule: missing Number
  if (
    tc.Number === undefined ||
    tc.Number === null ||
    String(tc.Number).trim() === ""
  ) {
    return {
      willCreate: false,
      reason: "MISSING_NUMBER",
      detail: "Number is empty; cannot resolve assessmentRequestId",
    };
  }

  // Rule: assessment lookup
  const assessmentResult = await fetchAssessmentRequestIdDetailed(
    String(tc.Number),
  );
  if (!assessmentResult.ok) {
    return {
      willCreate: false,
      reason: assessmentResult.reason,
      detail: assessmentResult.detail,
      httpStatus: assessmentResult.httpStatus ?? null,
    };
  }
  const assessmentRequestId = assessmentResult.id;

  // Rule: testcase item lookup
  let testcaseItemId;
  try {
    testcaseItemId = await fetchTestcaseItemId(String(tc.SubClassId));
  } catch (err) {
    return {
      willCreate: false,
      reason: "TESTCASE_ITEM_NOT_FOUND",
      detail: err?.response?.status
        ? `HTTP ${err.response.status} for SubClassId=${tc.SubClassId}`
        : err.message,
    };
  }

  // Rule: payload
  const built = buildContentPayload(tc, {
    assessmentRequestId,
    testcaseItemId,
  });
  if (!built.ok) {
    return {
      willCreate: false,
      reason: "CRITICALITY_INVALID",
      detail: built.error,
    };
  }

  return {
    willCreate: true,
    assessmentRequestId,
    testcaseItemId,
    status: built.status,
    criticality: built.criticality ?? null,
  };
}

function evaluateRemediateSkip(tc) {
  if (isSkippedPassFailValue(tc.PassFail)) {
    return { willCreate: false, reason: "PASSFAIL_SKIPPED" };
  }

  const descIsNull = isNullString(tc.Description);
  const remediateIsNull = isNullString(tc.Remediate);
  const passFailIsPass = isPassValue(tc.PassFail);

  if (descIsNull && remediateIsNull && passFailIsPass) {
    return {
      willCreate: false,
      reason: "CONTENT_ONLY_RULE",
      detail: "Description=NULL AND Remediate=NULL AND PassFail=Pass",
    };
  }

  const raw =
    tc.Description === null || tc.Description === undefined
      ? ""
      : String(tc.Description).trim();
  if (raw === "" || raw.toUpperCase() === "NULL" || /^-?\d+$/.test(raw)) {
    return {
      willCreate: false,
      reason: "NO_APPROACH",
      detail: `Description="${raw}" cannot be mapped to approach`,
    };
  }
  const lower = raw.toLowerCase();
  const englishPart = lower.split(/[-\u2013\u2014\u2212]/)[0].trim();
  const allowed = new Set([
    "avoidance",
    "mitigate",
    "transfer",
    "rejection",
    "reject",
    "retention",
    "retain",
  ]);
  const persianMatch =
    lower.includes("اجتناب") ||
    lower.includes("تخفيف") ||
    lower.includes("تخفیف") ||
    lower.includes("کاهش") ||
    lower.includes("انتقال") ||
    lower.includes("رد") ||
    lower.includes("عدم پذیرش") ||
    lower.includes("پذيرش") ||
    lower.includes("پذیرش");

  if (!allowed.has(englishPart) && !persianMatch) {
    return {
      willCreate: false,
      reason: "NO_APPROACH",
      detail: `Description="${raw}" cannot be mapped to approach`,
    };
  }

  return { willCreate: true };
}

// ---------------------------------------------------------------------------
// CONCURRENCY
// ---------------------------------------------------------------------------
async function runWithConcurrency(items, worker, concurrency) {
  const queue = items.slice();
  let done = 0;
  const total = items.length;

  async function loop() {
    while (queue.length) {
      const item = queue.shift();
      try {
        await worker(item, done + 1, total);
      } catch (err) {
        console.error(`Worker error: ${err.message}`);
      }
      done++;
      if (done % CONFIG.PROGRESS_EVERY === 0 || done === total) {
        console.log(
          `Progress: ${done}/${total} (${Math.round((done / total) * 100)}%)`,
        );
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(concurrency, Math.max(queue.length, 1)) },
      loop,
    ),
  );
}

// ---------------------------------------------------------------------------
// WRITE HELPERS
// ---------------------------------------------------------------------------
function replaceSheet(workbook, name) {
  const existing = workbook.getWorksheet(name);
  if (existing) workbook.removeWorksheet(existing.id);
  return workbook.addWorksheet(name);
}

function writeSheet(workbook, sheetName, headerRow, rows) {
  const sheet = replaceSheet(workbook, sheetName);

  headerRow.forEach((h, i) => {
    sheet.getCell(1, i + 1).value = h;
  });
  sheet.getRow(1).font = { bold: true };
  sheet.columns = headerRow.map((h) => ({
    width: Math.max(15, String(h).length + 2),
  }));

  rows.forEach((rowValues, rowIdx) => {
    rowValues.forEach((value, colIdx) => {
      sheet.getCell(rowIdx + 2, colIdx + 1).value = value ?? "";
    });
  });

  sheet.views = [{ state: "frozen", ySplit: 1 }];
  return sheet;
}

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------
async function main() {
  const startedAt = Date.now();

  console.log("══════════════════════════════════════════════════════════");
  console.log("  TESTCASE CONTENT SKIP DETECTOR — STARTED");
  console.log("══════════════════════════════════════════════════════════");
  console.log(`Workbook: ${CONFIG.EXCEL_FILE}`);

  if (!TOKENS.USER.value || !TOKENS.ADMIN.value) {
    throw new Error("Set TOKENS.USER.value and TOKENS.ADMIN.value first");
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(CONFIG.EXCEL_FILE);

  const testcases = await readSheet(
    workbook,
    CONFIG.INPUT_SHEET_NAME,
    TESTCASE_COLUMNS,
    { debug: CONFIG.DEBUG_EXCEL },
  );

  console.log(`Total testcase rows: ${testcases.length}`);

  const skippedContent = [];
  const contentOkRemediateSkipped = [];
  const contentOkRemediateOk = [];

  const reasonCounts = {};
  const remediateReasonCounts = {};

  await runWithConcurrency(
    testcases,
    async (tc) => {
      const result = await evaluateContentSkip(tc);

      if (!result.willCreate) {
        reasonCounts[result.reason] = (reasonCounts[result.reason] || 0) + 1;

        skippedContent.push({
          rowNumber: tc.__rowNumber,
          number: tc.Number ?? "",
          subclassId: tc.SubClassId ?? "",
          reason: result.reason,
          detail: result.detail ?? "",
        });

        console.log(
          `[row ${tc.__rowNumber}] Number=${tc.Number} SubClassId=${tc.SubClassId} → CONTENT SKIPPED (${result.reason})`,
        );
        return;
      }

      const remediate = evaluateRemediateSkip(tc);
      if (!remediate.willCreate) {
        remediateReasonCounts[remediate.reason] =
          (remediateReasonCounts[remediate.reason] || 0) + 1;

        contentOkRemediateSkipped.push({
          rowNumber: tc.__rowNumber,
          number: tc.Number ?? "",
          subclassId: tc.SubClassId ?? "",
          reason: remediate.reason,
          detail: remediate.detail ?? "",
        });
      } else {
        contentOkRemediateOk.push(tc);
      }
    },
    CONFIG.API_CONCURRENCY,
  );

  console.log(`\nTotal testcase rows        : ${testcases.length}`);
  console.log(
    `Content would be created   : ${testcases.length - skippedContent.length}`,
  );
  console.log(`Content would be SKIPPED   : ${skippedContent.length}`);
  console.log(`  Reason breakdown         : ${JSON.stringify(reasonCounts)}`);
  console.log(`\nOf the created contents:`);
  console.log(`  Remediate also created   : ${contentOkRemediateOk.length}`);
  console.log(
    `  Remediate SKIPPED        : ${contentOkRemediateSkipped.length}`,
  );
  console.log(
    `  Reason breakdown         : ${JSON.stringify(remediateReasonCounts)}`,
  );

  writeSheet(
    workbook,
    CONFIG.OUT_SKIPPED_CONTENT_SHEET,
    ["ExcelRow", "Number", "SubClassId", "SkipReason", "Detail"],
    skippedContent.map((s) => [
      s.rowNumber,
      s.number,
      s.subclassId,
      s.reason,
      s.detail,
    ]),
  );

  writeSheet(
    workbook,
    CONFIG.OUT_CONTENT_OK_REMEDIATE_SKIPPED_SHEET,
    ["ExcelRow", "Number", "SubClassId", "SkipReason", "Detail"],
    contentOkRemediateSkipped.map((s) => [
      s.rowNumber,
      s.number,
      s.subclassId,
      s.reason,
      s.detail,
    ]),
  );

  await workbook.xlsx.writeFile(CONFIG.EXCEL_FILE);

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `\nWorkbook saved to ${CONFIG.EXCEL_FILE} (elapsed: ${elapsed}s)`,
  );
  console.log("══════════════════════════════════════════════════════════");
}

main().catch((err) => {
  console.error("Fatal error:", err?.message || err);
  if (err?.stack) console.error(err.stack);
  process.exitCode = 1;
});
