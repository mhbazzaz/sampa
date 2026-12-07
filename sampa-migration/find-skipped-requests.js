// const ExcelJS = require("exceljs");

// const INPUT_FILE = "./test2.xlsx";
// const INPUT_SHEET_NAME = "RequestPentestInfo";
// const REMEDIATE_SHEET_NAME = "Testcase_Remediate";
// const OUTPUT_SHEET_NAME = "SkippedRows";
// const REMEDIATE_OUTPUT_SHEET_NAME = "SkippedRemediate";

// // Skip rules for RequestPentestInfo
// function shouldSkipRequestState(requestState) {
//   const s = String(requestState ?? "").trim();
//   return s === "RejectAmniat" || s === "RejectReqRaees" || s === "TaeedRaees";
// }

// function shouldSkipAuditParentId(auditParentId) {
//   return Number(auditParentId) !== 0;
// }

// // Normalize a Number value for comparison (handles string/number)
// function normalizeNumber(value) {
//   if (value === null || value === undefined) return null;
//   const s = String(value).trim();
//   if (s === "") return null;
//   return s;
// }

// async function main() {
//   console.log(`Reading file ${INPUT_FILE}...`);

//   const workbook = new ExcelJS.Workbook();
//   await workbook.xlsx.readFile(INPUT_FILE);

//   // ---------- 1) Find skipped rows in RequestPentestInfo ----------
//   const sheet = workbook.getWorksheet(INPUT_SHEET_NAME);
//   if (!sheet) {
//     console.error(
//       `Sheet "${INPUT_SHEET_NAME}" not found. Available: ${workbook.worksheets
//         .map((w) => w.name)
//         .join(", ")}`,
//     );
//     process.exit(1);
//   }

//   console.log(`Reading sheet "${INPUT_SHEET_NAME}"...`);

//   const skipped = [];
//   const skippedNumbers = new Set();

//   sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
//     if (rowNumber === 1) return;

//     const id = row.getCell(1).value;
//     const auditParentId = row.getCell(3).value;
//     const number = row.getCell(6).value;
//     const requestState = row.getCell(24).value;

//     const reasons = [];
//     if (shouldSkipAuditParentId(auditParentId)) reasons.push("CHILD_REQUEST");
//     if (shouldSkipRequestState(requestState))
//       reasons.push(`REQUEST_STATE(${requestState})`);

//     if (reasons.length > 0) {
//       skipped.push({ id, number });
//       const n = normalizeNumber(number);
//       if (n !== null) skippedNumbers.add(n);
//       console.log(
//         `rowNumber=${rowNumber} id=${id} number=${number} → SKIPPED [${reasons.join(", ")}]`,
//       );
//     }
//   });

//   console.log(
//     `\nTotal skipped rows in "${INPUT_SHEET_NAME}": ${skipped.length}`,
//   );
//   console.log(`Unique Numbers to match: ${skippedNumbers.size}`);

//   // ---------- 2) Write SkippedRows sheet ----------
//   const existingSkipped = workbook.getWorksheet(OUTPUT_SHEET_NAME);
//   if (existingSkipped) workbook.removeWorksheet(existingSkipped.id);

//   const outSkipped = workbook.addWorksheet(OUTPUT_SHEET_NAME);
//   const header1 = outSkipped.getRow(1);
//   header1.values = ["Id", "Number"];
//   header1.font = { bold: true };
//   outSkipped.columns = [
//     { key: "id", width: 20 },
//     { key: "number", width: 20 },
//   ];
//   skipped.forEach((s, i) => {
//     const row = outSkipped.getRow(i + 2);
//     row.values = [s.id ?? "", s.number ?? ""];
//   });
//   outSkipped.views = [{ state: "frozen", ySplit: 1 }];

//   console.log(
//     `\nSkipped rows written to sheet "${OUTPUT_SHEET_NAME}" (${skipped.length} rows)`,
//   );

//   // ---------- 3) Search in Testcase_Remediate ----------
//   const remediateSheet = workbook.getWorksheet(REMEDIATE_SHEET_NAME);
//   if (!remediateSheet) {
//     console.error(
//       `Sheet "${REMEDIATE_SHEET_NAME}" not found. Available: ${workbook.worksheets
//         .map((w) => w.name)
//         .join(", ")}`,
//     );
//     await workbook.xlsx.writeFile(INPUT_FILE);
//     console.log(
//       `\nSaved workbook with "${OUTPUT_SHEET_NAME}" only (remediate sheet missing).`,
//     );
//     return;
//   }

//   console.log(`\nReading sheet "${REMEDIATE_SHEET_NAME}"...`);

//   // Locate the "Number" column in Testcase_Remediate header row
//   const remediateHeaderRow = remediateSheet.getRow(1);
//   let numberColumnIndex = -1;
//   const headerValues = remediateHeaderRow.values || [];
//   for (let col = 1; col < headerValues.length; col++) {
//     const header = String(headerValues[col] ?? "").trim();
//     if (header === "Number") {
//       numberColumnIndex = col;
//       break;
//     }
//   }

//   if (numberColumnIndex === -1) {
//     console.error(
//       `Column "Number" not found in sheet "${REMEDIATE_SHEET_NAME}" header.`,
//     );
//     await workbook.xlsx.writeFile(INPUT_FILE);
//     return;
//   }

//   console.log(
//     `Found "Number" column at position ${numberColumnIndex} in "${REMEDIATE_SHEET_NAME}".`,
//   );

//   // Collect matching rows (keep original values for all columns)
//   const matchedRemediate = [];
//   remediateSheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
//     if (rowNumber === 1) return;

//     const rowNumberValue = normalizeNumber(
//       row.getCell(numberColumnIndex).value,
//     );
//     if (rowNumberValue !== null && skippedNumbers.has(rowNumberValue)) {
//       matchedRemediate.push({
//         rowNumber,
//         values: row.values, // array: [empty, col1, col2, ...]
//         numberValue: rowNumberValue,
//       });
//     }
//   });

//   console.log(
//     `Found ${matchedRemediate.length} matching rows in "${REMEDIATE_SHEET_NAME}".`,
//   );

//   // ---------- 4) Write SkippedRemediate sheet ----------
//   const existingRemediateOut = workbook.getWorksheet(
//     REMEDIATE_OUTPUT_SHEET_NAME,
//   );
//   if (existingRemediateOut) workbook.removeWorksheet(existingRemediateOut.id);

//   const outRemediate = workbook.addWorksheet(REMEDIATE_OUTPUT_SHEET_NAME);

//   // Copy header row from Testcase_Remediate
//   const outHeader = outRemediate.getRow(1);
//   const sourceHeaderValues = remediateHeaderRow.values || [];
//   // row.values is 1-indexed array with index 0 unused
//   const headerArray = [];
//   for (let i = 1; i < sourceHeaderValues.length; i++) {
//     headerArray.push(sourceHeaderValues[i] ?? "");
//   }
//   outHeader.values = headerArray;
//   outHeader.font = { bold: true };

//   // Auto-width
//   outRemediate.columns = headerArray.map((h) => ({
//     header: String(h ?? ""),
//     width: Math.max(15, String(h ?? "").length + 2),
//   }));

//   // Write each matched row
//   matchedRemediate.forEach((m, idx) => {
//     const rowValues = m.values;
//     const rowArray = [];
//     for (let i = 1; i < rowValues.length; i++) {
//       rowArray.push(rowValues[i] ?? "");
//     }
//     const row = outRemediate.getRow(idx + 2);
//     row.values = rowArray;
//   });

//   outRemediate.views = [{ state: "frozen", ySplit: 1 }];

//   console.log(
//     `Skipped remediate rows written to sheet "${REMEDIATE_OUTPUT_SHEET_NAME}" (${matchedRemediate.length} rows)`,
//   );

//   // ---------- 5) Save ----------
//   await workbook.xlsx.writeFile(INPUT_FILE);
//   console.log(`\nWorkbook saved to ${INPUT_FILE}`);
// }

// main().catch((err) => {
//   console.error("Fatal error:", err?.message || err);
//   process.exitCode = 1;
// });

//===========================================================================================
//===========================================================================================
//===========================================================================================

// const ExcelJS = require("exceljs");

// const INPUT_FILE = "./test2.xlsx";

// const INPUT_SHEET_NAME = "RequestPentestInfo";
// const REMEDIATE_SHEET_NAME = "Testcase_Remediate";

// const OUT_AUDIT_PARENT_ROWS = "SkippedRows_AuditParent";
// const OUT_REQUEST_STATE_ROWS = "SkippedRows_RequestState";
// const OUT_AUDIT_PARENT_REMEDIATE = "SkippedRemediate_AuditParent";
// const OUT_REQUEST_STATE_REMEDIATE = "SkippedRemediate_RequestState";

// // ---------- Skip rules ----------
// const REJECT_STATES = new Set(["RejectAmniat", "RejectReqRaees", "TaeedRaees"]);

// function isChildRequest(auditParentId) {
//   return Number(auditParentId) !== 0;
// }

// function isRejectedRequestState(requestState) {
//   return REJECT_STATES.has(String(requestState ?? "").trim());
// }

// // ---------- Helpers ----------
// function normalizeNumber(value) {
//   if (value === null || value === undefined) return null;
//   const s = String(value).trim();
//   return s === "" ? null : s;
// }

// function rowValuesToArray(rowValues) {
//   // ExcelJS row.values is 1-indexed with index 0 unused; convert to plain array
//   const arr = [];
//   for (let i = 1; i < rowValues.length; i++) arr.push(rowValues[i] ?? "");
//   return arr;
// }

// function replaceSheet(workbook, name) {
//   const existing = workbook.getWorksheet(name);
//   if (existing) workbook.removeWorksheet(existing.id);
//   return workbook.addWorksheet(name);
// }

// function writeIdNumberSheet(workbook, sheetName, rows) {
//   const sheet = replaceSheet(workbook, sheetName);
//   const header = sheet.getRow(1);
//   header.values = ["Id", "Number"];
//   header.font = { bold: true };
//   sheet.columns = [
//     { key: "id", width: 20 },
//     { key: "number", width: 20 },
//   ];
//   rows.forEach((r, i) => {
//     const row = sheet.getRow(i + 2);
//     row.values = [r.id ?? "", r.number ?? ""];
//   });
//   sheet.views = [{ state: "frozen", ySplit: 1 }];
//   return sheet;
// }

// function writeFullRowsSheet(workbook, sheetName, headerArray, matchedRows) {
//   const sheet = replaceSheet(workbook, sheetName);
//   const header = sheet.getRow(1);
//   header.values = headerArray;
//   header.font = { bold: true };

//   sheet.columns = headerArray.map((h) => ({
//     header: String(h ?? ""),
//     width: Math.max(15, String(h ?? "").length + 2),
//   }));

//   matchedRows.forEach((r, i) => {
//     const row = sheet.getRow(i + 2);
//     row.values = r.values;
//   });

//   sheet.views = [{ state: "frozen", ySplit: 1 }];
//   return sheet;
// }

// // ---------- Main ----------
// async function main() {
//   console.log(`Reading ${INPUT_FILE}...`);

//   const workbook = new ExcelJS.Workbook();
//   await workbook.xlsx.readFile(INPUT_FILE);

//   // ---------- 1) Read RequestPentestInfo ----------
//   const requestSheet = workbook.getWorksheet(INPUT_SHEET_NAME);
//   if (!requestSheet) {
//     console.error(
//       `Sheet "${INPUT_SHEET_NAME}" not found. Available: ${workbook.worksheets
//         .map((w) => w.name)
//         .join(", ")}`,
//     );
//     process.exit(1);
//   }

//   console.log(`Reading sheet "${INPUT_SHEET_NAME}"...`);

//   const auditParentSkipped = []; // { id, number }
//   const requestStateSkipped = []; // { id, number }

//   const auditParentNumbers = new Set();
//   const requestStateNumbers = new Set();

//   let totalRows = 0;

//   requestSheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
//     if (rowNumber === 1) return;
//     totalRows++;

//     const id = row.getCell(1).value;
//     const auditParentId = row.getCell(3).value;
//     const number = row.getCell(6).value;
//     const requestState = row.getCell(24).value;

//     if (isChildRequest(auditParentId)) {
//       auditParentSkipped.push({ id, number });
//       const n = normalizeNumber(number);
//       if (n !== null) auditParentNumbers.add(n);
//     }

//     if (isRejectedRequestState(requestState)) {
//       requestStateSkipped.push({ id, number });
//       const n = normalizeNumber(number);
//       if (n !== null) requestStateNumbers.add(n);
//     }
//   });

//   console.log(`Total data rows: ${totalRows}`);
//   console.log(
//     `Skipped by AuditParentId  : ${auditParentSkipped.length} rows (unique Numbers: ${auditParentNumbers.size})`,
//   );
//   console.log(
//     `Skipped by RequestState   : ${requestStateSkipped.length} rows (unique Numbers: ${requestStateNumbers.size})`,
//   );

//   // ---------- 2) Write SkippedRows sheets ----------
//   writeIdNumberSheet(workbook, OUT_AUDIT_PARENT_ROWS, auditParentSkipped);
//   writeIdNumberSheet(workbook, OUT_REQUEST_STATE_ROWS, requestStateSkipped);

//   console.log(
//     `Sheet "${OUT_AUDIT_PARENT_ROWS}" written (${auditParentSkipped.length} rows)`,
//   );
//   console.log(
//     `Sheet "${OUT_REQUEST_STATE_ROWS}" written (${requestStateSkipped.length} rows)`,
//   );

//   // ---------- 3) Read Testcase_Remediate ----------
//   const remediateSheet = workbook.getWorksheet(REMEDIATE_SHEET_NAME);
//   if (!remediateSheet) {
//     console.error(
//       `Sheet "${REMEDIATE_SHEET_NAME}" not found. Available: ${workbook.worksheets
//         .map((w) => w.name)
//         .join(", ")}`,
//     );
//     await workbook.xlsx.writeFile(INPUT_FILE);
//     console.log(`Workbook saved with skip sheets only.`);
//     return;
//   }

//   console.log(`Reading sheet "${REMEDIATE_SHEET_NAME}"...`);

//   // Find "Number" column
//   const remediateHeaderRow = remediateSheet.getRow(1);
//   const remediateHeaderValues = remediateHeaderRow.values || [];
//   let numberColumnIndex = -1;

//   for (let col = 1; col < remediateHeaderValues.length; col++) {
//     const header = String(remediateHeaderValues[col] ?? "").trim();
//     if (header.toLowerCase() === "number") {
//       numberColumnIndex = col;
//       break;
//     }
//   }

//   if (numberColumnIndex === -1) {
//     console.error(
//       `Column "Number" not found in "${REMEDIATE_SHEET_NAME}" header.`,
//     );
//     await workbook.xlsx.writeFile(INPUT_FILE);
//     return;
//   }

//   const headerArray = rowValuesToArray(remediateHeaderValues);

//   console.log(
//     `"Number" column found at position ${numberColumnIndex}. Header columns: ${headerArray.length}`,
//   );

//   // ---------- 4) Scan Testcase_Remediate for matches ----------
//   const auditParentMatches = [];
//   const requestStateMatches = [];

//   remediateSheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
//     if (rowNumber === 1) return;

//     const numberValue = normalizeNumber(row.getCell(numberColumnIndex).value);
//     if (numberValue === null) return;

//     const rowArray = rowValuesToArray(row.values);

//     if (auditParentNumbers.has(numberValue)) {
//       auditParentMatches.push({ values: rowArray });
//     }
//     if (requestStateNumbers.has(numberValue)) {
//       requestStateMatches.push({ values: rowArray });
//     }
//   });

//   console.log(
//     `Matches for AuditParent Numbers : ${auditParentMatches.length} rows`,
//   );
//   console.log(
//     `Matches for RequestState Numbers: ${requestStateMatches.length} rows`,
//   );

//   // ---------- 5) Write SkippedRemediate sheets ----------
//   writeFullRowsSheet(
//     workbook,
//     OUT_AUDIT_PARENT_REMEDIATE,
//     headerArray,
//     auditParentMatches,
//   );
//   writeFullRowsSheet(
//     workbook,
//     OUT_REQUEST_STATE_REMEDIATE,
//     headerArray,
//     requestStateMatches,
//   );

//   console.log(
//     `Sheet "${OUT_AUDIT_PARENT_REMEDIATE}" written (${auditParentMatches.length} rows)`,
//   );
//   console.log(
//     `Sheet "${OUT_REQUEST_STATE_REMEDIATE}" written (${requestStateMatches.length} rows)`,
//   );

//   // ---------- 6) Save ----------
//   await workbook.xlsx.writeFile(INPUT_FILE);
//   console.log(`\nWorkbook saved to ${INPUT_FILE}`);

//   // ---------- Final summary ----------
//   console.log("\n════════════ SUMMARY ════════════");
//   console.log(`Total data rows              : ${totalRows}`);
//   console.log(`Skipped by AuditParentId     : ${auditParentSkipped.length}`);
//   console.log(`Skipped by RequestState      : ${requestStateSkipped.length}`);
//   console.log(`Remediate rows (AuditParent) : ${auditParentMatches.length}`);
//   console.log(`Remediate rows (RequestState): ${requestStateMatches.length}`);
//   console.log("═════════════════════════════════");
// }

// main().catch((err) => {
//   console.error("Fatal error:", err?.message || err);
//   process.exitCode = 1;
// });

//===========================================================================================
//===========================================================================================
//===========================================================================================
//===========================================================================================

const ExcelJS = require("exceljs");
const axios = require("axios");
const https = require("https");

const INPUT_FILE = "./test2.xlsx";

const INPUT_SHEET_NAME = "RequestPentestInfo";
const REMEDIATE_SHEET_NAME = "Testcase_Remediate";

const OUT_AUDIT_PARENT_ROWS = "SkippedRows_AuditParent";
const OUT_REQUEST_STATE_ROWS = "SkippedRows_RequestState";
const OUT_OTHER_ROWS = "SkippedRows_Other";

const OUT_AUDIT_PARENT_REMEDIATE = "SkippedRemediate_AuditParent";
const OUT_REQUEST_STATE_REMEDIATE = "SkippedRemediate_RequestState";
const OUT_OTHER_REMEDIATE = "SkippedRemediate_Other";

// ---------- Config ----------
const ADMIN_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZWI5NmYyNi00NGZmLTQ0YmMtOTYyNi1iYTg5YWQ0YmIxMGIiLCJpYXQiOjE3OTIzMDE5NzYsImV4cCI6MTc5NDg5Mzk3Nn0.hZrrLdV3st8bOd7JvhmZ8ehfEVtfu9YRB7wCY_Or6H8";

const ASSET_BASE_URL =
  "https://asset-api-development.secuscope.iranet.net/asset-management/api/v1/admin/asset";
const USER_BASE_URL =
  "https://idp-api-development.secuscope.iranet.net/idp/api/v1/admin/users";

// Dev-only: allow self-signed certs
const httpsAgent = new https.Agent({ rejectUnauthorized: false });

// ---------- Skip rules ----------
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

function isChildRequest(auditParentId) {
  return Number(auditParentId) !== 0;
}

function isRejectedRequestState(requestState) {
  return REJECT_STATES.has(String(requestState ?? "").trim());
}

function isSkipPentestState(pentestState) {
  const s = String(pentestState ?? "").trim();
  if (s === "" || s.toUpperCase() === "NULL" || s === "RejectAmniat")
    return { skip: true, reason: "EMPTY_OR_REJECTED_PENTEST_STATE" };
  if (!KNOWN_PENTEST_STATES.has(s))
    return { skip: true, reason: "UNKNOWN_PENTEST_STATE" };
  return { skip: false };
}

// ---------- Helpers ----------
function normalizeNumber(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s === "" ? null : s;
}

function rowValuesToArray(rowValues) {
  const arr = [];
  for (let i = 1; i < rowValues.length; i++) arr.push(rowValues[i] ?? "");
  return arr;
}

function extractUsernameFromEmail(email) {
  if (!email) return null;
  const s = String(email).trim();
  if (!s) return null;
  if (!s.includes("@")) return s;
  return s.split("@")[0];
}

function toFullAdUsername(username) {
  if (!username) return null;
  const s = String(username).trim();
  if (!s) return null;
  if (s.includes("\\") || s.includes("/")) return s;
  return `iranet\\${s}`;
}

function extractUserEntityFromResponse(response) {
  return (
    response?.data?.data?.data?.[0] ??
    response?.data?.data?.[0] ??
    response?.data?.data?.users?.[0] ??
    response?.data?.users?.[0] ??
    response?.data?.[0] ??
    null
  );
}

function replaceSheet(workbook, name) {
  const existing = workbook.getWorksheet(name);
  if (existing) workbook.removeWorksheet(existing.id);
  return workbook.addWorksheet(name);
}

// Write Id / Number (+ optional SkipReason) by explicit cell index
function writeIdNumberSheet(workbook, sheetName, rows, includeReason = false) {
  const sheet = replaceSheet(workbook, sheetName);

  const headers = includeReason
    ? ["Id", "Number", "SkipReason"]
    : ["Id", "Number"];

  const headerRow = sheet.getRow(1);
  headers.forEach((h, idx) => {
    headerRow.getCell(idx + 1).value = h;
  });
  headerRow.font = { bold: true };

  sheet.columns = headers.map((h) => ({ width: Math.max(18, h.length + 4) }));

  rows.forEach((r, i) => {
    const row = sheet.getRow(i + 2);
    row.getCell(1).value = r.id ?? "";
    row.getCell(2).value = r.number ?? "";
    if (includeReason) {
      row.getCell(3).value = r.reason ?? "";
    }
  });

  sheet.views = [{ state: "frozen", ySplit: 1 }];
  return sheet;
}

// Write full source rows (+ optional SkipReason) by explicit cell index
function writeFullRowsSheet(
  workbook,
  sheetName,
  headerArray,
  matchedRows,
  includeReason = false,
) {
  const sheet = replaceSheet(workbook, sheetName);

  const finalHeader = includeReason
    ? [...headerArray, "SkipReason"]
    : headerArray;

  const headerRow = sheet.getRow(1);
  finalHeader.forEach((h, idx) => {
    headerRow.getCell(idx + 1).value = h ?? "";
  });
  headerRow.font = { bold: true };

  sheet.columns = finalHeader.map((h) => ({
    width: Math.max(15, String(h ?? "").length + 2),
  }));

  matchedRows.forEach((r, i) => {
    const row = sheet.getRow(i + 2);

    // 1..N: original source columns
    for (let col = 0; col < headerArray.length; col++) {
      row.getCell(col + 1).value = r.values[col] ?? "";
    }

    // N+1: SkipReason (only when includeReason is true)
    if (includeReason) {
      row.getCell(headerArray.length + 1).value = r.reason ?? "";
    }
  });

  sheet.views = [{ state: "frozen", ySplit: 1 }];
  return sheet;
}

// ---------- APIs ----------
async function fetchAsset(externalRefId) {
  try {
    const response = await axios.get(ASSET_BASE_URL, {
      params: { skip: 0, take: 10, externalRefId },
      headers: {
        accept: "application/json",
        Cookie: `admin_access_token=${ADMIN_TOKEN}`,
      },
      httpsAgent,
    });
    const asset = response?.data?.data?.data?.[0] ?? null;
    if (!asset) return null;
    const assetReferenceId = asset?.asset?.referenceId ?? null;
    const assetTypeId =
      asset?.asset?.assetTypeId ??
      asset?.assetTypeVersion?.assetTypeId ??
      asset?.assetTypeVersion?.assetType?.id ??
      null;
    if (!assetReferenceId || !assetTypeId) return null;
    return asset;
  } catch (err) {
    console.error(
      `[Asset] API error for externalRefId=${externalRefId}:`,
      err.response?.status,
      err.response?.data || err.message,
    );
    return null;
  }
}

async function fetchUser(username) {
  try {
    const response = await axios.get(USER_BASE_URL, {
      params: {
        skip: 0,
        take: 10,
        username,
        orderBy: "username",
        orderDirection: "ASC",
      },
      headers: {
        accept: "application/json",
        Cookie: `admin_access_token=${ADMIN_TOKEN}`,
      },
      httpsAgent,
    });
    return extractUserEntityFromResponse(response);
  } catch (err) {
    console.error(
      `[User] API error for username=${username}:`,
      err.response?.status,
      err.response?.data || err.message,
    );
    return null;
  }
}

// ---------- "Other" skip evaluation ----------
async function evaluateOtherSkip(item) {
  const ps = isSkipPentestState(item.pentestState);
  if (ps.skip) return ps.reason;

  const externalRefId = `${item.systemName}@${item.systemId}`;
  const asset = await fetchAsset(externalRefId);
  if (!asset) return "ASSET_INCOMPLETE";

  const requesterUsername = extractUsernameFromEmail(item.requesterEmail);
  if (!requesterUsername) return "REQUESTER_USERNAME_INVALID";

  const requesterFullUsername = toFullAdUsername(requesterUsername);
  if (!requesterFullUsername) return "REQUESTER_AD_USERNAME_INVALID";

  const requester = await fetchUser(requesterUsername);
  if (!requester) return "REQUESTER_NOT_FOUND";

  return null;
}

// ---------- Main ----------
async function main() {
  console.log(`Reading ${INPUT_FILE}...`);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(INPUT_FILE);

  const requestSheet = workbook.getWorksheet(INPUT_SHEET_NAME);
  if (!requestSheet) {
    console.error(
      `Sheet "${INPUT_SHEET_NAME}" not found. Available: ${workbook.worksheets
        .map((w) => w.name)
        .join(", ")}`,
    );
    process.exit(1);
  }

  console.log(`Reading sheet "${INPUT_SHEET_NAME}"...`);

  const auditParentSkipped = [];
  const requestStateSkipped = [];
  const otherSkipped = [];

  const auditParentNumbers = new Set();
  const requestStateNumbers = new Set();
  const otherNumbers = new Set();
  const otherReasonsByNumber = new Map(); // number -> Set(reason)

  const rows = [];
  requestSheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    rows.push({
      rowNumber,
      id: row.getCell(1).value,
      auditParentId: row.getCell(3).value,
      systemId: row.getCell(4).value,
      systemName: row.getCell(5).value,
      number: row.getCell(6).value,
      requesterEmail: row.getCell(7).value,
      requestState: row.getCell(24).value,
      pentestState: row.getCell(27).value,
    });
  });

  console.log(`Total data rows: ${rows.length}`);

  // ---------- 1) AuditParent & RequestState ----------
  for (const item of rows) {
    if (isChildRequest(item.auditParentId)) {
      auditParentSkipped.push({ id: item.id, number: item.number });
      const n = normalizeNumber(item.number);
      if (n !== null) auditParentNumbers.add(n);
    }

    if (isRejectedRequestState(item.requestState)) {
      requestStateSkipped.push({ id: item.id, number: item.number });
      const n = normalizeNumber(item.number);
      if (n !== null) requestStateNumbers.add(n);
    }
  }

  console.log(
    `Skipped by AuditParentId  : ${auditParentSkipped.length} rows (unique Numbers: ${auditParentNumbers.size})`,
  );
  console.log(
    `Skipped by RequestState   : ${requestStateSkipped.length} rows (unique Numbers: ${requestStateNumbers.size})`,
  );

  // ---------- 2) "Other" skip reasons ----------
  console.log(`\nEvaluating "other" skip reasons...`);

  for (let i = 0; i < rows.length; i++) {
    const item = rows[i];
    const reason = await evaluateOtherSkip(item);

    if (reason) {
      otherSkipped.push({
        id: item.id,
        number: item.number,
        reason,
        rowNumber: item.rowNumber,
      });
      const n = normalizeNumber(item.number);
      if (n !== null) {
        otherNumbers.add(n);
        if (!otherReasonsByNumber.has(n)) {
          otherReasonsByNumber.set(n, new Set());
        }
        otherReasonsByNumber.get(n).add(reason);
      }

      console.log(
        `[${i + 1}/${rows.length}] rowNumber=${item.rowNumber} id=${item.id} number=${item.number} → SKIPPED (${reason})`,
      );
    } else {
      if ((i + 1) % 50 === 0 || i === rows.length - 1) {
        console.log(`[${i + 1}/${rows.length}] processed`);
      }
    }
  }

  console.log(
    `Skipped by "other" reasons : ${otherSkipped.length} rows (unique Numbers: ${otherNumbers.size})`,
  );

  const reasonCounts = {};
  for (const s of otherSkipped) {
    reasonCounts[s.reason] = (reasonCounts[s.reason] || 0) + 1;
  }
  console.log(`\n"Other" skip reason breakdown:`);
  for (const [reason, count] of Object.entries(reasonCounts)) {
    console.log(`  • ${reason}: ${count}`);
  }

  // ---------- 3) Write SkippedRows_* sheets ----------
  writeIdNumberSheet(
    workbook,
    OUT_AUDIT_PARENT_ROWS,
    auditParentSkipped,
    false,
  );
  writeIdNumberSheet(
    workbook,
    OUT_REQUEST_STATE_ROWS,
    requestStateSkipped,
    false,
  );
  writeIdNumberSheet(workbook, OUT_OTHER_ROWS, otherSkipped, true);

  console.log(
    `\nSheet "${OUT_AUDIT_PARENT_ROWS}" written (${auditParentSkipped.length} rows)`,
  );
  console.log(
    `Sheet "${OUT_REQUEST_STATE_ROWS}" written (${requestStateSkipped.length} rows)`,
  );
  console.log(
    `Sheet "${OUT_OTHER_ROWS}" written (${otherSkipped.length} rows, with SkipReason)`,
  );

  // ---------- 4) Read Testcase_Remediate ----------
  const remediateSheet = workbook.getWorksheet(REMEDIATE_SHEET_NAME);
  if (!remediateSheet) {
    console.error(
      `Sheet "${REMEDIATE_SHEET_NAME}" not found. Available: ${workbook.worksheets
        .map((w) => w.name)
        .join(", ")}`,
    );
    await workbook.xlsx.writeFile(INPUT_FILE);
    console.log(`Workbook saved with skip sheets only.`);
    return;
  }

  console.log(`\nReading sheet "${REMEDIATE_SHEET_NAME}"...`);

  const remediateHeaderRow = remediateSheet.getRow(1);
  const remediateHeaderValues = remediateHeaderRow.values || [];
  let numberColumnIndex = -1;

  for (let col = 1; col < remediateHeaderValues.length; col++) {
    const header = String(remediateHeaderValues[col] ?? "").trim();
    if (header.toLowerCase() === "number") {
      numberColumnIndex = col;
      break;
    }
  }

  if (numberColumnIndex === -1) {
    console.error(
      `Column "Number" not found in "${REMEDIATE_SHEET_NAME}" header.`,
    );
    await workbook.xlsx.writeFile(INPUT_FILE);
    return;
  }

  const headerArray = rowValuesToArray(remediateHeaderValues);
  console.log(
    `"Number" column at position ${numberColumnIndex}; header has ${headerArray.length} columns.`,
  );

  // ---------- 5) Match Testcase_Remediate rows ----------
  const auditParentMatches = [];
  const requestStateMatches = [];
  const otherMatches = [];

  remediateSheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;

    const numberValue = normalizeNumber(row.getCell(numberColumnIndex).value);
    if (numberValue === null) return;

    const rowArray = rowValuesToArray(row.values);
    // Pad to header length so cell-by-cell writes always align
    while (rowArray.length < headerArray.length) rowArray.push("");

    if (auditParentNumbers.has(numberValue)) {
      auditParentMatches.push({ values: rowArray });
    }
    if (requestStateNumbers.has(numberValue)) {
      requestStateMatches.push({ values: rowArray });
    }
    if (otherNumbers.has(numberValue)) {
      const reasonsSet = otherReasonsByNumber.get(numberValue);
      const reason = reasonsSet ? Array.from(reasonsSet).join(" | ") : "";
      otherMatches.push({ values: rowArray, reason });
    }
  });

  console.log(`\nMatches in "${REMEDIATE_SHEET_NAME}":`);
  console.log(`  • AuditParent  : ${auditParentMatches.length} rows`);
  console.log(`  • RequestState : ${requestStateMatches.length} rows`);
  console.log(`  • Other        : ${otherMatches.length} rows`);

  // ---------- 6) Write SkippedRemediate_* sheets ----------
  writeFullRowsSheet(
    workbook,
    OUT_AUDIT_PARENT_REMEDIATE,
    headerArray,
    auditParentMatches,
    false,
  );
  writeFullRowsSheet(
    workbook,
    OUT_REQUEST_STATE_REMEDIATE,
    headerArray,
    requestStateMatches,
    false,
  );
  writeFullRowsSheet(
    workbook,
    OUT_OTHER_REMEDIATE,
    headerArray,
    otherMatches,
    true,
  );

  console.log(
    `\nSheet "${OUT_AUDIT_PARENT_REMEDIATE}" written (${auditParentMatches.length} rows)`,
  );
  console.log(
    `Sheet "${OUT_REQUEST_STATE_REMEDIATE}" written (${requestStateMatches.length} rows)`,
  );
  console.log(
    `Sheet "${OUT_OTHER_REMEDIATE}" written (${otherMatches.length} rows, with SkipReason)`,
  );

  // ---------- 7) Save ----------
  await workbook.xlsx.writeFile(INPUT_FILE);
  console.log(`\nWorkbook saved to ${INPUT_FILE}`);

  // ---------- Summary ----------
  console.log("\n════════════ SUMMARY ════════════");
  console.log(`Total data rows                : ${rows.length}`);
  console.log(`Skipped by AuditParentId       : ${auditParentSkipped.length}`);
  console.log(`Skipped by RequestState        : ${requestStateSkipped.length}`);
  console.log(`Skipped by "other" reasons     : ${otherSkipped.length}`);
  console.log(
    `  └ reason breakdown           : ${JSON.stringify(reasonCounts)}`,
  );
  console.log(`Remediate rows (AuditParent)   : ${auditParentMatches.length}`);
  console.log(`Remediate rows (RequestState)  : ${requestStateMatches.length}`);
  console.log(`Remediate rows (Other)         : ${otherMatches.length}`);
  console.log("═════════════════════════════════");
}

main().catch((err) => {
  console.error("Fatal error:", err?.message || err);
  process.exitCode = 1;
});
