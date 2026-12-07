const ExcelJS = require("exceljs");
const axios = require("axios");
const https = require("https");

// ---------------------------------------------------------------------------
// CONFIG
// ---------------------------------------------------------------------------
const CONFIG = {
  EXCEL_FILE: process.env.EXCEL_FILE || "./test2.xlsx",

  REQUEST_SHEET: "RequestPentestInfo",
  TESTCASE_SHEET: "Testcase_Remediate",

  BASE_URL: "https://sampa-api-development.secuscope.iranet.net",
  ASSET_URL:
    "https://asset-api-development.secuscope.iranet.net/asset-management/api/v1/admin/asset",
  USER_URL:
    "https://idp-api-development.secuscope.iranet.net/idp/api/v1/admin/users",

  API_CONCURRENCY: 10,
  MAX_RETRIES: 3,
  RETRY_BASE_MS: 500,
  PROGRESS_EVERY: 50,

  MAX_COLS: 300,
  MAX_ROWS_SCAN: 200_000,
  MAX_HEADER_SCAN: 100,

  DEBUG_EXCEL: false,
};

const TOKENS = {
  USER: {
    value:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkOTQ5ZDJjYS1lNGZkLTQyODAtOGZjOC1mNGI5ODI2YWRkNzYiLCJpYXQiOjE3OTIzMTk5MjMsImV4cCI6MTc5MjQwNjMyM30.Sot-NqK1uAEbQMT-Ey-XxqMRxv9pxIkYXU4ZsTD6b58",
    cookieName: "access_token",
  },
  ADMIN: {
    value:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZWI5NmYyNi00NGZmLTQ0YmMtOTYyNi1iYTg5YWQ0YmIxMGIiLCJpYXQiOjE3OTIzMDE5NzYsImV4cCI6MTc5NDg5Mzk3Nn0.hZrrLdV3st8bOd7JvhmZ8ehfEVtfu9YRB7wCY_Or6H8",
    cookieName: "admin_access_token",
  },
};

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------
const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
  keepAlive: true,
  maxSockets: CONFIG.API_CONCURRENCY * 2,
});

function makeClient(tokenConfig) {
  return axios.create({
    httpsAgent,
    timeout: 60000,
    headers: {
      Cookie: `${tokenConfig.cookieName}=${tokenConfig.value}`,
      "Content-Type": "application/json",
      accept: "*/*",
    },
  });
}

const httpUser = makeClient(TOKENS.USER);
const httpAdmin = makeClient(TOKENS.ADMIN);

// ---------------------------------------------------------------------------
// UTILITIES
// ---------------------------------------------------------------------------
function cellToString(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    if (Array.isArray(value.richText))
      return value.richText.map((i) => i.text ?? "").join("");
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

function normalizeNumberValue(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s === "" ? null : s;
}

function isNullString(v) {
  return (
    v !== null && v !== undefined && String(v).trim().toUpperCase() === "NULL"
  );
}

function isPassValue(v) {
  return (
    v !== null && v !== undefined && String(v).trim().toUpperCase() === "PASS"
  );
}

function isNaValue(v) {
  if (v === null || v === undefined) return false;
  const k = String(v)
    .trim()
    .toUpperCase()
    .replace(/[\s_-]+/g, "");
  return k === "NA" || k === "NOTAPPLICABLE";
}

function isNotSetValue(v) {
  if (v === null || v === undefined) return false;
  const k = String(v)
    .trim()
    .toUpperCase()
    .replace(/[\s_-]+/g, "");
  return k === "NOTSET" || k === "NOTSETVALUE";
}

function isSkippedPassFail(v) {
  return isNaValue(v) || isNotSetValue(v);
}

function extractUsernameFromEmail(email) {
  if (!email) return null;
  const s = String(email).trim();
  if (!s) return null;
  return s.includes("@") ? s.split("@")[0] : s;
}

function toFullAdUsername(username) {
  if (!username) return null;
  const s = String(username).trim();
  if (!s) return null;
  if (s.includes("\\") || s.includes("/")) return s;
  return `iranet\\${s}`;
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
const REQUEST_COLUMNS = {
  Id: ["Id", "ID", "id"],
  AuditParentId: ["AuditParentId", "auditParentId"],
  SystemId: ["SystemId"],
  SystemName: ["SystemName"],
  Number: ["Number", "number"],
  RequesterEmail: ["RequesterEmail", "requesterEmail", "Email"],
  RequestState: ["RequestState"],
  PentestState: ["PentestState"],
};

const TESTCASE_COLUMNS = {
  Number: ["Number", "number"],
  SubClassId: ["SubClassId", "subClassId"],
  PassFail: ["PassFail", "passFail"],
  Risk: ["Risk", "risk"],
  ResultDescription: ["ResultDescription", "resultDescription"],
  Description: ["Description", "description"],
  Remediate: ["Remediate", "remediate"],
  Responsible: ["Responsible", "responsible"],
  NotCompletedReason: ["NotCompletedReason", "notCompletedReason"],
};

function canonicalFromAliases(aliases, lookup) {
  for (const a of aliases) {
    const k = normalizeHeader(a);
    if (lookup[k] !== undefined) return lookup[k];
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// SHEET READER
// ---------------------------------------------------------------------------
async function readSheet(workbook, sheetName, columnDefs) {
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
      const v = cellToString(row.getCell(c).value);
      if (v !== "") cellByCol.set(c, v);
    }
    if (cellByCol.size === 0) continue;

    if (!headerMap) {
      if (r > CONFIG.MAX_HEADER_SCAN) break;
      const lookup = {};
      for (const [c, h] of cellByCol) {
        const norm = normalizeHeader(h);
        if (norm) lookup[norm] = Number(c);
      }
      const resolved = {};
      for (const [canonical, aliases] of Object.entries(columnDefs)) {
        const col = canonicalFromAliases(aliases, lookup);
        if (col !== undefined) resolved[canonical] = col;
      }
      if (Object.keys(resolved).length === 0) continue;
      headerMap = resolved;
      continue;
    }

    const obj = { __rowNumber: r };
    for (const [canonical, colNumber] of Object.entries(headerMap)) {
      const v = cellToString(row.getCell(colNumber).value);
      if (v !== "") obj[canonical] = v;
    }
    if (Object.keys(obj).length > 1) rows.push(obj);
  }

  console.log(`Read ${rows.length} data rows from "${sheetName}".`);
  return rows;
}

// ---------------------------------------------------------------------------
// API CALLS (with caches)
// ---------------------------------------------------------------------------
const assessmentCache = new Map();
const testcaseItemCache = new Map();
const userCache = new Map();
const assetCache = new Map();

async function getAssessment(requestNumber) {
  if (assessmentCache.has(requestNumber))
    return assessmentCache.get(requestNumber);
  try {
    const response = await withRetry(
      () =>
        httpUser.get(
          `${CONFIG.BASE_URL}/sampa/api/v1/assessment/data-migration`,
          {
            params: { requestNumber },
          },
        ),
      `GET assessment ${requestNumber}`,
    );
    const statusCode = response.data?.statusCode;
    const id = response.data?.data?.id ?? null;
    let result;
    if (statusCode !== 200) {
      result = {
        ok: false,
        reason: "ASSESSMENT_STATUS_NOT_OK",
        detail: `statusCode=${statusCode}`,
      };
    } else if (!id) {
      result = {
        ok: false,
        reason: "ASSESSMENT_NOT_FOUND",
        detail: `No assessment for Number=${requestNumber}`,
      };
    } else {
      result = { ok: true, id };
    }
    assessmentCache.set(requestNumber, result);
    return result;
  } catch (err) {
    const result = {
      ok: false,
      reason: "ASSESSMENT_API_ERROR",
      detail: err?.response?.status
        ? `HTTP ${err.response.status}: ${JSON.stringify(err.response.data).slice(0, 200)}`
        : err.message,
    };
    assessmentCache.set(requestNumber, result);
    return result;
  }
}

async function getTestcaseItemId(legacyId) {
  if (testcaseItemCache.has(legacyId)) return testcaseItemCache.get(legacyId);
  try {
    const response = await withRetry(
      () =>
        httpAdmin.get(
          `${CONFIG.BASE_URL}/sampa/api/v1/admin/test-case/item/data-migration`,
          { params: { legacyId } },
        ),
      `GET item ${legacyId}`,
    );
    const itemId = response.data?.data?.id ?? response.data?.id;
    const result = itemId
      ? { ok: true, id: itemId }
      : {
          ok: false,
          reason: "TESTCASE_ITEM_NOT_FOUND",
          detail: `No item id for legacyId=${legacyId}`,
        };
    testcaseItemCache.set(legacyId, result);
    return result;
  } catch (err) {
    const result = {
      ok: false,
      reason: "TESTCASE_ITEM_NOT_FOUND",
      detail: err?.response?.status
        ? `HTTP ${err.response.status} for SubClassId=${legacyId}`
        : err.message,
    };
    testcaseItemCache.set(legacyId, result);
    return result;
  }
}

async function getAsset(externalRefId) {
  if (assetCache.has(externalRefId)) return assetCache.get(externalRefId);
  try {
    const response = await withRetry(
      () =>
        httpAdmin.get(CONFIG.ASSET_URL, {
          params: { skip: 0, take: 10, externalRefId },
        }),
      `GET asset ${externalRefId}`,
    );
    const asset = response?.data?.data?.data?.[0] ?? null;
    const assetReferenceId = asset?.asset?.referenceId ?? null;
    const assetTypeId =
      asset?.asset?.assetTypeId ??
      asset?.assetTypeVersion?.assetTypeId ??
      asset?.assetTypeVersion?.assetType?.id ??
      null;
    const result =
      asset && assetReferenceId && assetTypeId
        ? { ok: true }
        : {
            ok: false,
            reason: "ASSET_MISSING_OR_INCOMPLETE",
            detail: `externalRefId=${externalRefId}`,
          };
    assetCache.set(externalRefId, result);
    return result;
  } catch (err) {
    const result = {
      ok: false,
      reason: "ASSET_API_ERROR",
      detail: err?.message ?? String(err),
    };
    assetCache.set(externalRefId, result);
    return result;
  }
}

async function getUserByAdUsername(adUsername) {
  if (userCache.has(adUsername)) return userCache.get(adUsername);
  try {
    const response = await withRetry(
      () =>
        httpAdmin.get(CONFIG.USER_URL, {
          params: {
            skip: 0,
            take: 10,
            username: adUsername,
            orderBy: "username",
            orderDirection: "ASC",
          },
        }),
      `GET user ${adUsername}`,
    );
    const data = response?.data;
    const user =
      data?.data?.data?.[0] ??
      data?.data?.[0] ??
      data?.data?.users?.[0] ??
      data?.data?.[0] ??
      null;
    const result = user?.id
      ? { ok: true, id: user.id }
      : {
          ok: false,
          reason: "REQUESTER_NOT_FOUND",
          detail: `username=${adUsername}`,
        };
    userCache.set(adUsername, result);
    return result;
  } catch (err) {
    const result = {
      ok: false,
      reason: "REQUESTER_API_ERROR",
      detail: err?.message ?? String(err),
    };
    userCache.set(adUsername, result);
    return result;
  }
}

// ---------------------------------------------------------------------------
// SKIP RULES
// ---------------------------------------------------------------------------
const REJECT_STATES = new Set(["RejectAmniat", "RejectReqRaees", "TaeedRaees"]);
const KNOWN_PENTEST_STATES = new Set([
  "AppResultByBoss",
  "AppResultByManager",
  "AppResultBySupervisor",
  "EndOfTest",
  "WaitforAppReqByBoss",
  "WaitforAppReqBySupervisor",
  "WaitforTester",
]);

/**
 * Returns null if the request WOULD be created, otherwise
 * { category, reason, detail }.
 */
async function evaluateRequestSkip(reqRow) {
  // 1) AuditParentId
  const ap = reqRow.AuditParentId;
  if (
    ap !== undefined &&
    ap !== null &&
    String(ap).trim() !== "" &&
    String(ap).trim() !== "0"
  ) {
    return {
      category: "AuditParent",
      reason: "AUDIT_PARENT_NOT_ZERO",
      detail: `AuditParentId=${ap}`,
    };
  }

  // 2) RequestState
  if (REJECT_STATES.has(String(reqRow.RequestState ?? "").trim())) {
    return {
      category: "RequestState",
      reason: "REQUEST_STATE_REJECTED",
      detail: `RequestState=${reqRow.RequestState}`,
    };
  }

  // 3) PentestState
  const ps = String(reqRow.PentestState ?? "").trim();
  if (ps === "" || ps.toUpperCase() === "NULL" || ps === "RejectAmniat") {
    return {
      category: "OtherCauses",
      reason: "PENTEST_STATE_EMPTY_OR_REJECTED",
      detail: `PentestState="${reqRow.PentestState ?? ""}"`,
    };
  }
  if (!KNOWN_PENTEST_STATES.has(ps)) {
    return {
      category: "OtherCauses",
      reason: "PENTEST_STATE_UNKNOWN",
      detail: `PentestState="${ps}"`,
    };
  }

  // 4) Asset
  const externalRefId = `${reqRow.SystemName}@${reqRow.SystemId}`;
  const asset = await getAsset(externalRefId);
  if (!asset.ok) {
    return {
      category: "OtherCauses",
      reason: asset.reason,
      detail: asset.detail,
    };
  }

  // 5) Requester
  const requesterUsername = extractUsernameFromEmail(reqRow.RequesterEmail);
  if (!requesterUsername) {
    return {
      category: "OtherCauses",
      reason: "REQUESTER_USERNAME_INVALID",
      detail: `RequesterEmail="${reqRow.RequesterEmail ?? ""}"`,
    };
  }
  const adUsername = toFullAdUsername(requesterUsername);
  if (!adUsername) {
    return {
      category: "OtherCauses",
      reason: "REQUESTER_AD_USERNAME_INVALID",
      detail: `username=${requesterUsername}`,
    };
  }
  const user = await getUserByAdUsername(adUsername);
  if (!user.ok) {
    return {
      category: "OtherCauses",
      reason: user.reason,
      detail: user.detail,
    };
  }

  return null; // request WOULD be created
}

function mapStatus(v) {
  if (v === null || v === undefined) return "notApplicable";
  const k = String(v).trim().toLowerCase().replace(/\s+/g, "");
  if (k === "fail" || k === "failed") return "failed";
  if (k === "pass" || k === "passed") return "accepted";
  if (k === "na" || k === "n/a" || k === "notapplicable")
    return "notApplicable";
  if (k === "notperforming" || k === "notperformed") return "notPerforming";
  return "notApplicable";
}

function mapCriticality(v) {
  if (v === null || v === undefined) return "low";
  const k = String(v).trim().toLowerCase();
  if (k === "critical" || k === "blocker") return "blocker";
  if (k === "high") return "high";
  if (k === "medium") return "medium";
  if (k === "low") return "low";
  return "low";
}

/**
 * Content skip evaluation for a testcase whose request WOULD be created.
 * Returns null if content would be created, otherwise { reason, detail }.
 */
async function evaluateContentSkip(tc) {
  if (isSkippedPassFail(tc.PassFail)) {
    return {
      reason: "PASSFAIL_NA_OR_NOTSET",
      detail: `PassFail="${tc.PassFail}"`,
    };
  }
  if (!tc.SubClassId || String(tc.SubClassId).trim() === "") {
    return { reason: "MISSING_SUBCLASSID", detail: "SubClassId empty" };
  }
  if (!tc.Number || String(tc.Number).trim() === "") {
    return { reason: "MISSING_NUMBER", detail: "Number empty" };
  }

  // assessment
  const assessment = await getAssessment(String(tc.Number));
  if (!assessment.ok) {
    return { reason: assessment.reason, detail: assessment.detail };
  }
  // testcase item
  const item = await getTestcaseItemId(String(tc.SubClassId));
  if (!item.ok) {
    return { reason: item.reason, detail: item.detail };
  }
  // criticality
  const status = mapStatus(tc.PassFail);
  if (status === "failed" || status === "notPerforming") {
    const criticality = mapCriticality(tc.Risk);
    if (!["blocker", "high", "medium", "low"].includes(criticality)) {
      return {
        reason: "CRITICALITY_INVALID",
        detail: `mapped criticality="${criticality}"`,
      };
    }
  }
  return null;
}

/**
 * Remediate skip evaluation for a testcase whose content WOULD be created.
 * Returns null if remediate would be created, otherwise { reason, detail }.
 */
function evaluateRemediateSkip(tc) {
  if (
    isNullString(tc.Description) &&
    isNullString(tc.Remediate) &&
    isPassValue(tc.PassFail)
  ) {
    return {
      reason: "CONTENT_ONLY_RULE",
      detail: "Description=NULL AND Remediate=NULL AND PassFail=Pass",
    };
  }

  const raw =
    tc.Description === null || tc.Description === undefined
      ? ""
      : String(tc.Description).trim();
  if (raw === "" || raw.toUpperCase() === "NULL" || /^-?\d+$/.test(raw)) {
    return { reason: "NO_APPROACH", detail: `Description="${raw}"` };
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
    return { reason: "NO_APPROACH", detail: `Description="${raw}"` };
  }

  return null;
}

// ---------------------------------------------------------------------------
// CONCURRENCY
// ---------------------------------------------------------------------------
async function runWithConcurrency(items, worker, concurrency, label) {
  const queue = items.slice();
  let done = 0;
  const total = items.length;

  async function loop() {
    while (queue.length) {
      const item = queue.shift();
      try {
        await worker(item);
      } catch (err) {
        console.error(`[${label}] Worker error: ${err.message}`);
      }
      done++;
      if (done % CONFIG.PROGRESS_EVERY === 0 || done === total) {
        console.log(
          `[${label}] Progress: ${done}/${total} (${Math.round((done / total) * 100)}%)`,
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
// SHEET WRITERS
// ---------------------------------------------------------------------------
function replaceSheet(workbook, name) {
  const existing = workbook.getWorksheet(name);
  if (existing) workbook.removeWorksheet(existing.id);
  return workbook.addWorksheet(name);
}

function writeRows(workbook, sheetName, headerRow, rows) {
  const sheet = replaceSheet(workbook, sheetName);
  headerRow.forEach((h, i) => (sheet.getCell(1, i + 1).value = h));
  sheet.getRow(1).font = { bold: true };
  sheet.columns = headerRow.map((h) => ({
    width: Math.max(15, String(h).length + 2),
  }));
  rows.forEach((rowValues, rowIdx) => {
    rowValues.forEach((v, colIdx) => {
      sheet.getCell(rowIdx + 2, colIdx + 1).value = v ?? "";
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
  console.log("  MIGRATION SKIP-CAUSE DETECTOR — STARTED");
  console.log("══════════════════════════════════════════════════════════");
  console.log(`Workbook: ${CONFIG.EXCEL_FILE}`);

  if (!TOKENS.USER.value || !TOKENS.ADMIN.value) {
    throw new Error("Set TOKENS.USER.value and TOKENS.ADMIN.value first");
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(CONFIG.EXCEL_FILE);

  const requestRows = await readSheet(
    workbook,
    CONFIG.REQUEST_SHEET,
    REQUEST_COLUMNS,
  );
  const testcaseRows = await readSheet(
    workbook,
    CONFIG.TESTCASE_SHEET,
    TESTCASE_COLUMNS,
  );

  // ==========================================================================
  // STEP 1 — Evaluate REQUEST rows: which requests would NOT be created?
  // ==========================================================================
  console.log(
    "\n──────── STEP 1: Evaluate RequestPentestInfo skip causes ────────",
  );

  const requestSkipByCategory = {
    AuditParent: [],
    RequestState: [],
    OtherCauses: [],
  };
  const requestSkipByNumber = new Map(); // Number → { category, reason, detail }

  await runWithConcurrency(
    requestRows,
    async (req) => {
      const result = await evaluateRequestSkip(req);
      if (!result) return;

      const n = normalizeNumberValue(req.Number);
      if (n !== null && !requestSkipByNumber.has(n)) {
        requestSkipByNumber.set(n, result);
      }

      requestSkipByCategory[result.category].push({
        excelRow: req.__rowNumber,
        id: req.Id ?? "",
        number: req.Number ?? "",
        reason: result.reason,
        detail: result.detail ?? "",
        category: result.category,
      });
    },
    CONFIG.API_CONCURRENCY,
    "REQ",
  );

  const skippedRequestNumbers = new Set(requestSkipByNumber.keys());

  console.log(
    `Request skip counts: AuditParent=${requestSkipByCategory.AuditParent.length}, ` +
      `RequestState=${requestSkipByCategory.RequestState.length}, ` +
      `OtherCauses=${requestSkipByCategory.OtherCauses.length}`,
  );

  // ==========================================================================
  // STEP 2 — Testcase_Remediate rows whose request was NOT created
  // ==========================================================================
  console.log(
    "\n──────── STEP 2: Testcase rows belonging to skipped requests ────────",
  );

  const testcaseByNumber = new Map();
  for (const tc of testcaseRows) {
    const n = normalizeNumberValue(tc.Number);
    if (n === null) continue;
    if (!testcaseByNumber.has(n)) testcaseByNumber.set(n, []);
    testcaseByNumber.get(n).push(tc);
  }

  const testcaseSkippedByRequestCategory = {
    AuditParent: [],
    RequestState: [],
    OtherCauses: [],
  };

  for (const [n, tcs] of testcaseByNumber.entries()) {
    if (!skippedRequestNumbers.has(n)) continue;
    const parent = requestSkipByNumber.get(n);
    for (const tc of tcs) {
      testcaseSkippedByRequestCategory[parent.category].push({
        excelRow: tc.__rowNumber,
        number: tc.Number ?? "",
        subclassId: tc.SubClassId ?? "",
        parentReason: parent.reason,
        parentDetail: parent.detail ?? "",
      });
    }
  }

  console.log(
    `Testcase rows skipped by request skips: AuditParent=${testcaseSkippedByRequestCategory.AuditParent.length}, ` +
      `RequestState=${testcaseSkippedByRequestCategory.RequestState.length}, ` +
      `OtherCauses=${testcaseSkippedByRequestCategory.OtherCauses.length}`,
  );

  // ==========================================================================
  // STEP 3 — For requests that WOULD be created, check content and remediate
  // ==========================================================================
  console.log(
    "\n──────── STEP 3: Content/remediate skip for created requests ────────",
  );

  const testcaseEligibleRows = testcaseRows.filter((tc) => {
    const n = normalizeNumberValue(tc.Number);
    return n === null || !skippedRequestNumbers.has(n);
  });

  const contentSkipped = [];
  const contentOkRemediateSkipped = [];
  const fullyMigrated = [];

  const contentReasonCounts = {};
  const remediateReasonCounts = {};

  await runWithConcurrency(
    testcaseEligibleRows,
    async (tc) => {
      // Content check
      const contentSkip = await evaluateContentSkip(tc);
      if (contentSkip) {
        contentReasonCounts[contentSkip.reason] =
          (contentReasonCounts[contentSkip.reason] || 0) + 1;
        contentSkipped.push({
          excelRow: tc.__rowNumber,
          number: tc.Number ?? "",
          subclassId: tc.SubClassId ?? "",
          reason: contentSkip.reason,
          detail: contentSkip.detail ?? "",
        });
        return;
      }

      // Remediate check
      const remediateSkip = evaluateRemediateSkip(tc);
      if (remediateSkip) {
        remediateReasonCounts[remediateSkip.reason] =
          (remediateReasonCounts[remediateSkip.reason] || 0) + 1;
        contentOkRemediateSkipped.push({
          excelRow: tc.__rowNumber,
          number: tc.Number ?? "",
          subclassId: tc.SubClassId ?? "",
          reason: remediateSkip.reason,
          detail: remediateSkip.detail ?? "",
        });
        return;
      }

      fullyMigrated.push(tc);
    },
    CONFIG.API_CONCURRENCY,
    "TESTCASE",
  );

  console.log(
    `Content skipped=${contentSkipped.length}, Remediate skipped (content OK)=${contentOkRemediateSkipped.length}, Fully migrated=${fullyMigrated.length}`,
  );

  // ==========================================================================
  // STEP 4 — Write output sheets
  // ==========================================================================
  console.log("\n──────── STEP 4: Writing output sheets ────────");

  // --- Request skip sheets ---
  writeRows(
    workbook,
    "Requests_Skipped_AuditParent",
    ["ExcelRow", "Id", "Number", "SkipReason", "Detail"],
    requestSkipByCategory.AuditParent.map((r) => [
      r.excelRow,
      r.id,
      r.number,
      r.reason,
      r.detail,
    ]),
  );
  writeRows(
    workbook,
    "Requests_Skipped_RequestState",
    ["ExcelRow", "Id", "Number", "SkipReason", "Detail"],
    requestSkipByCategory.RequestState.map((r) => [
      r.excelRow,
      r.id,
      r.number,
      r.reason,
      r.detail,
    ]),
  );
  writeRows(
    workbook,
    "Requests_Skipped_OtherCauses",
    ["ExcelRow", "Id", "Number", "SkipReason", "Detail"],
    requestSkipByCategory.OtherCauses.map((r) => [
      r.excelRow,
      r.id,
      r.number,
      r.reason,
      r.detail,
    ]),
  );

  // --- Testcase rows skipped because their request was skipped ---
  writeRows(
    workbook,
    "Testcases_Skipped_By_AuditParent",
    [
      "ExcelRow",
      "Number",
      "SubClassId",
      "ParentSkipReason",
      "ParentSkipDetail",
    ],
    testcaseSkippedByRequestCategory.AuditParent.map((r) => [
      r.excelRow,
      r.number,
      r.subclassId,
      r.parentReason,
      r.parentDetail,
    ]),
  );
  writeRows(
    workbook,
    "Testcases_Skipped_By_RequestState",
    [
      "ExcelRow",
      "Number",
      "SubClassId",
      "ParentSkipReason",
      "ParentSkipDetail",
    ],
    testcaseSkippedByRequestCategory.RequestState.map((r) => [
      r.excelRow,
      r.number,
      r.subclassId,
      r.parentReason,
      r.parentDetail,
    ]),
  );
  writeRows(
    workbook,
    "Testcases_Skipped_By_OtherCauses",
    [
      "ExcelRow",
      "Number",
      "SubClassId",
      "ParentSkipReason",
      "ParentSkipDetail",
    ],
    testcaseSkippedByRequestCategory.OtherCauses.map((r) => [
      r.excelRow,
      r.number,
      r.subclassId,
      r.parentReason,
      r.parentDetail,
    ]),
  );

  // --- Content / remediate skip for created requests ---
  writeRows(
    workbook,
    "TestcaseContent_Skipped",
    ["ExcelRow", "Number", "SubClassId", "SkipReason", "Detail"],
    contentSkipped.map((r) => [
      r.excelRow,
      r.number,
      r.subclassId,
      r.reason,
      r.detail,
    ]),
  );

  writeRows(
    workbook,
    "TestcaseRemediate_Skipped_Logic",
    ["ExcelRow", "Number", "SubClassId", "SkipReason", "Detail"],
    contentOkRemediateSkipped.map((r) => [
      r.excelRow,
      r.number,
      r.subclassId,
      r.reason,
      r.detail,
    ]),
  );

  // ==========================================================================
  // STEP 5 — Summary sheet
  // ==========================================================================
  const summaryRows = [
    ["SECTION", "ITEM", "COUNT", "NOTE"],
    [
      "REQUESTS",
      "Total request rows",
      requestRows.length,
      "rows in RequestPentestInfo",
    ],
    [
      "REQUESTS",
      "Requests created (would be)",
      requestRows.length -
        requestSkipByCategory.AuditParent.length -
        requestSkipByCategory.RequestState.length -
        requestSkipByCategory.OtherCauses.length,
      "",
    ],
    [
      "REQUESTS",
      "Skipped: AuditParentId != 0",
      requestSkipByCategory.AuditParent.length,
      "child rows",
    ],
    [
      "REQUESTS",
      "Skipped: RequestState rejected",
      requestSkipByCategory.RequestState.length,
      "RejectAmniat | RejectReqRaees | TaeedRaees",
    ],
    [
      "REQUESTS",
      "Skipped: Other causes",
      requestSkipByCategory.OtherCauses.length,
      "see breakdown below",
    ],
    ["", "", "", ""],
    [
      "REQUEST SKIP BREAKDOWN",
      "AuditParentId != 0",
      requestSkipByCategory.AuditParent.length,
      "",
    ],
    [
      "REQUEST SKIP BREAKDOWN",
      "RequestState rejected",
      requestSkipByCategory.RequestState.length,
      "",
    ],
  ];

  const requestOtherReasons = {};
  for (const r of requestSkipByCategory.OtherCauses) {
    requestOtherReasons[r.reason] = (requestOtherReasons[r.reason] || 0) + 1;
  }
  for (const [reason, count] of Object.entries(requestOtherReasons)) {
    summaryRows.push(["REQUEST SKIP BREAKDOWN", reason, count, ""]);
  }

  summaryRows.push(["", "", "", ""]);
  summaryRows.push([
    "TESTCASES",
    "Total testcase rows",
    testcaseRows.length,
    "rows in Testcase_Remediate",
  ]);
  summaryRows.push([
    "TESTCASES",
    "Rows whose request was created",
    testcaseEligibleRows.length,
    "eligible for content/remediate checks",
  ]);
  summaryRows.push([
    "TESTCASES",
    "Rows whose request was skipped",
    testcaseRows.length - testcaseEligibleRows.length,
    "not processed by migration",
  ]);
  summaryRows.push([
    "TESTCASES",
    "Skipped by AuditParent parent",
    testcaseSkippedByRequestCategory.AuditParent.length,
    "",
  ]);
  summaryRows.push([
    "TESTCASES",
    "Skipped by RequestState parent",
    testcaseSkippedByRequestCategory.RequestState.length,
    "",
  ]);
  summaryRows.push([
    "TESTCASES",
    "Skipped by OtherCauses parent",
    testcaseSkippedByRequestCategory.OtherCauses.length,
    "",
  ]);

  summaryRows.push(["", "", "", ""]);
  summaryRows.push([
    "CONTENT",
    "Content rows skipped",
    contentSkipped.length,
    "request created but content not",
  ]);
  for (const [reason, count] of Object.entries(contentReasonCounts)) {
    summaryRows.push(["CONTENT BREAKDOWN", reason, count, ""]);
  }

  summaryRows.push(["", "", "", ""]);
  summaryRows.push([
    "REMEDIATE",
    "Remediate rows skipped (content OK)",
    contentOkRemediateSkipped.length,
    "content created but remediate not",
  ]);
  for (const [reason, count] of Object.entries(remediateReasonCounts)) {
    summaryRows.push(["REMEDIATE BREAKDOWN", reason, count, ""]);
  }

  summaryRows.push(["", "", "", ""]);
  summaryRows.push([
    "FINAL",
    "Fully migrated (content + remediate)",
    fullyMigrated.length,
    "would be created end-to-end",
  ]);
  summaryRows.push([
    "FINAL",
    "Distinct skipped request Numbers",
    skippedRequestNumbers.size,
    "",
  ]);

  writeRows(
    workbook,
    "Summary",
    ["SECTION", "ITEM", "COUNT", "NOTE"],
    summaryRows,
  );

  // ==========================================================================
  // STEP 6 — Save
  // ==========================================================================
  await workbook.xlsx.writeFile(CONFIG.EXCEL_FILE);

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);

  console.log(`\n════════════ DIAGNOSTIC ════════════`);
  console.log(`  Request rows                       : ${requestRows.length}`);
  console.log(`  Testcase rows                      : ${testcaseRows.length}`);
  console.log(
    `  Requests skipped (unique Numbers)  : ${skippedRequestNumbers.size}`,
  );
  console.log(
    `  Testcases with skipped request     : ${testcaseRows.length - testcaseEligibleRows.length}`,
  );
  console.log(
    `  Content skipped (request created)  : ${contentSkipped.length}`,
  );
  console.log(
    `  Remediate skipped (content OK)     : ${contentOkRemediateSkipped.length}`,
  );
  console.log(`  Fully migrated (would be)          : ${fullyMigrated.length}`);
  console.log(
    `  Content reasons                    : ${JSON.stringify(contentReasonCounts)}`,
  );
  console.log(
    `  Remediate reasons                  : ${JSON.stringify(remediateReasonCounts)}`,
  );
  console.log(`════════════════════════════════════`);

  console.log(
    `\nWorkbook saved to ${CONFIG.EXCEL_FILE} (elapsed: ${elapsed}s)`,
  );
  console.log("══════════════════════════════════════════════════════════");
  console.log("Sheets produced:");
  console.log("  Requests_Skipped_AuditParent");
  console.log("  Requests_Skipped_RequestState");
  console.log("  Requests_Skipped_OtherCauses");
  console.log("  Testcases_Skipped_By_AuditParent");
  console.log("  Testcases_Skipped_By_RequestState");
  console.log("  Testcases_Skipped_By_OtherCauses");
  console.log("  TestcaseContent_Skipped");
  console.log("  TestcaseRemediate_Skipped_Logic");
  console.log("  Summary");
  console.log("══════════════════════════════════════════════════════════");
}

main().catch((err) => {
  console.error("Fatal error:", err?.message || err);
  if (err?.stack) console.error(err.stack);
  process.exitCode = 1;
});
