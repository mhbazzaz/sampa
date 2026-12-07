// // ============================================================================
// // SAMPA Content + Remediate Migration Script
// // - Reads 3 sheets: RequestPentestInfo, Testcase_Remediate, Result_Images
// // - For each testcase content:
// //     * legacyId  ← Testcase_Remediate.resultItemId
// //     * attachments ← Result_Images.Name (rows where Result_Images.resultItemId
// //                     matches Testcase_Remediate.resultItemId)
// //     * observations ← Testcase_Remediate.ResultDescription
// //     * status     ← Testcase_Remediate.PassFail  (via mapStatus)
// //     * criticality ← Testcase_Remediate.Risk    (via mapCriticality)
// //     * testcaseItemId ← resolved via GET /admin/test-case/item/data-migration
// //                        using Testcase_Remediate.SubClassId
// // - Creates remediates for rows with mappable Description
// // ============================================================================

// const ExcelJS = require("exceljs");
// const https = require("https");
// const fs = require("fs");
// const path = require("path");
// const crypto = require("crypto");
// const axios = require("axios");

// // ---------------------------------------------------------------------------
// // 1. CONFIG
// // ---------------------------------------------------------------------------
// const CONFIG = {
//   MAX_COLS: 300,
//   API_CONCURRENCY: 10,
//   MAX_RETRIES: 3,
//   RETRY_BASE_MS: 500,
//   PROGRESS_EVERY: 25,
//   DEBUG_FIRST_ROWS: 3,
//   MAX_ROWS_SCAN: 200_000,
//   MAX_HEADER_SCAN: 100,

//   DEBUG_EXCEL: true,
//   RUN_AUTH_PROBE: true,

//   BASE_URL: "https://sampa-api-staging.secuscope.iranet.net",
//   USER_BASE_URL:
//     "https://idp-api-staging.secuscope.iranet.net/idp/api/v1/admin/users/data-migration",
//   EXCEL_FILE: process.env.EXCEL_FILE || "./test2.xlsx",

//   SHEET_REQUESTS: "RequestPentestInfo",
//   SHEET_TESTCASES: "Testcase_Remediate",
//   SHEET_RESULT_IMAGES: "Result_Images",

//   // ★ Prefix prepended to every attachment Name
//   ATTACHMENT_URL_PREFIX: "/sampa/files/test-case/content/attachments/",
// };

// const RUN_ID = crypto.randomUUID();

// const LOG_FILE = path.join(
//   process.cwd(),
//   `migration-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`,
// );

// const DEBUG_LOG_FILE = path.join(
//   process.cwd(),
//   `debug-remediate-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`,
// );

// // ---------------------------------------------------------------------------
// // 2. AUTH
// // ---------------------------------------------------------------------------
// const TOKENS = {
//   USER: {
//     value:
//       "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJiZjhhMzI2YS1jOWQ0LTQwMDMtYWEyOC1iMTk2YjI3OTdiNmMiLCJpYXQiOjE3OTM1NDA5MjQsImV4cCI6MTc5MzYyNzMyNH0.wOrmXOAAKRUGC4GxESeBUdp0f8zxCM0Xi690gZ_rxYk",
//     cookieName: "access_token",
//   },
//   ADMIN: {
//     value:
//       "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI5YzcwYTY4MS1lY2U5LTQ0MGEtYjQyZC1hZDJlNDc1MWE0YjAiLCJpYXQiOjE3OTM1MzkyMjUsImV4cCI6MTc5NjEzMTIyNX0.knUQQRTHxuOsqd-Jp0i1JlW0GD-a0m5L2Nk696UlPs8",
//     cookieName: "admin_access_token",
//   },
// };

// const TOKEN_BY_ENDPOINT = {
//   "GET  /assessment/data-migration": "USER",
//   "GET  /admin/test-case/item/data-migration": "ADMIN",
//   "POST /admin/test-case/content": "ADMIN",
//   "GET  /admin/user": "ADMIN",
//   "POST /test-case/remediate/data-migration": "USER",
// };

// // ---------------------------------------------------------------------------
// // 3. HTTP CLIENTS
// // ---------------------------------------------------------------------------
// const httpsAgent = new https.Agent({
//   rejectUnauthorized: false,
//   keepAlive: true,
//   maxSockets: CONFIG.API_CONCURRENCY * 2,
// });

// const httpByToken = {};
// for (const [name, config] of Object.entries(TOKENS)) {
//   if (!config.value) continue;
//   httpByToken[name] = axios.create({
//     httpsAgent,
//     timeout: 60000,
//     headers: {
//       Cookie: `${config.cookieName}=${config.value}`,
//       "Content-Type": "application/json",
//       accept: "*/*",
//     },
//   });
// }

// function httpFor(endpointKey) {
//   const tokenName = TOKEN_BY_ENDPOINT[endpointKey];
//   if (!tokenName)
//     throw new Error(`No token configured for endpoint "${endpointKey}"`);

//   const client = httpByToken[tokenName];
//   if (!client)
//     throw new Error(
//       `Missing token "${tokenName}" for endpoint "${endpointKey}"`,
//     );

//   return { client, tokenName };
// }

// // ---------------------------------------------------------------------------
// // 4. LOGGING
// // ---------------------------------------------------------------------------
// const logStream = fs.createWriteStream(LOG_FILE, { flags: "a" });
// const debugLogStream = fs.createWriteStream(DEBUG_LOG_FILE, { flags: "a" });

// let logWriteError = null;
// let debugLogWriteError = null;

// logStream.on("error", (err) => {
//   logWriteError = err;
//   console.error(`[LOGGER] Unable to write log file: ${err.message}`);
// });

// debugLogStream.on("error", (err) => {
//   debugLogWriteError = err;
//   console.error(
//     `[DEBUG-LOGGER] Unable to write debug log file: ${err.message}`,
//   );
// });

// const LEVELS = { DEBUG: 10, INFO: 20, SKIP: 25, WARN: 30, ERROR: 40 };

// const MIN_LEVEL = process.env.LOG_LEVEL
//   ? String(process.env.LOG_LEVEL).toUpperCase()
//   : "INFO";

// function safeJson(value) {
//   try {
//     return JSON.stringify(value);
//   } catch {
//     return JSON.stringify({ unserializable: String(value) });
//   }
// }

// function errorDetails(err) {
//   return {
//     name: err?.name,
//     message: err?.message ?? String(err),
//     code: err?.code,
//     httpStatus: err?.response?.status,
//     responseData: err?.response?.data,
//   };
// }

// function log(level, message, fields = {}) {
//   const normalizedLevel = LEVELS[level] ? level : "INFO";
//   if (LEVELS[normalizedLevel] < (LEVELS[MIN_LEVEL] ?? LEVELS.INFO)) return;

//   const event = {
//     timestamp: new Date().toISOString(),
//     level: normalizedLevel,
//     runId: RUN_ID,
//     message,
//     ...fields,
//   };

//   const fileLine = safeJson(event);
//   const consoleLine =
//     `[${event.timestamp}] [${normalizedLevel}] [run=${RUN_ID}] ${message}` +
//     (Object.keys(fields).length ? ` | ${safeJson(fields)}` : "");

//   const consoleMethod =
//     normalizedLevel === "ERROR"
//       ? console.error
//       : normalizedLevel === "WARN" || normalizedLevel === "SKIP"
//         ? console.warn
//         : console.log;

//   consoleMethod(consoleLine);

//   if (!logWriteError) logStream.write(fileLine + "\n");
// }

// function dlog(message, fields = {}) {
//   const event = {
//     timestamp: new Date().toISOString(),
//     runId: RUN_ID,
//     message,
//     ...fields,
//   };
//   if (!debugLogWriteError) debugLogStream.write(safeJson(event) + "\n");
// }

// function logSection(title, fields = {}) {
//   log("INFO", `========== ${title} ==========`, fields);
// }

// function rowContext(row = {}) {
//   return {
//     excelRow: row.__rowNumber ?? null,
//     id: row.__id ?? row.Id ?? null,
//     number: row.__number ?? row.Number ?? null,
//   };
// }

// function logRowAbort(kind, row, stage, err, context = {}) {
//   log(
//     "ERROR",
//     "Row/testcase flow aborted; remaining steps for this item will be skipped",
//     {
//       phase: kind,
//       stage,
//       ...rowContext(row),
//       context,
//       error: errorDetails(err),
//     },
//   );
// }

// // ---------------------------------------------------------------------------
// // 5. GENERIC HELPERS
// // ---------------------------------------------------------------------------
// function isRootAuditParentId(value) {
//   return (
//     value === 0 ||
//     value === "0" ||
//     value === null ||
//     value === undefined ||
//     value === ""
//   );
// }

// function isNullString(value) {
//   return (
//     value !== null &&
//     value !== undefined &&
//     String(value).trim().toUpperCase() === "NULL"
//   );
// }

// function isPassValue(value) {
//   return (
//     value !== null &&
//     value !== undefined &&
//     String(value).trim().toUpperCase() === "PASS"
//   );
// }

// function isNaValue(value) {
//   if (value === null || value === undefined) return false;
//   const key = String(value)
//     .trim()
//     .toUpperCase()
//     .replace(/[\s_-]+/g, "");
//   return key === "NA" || key === "NOTAPPLICABLE";
// }

// function isNotSetValue(value) {
//   if (value === null || value === undefined) return false;
//   const key = String(value)
//     .trim()
//     .toUpperCase()
//     .replace(/[\s_-]+/g, "");
//   return key === "NOTSET" || key === "NOTSETVALUE";
// }

// function isSkippedPassFailValue(value) {
//   return isNaValue(value) || isNotSetValue(value);
// }

// function cellToString(value) {
//   if (value === null || value === undefined) return "";
//   if (typeof value === "string") return value;
//   if (typeof value === "number" || typeof value === "boolean")
//     return String(value);
//   if (value instanceof Date) return value.toISOString();

//   if (typeof value === "object") {
//     if (Array.isArray(value.richText)) {
//       return value.richText.map((item) => item.text ?? "").join("");
//     }
//     if ("result" in value) return cellToString(value.result);
//     if ("text" in value) return cellToString(value.text);
//     if ("hyperlink" in value) return value.text ?? value.hyperlink ?? "";
//   }

//   try {
//     return String(value);
//   } catch {
//     return "";
//   }
// }

// function normalizeHeader(value) {
//   return String(value ?? "")
//     .replace(/\u00A0/g, " ")
//     .replace(/\s+/g, " ")
//     .trim();
// }

// /**
//  * Normalize an ID string for matching (strip whitespace, lowercase).
//  * Handles Excel numeric cells that come through as "95636" or "95636.0".
//  */
// function normalizeIdForMatch(value) {
//   if (value === null || value === undefined) return "";
//   let s = String(value).trim();
//   if (/^\d+\.0+$/.test(s)) {
//     s = s.split(".")[0];
//   }
//   return s;
// }

// function buildParentChain(row, byId) {
//   if (isRootAuditParentId(row.AuditParentId)) return [];

//   const chain = [];
//   const visited = new Set([String(row.Id)]);
//   let currentId = row.AuditParentId;

//   while (
//     currentId !== undefined &&
//     currentId !== null &&
//     String(currentId) !== ""
//   ) {
//     const key = String(currentId);
//     if (visited.has(key)) {
//       log("WARN", "Cycle detected in AuditParentId hierarchy", {
//         ...rowContext(row),
//         repeatedParentId: key,
//       });
//       break;
//     }
//     visited.add(key);

//     const parent = byId.get(key);
//     if (!parent) {
//       log("WARN", "Parent row not found in workbook", {
//         ...rowContext(row),
//         missingParentId: key,
//       });
//       break;
//     }
//     chain.push(parent);
//     if (isRootAuditParentId(parent.AuditParentId)) break;
//     currentId = parent.AuditParentId;
//   }

//   return chain;
// }

// // ---------------------------------------------------------------------------
// // 6. EMAIL / AD USERNAME HELPERS
// // ---------------------------------------------------------------------------
// function extractUsernameFromEmail(email) {
//   if (!email) return null;
//   const normalizedEmail = String(email).trim();
//   if (!normalizedEmail.includes("@")) return normalizedEmail;
//   return normalizedEmail.split("@")[0];
// }

// function toFullAdUsername(username) {
//   if (!username) return null;
//   let normalized = String(username).trim();
//   if (!normalized) return null;
//   if (normalized.includes("\\"))
//     normalized = normalized.split("\\").pop().trim();
//   if (normalized.includes("/")) normalized = normalized.split("/").pop().trim();
//   return normalized || null;
// }

// function extractUserEntityFromResponse(response) {
//   return (
//     response?.data?.data?.data?.[0] ??
//     response?.data?.data?.[0] ??
//     response?.data?.data?.users?.[0] ??
//     response?.data?.users?.[0] ??
//     response?.data?.[0] ??
//     null
//   );
// }

// // ---------------------------------------------------------------------------
// // 7. VALUE MAPPERS
// // ---------------------------------------------------------------------------
// const CONTENT_CRITICALITY = {
//   blocker: "blocker",
//   high: "high",
//   medium: "medium",
//   low: "low",
// };

// const ALLOWED_CRITICALITY_VALUES = Object.values(CONTENT_CRITICALITY);

// const CONTENT_STATUS = {
//   accepted: "accepted",
//   failed: "failed",
//   notApplicable: "notApplicable",
//   notPerforming: "notPerforming",
// };

// const DISALLOWED_CRITICALITY_STATUSES = [
//   CONTENT_STATUS.notApplicable,
//   CONTENT_STATUS.accepted,
// ];

// const REQUIRED_CRITICALITY_STATUSES = [
//   CONTENT_STATUS.notPerforming,
//   CONTENT_STATUS.failed,
// ];

// const REMEDIATE_APPROACH = {
//   Avoidance: "avoidance",
//   Mitigate: "mitigate",
//   Transfer: "transfer",
//   Rejection: "rejection",
//   Retention: "retention",
// };

// function mapCriticality(riskValue) {
//   if (riskValue === null || riskValue === undefined)
//     return CONTENT_CRITICALITY.low;
//   const key = String(riskValue).trim().toLowerCase();
//   if (key === "critical" || key === "blocker")
//     return CONTENT_CRITICALITY.blocker;
//   if (key === "high") return CONTENT_CRITICALITY.high;
//   if (key === "medium") return CONTENT_CRITICALITY.medium;
//   if (key === "low") return CONTENT_CRITICALITY.low;
//   return CONTENT_CRITICALITY.low;
// }

// function mapStatus(passFailValue) {
//   if (passFailValue === null || passFailValue === undefined) {
//     return CONTENT_STATUS.notApplicable;
//   }
//   const key = String(passFailValue).trim().toLowerCase().replace(/\s+/g, "");
//   if (key === "fail" || key === "failed") return CONTENT_STATUS.failed;
//   if (key === "pass" || key === "passed") return CONTENT_STATUS.accepted;
//   if (key === "na" || key === "n/a" || key === "notapplicable") {
//     return CONTENT_STATUS.notApplicable;
//   }
//   if (key === "notperforming" || key === "notperformed") {
//     return CONTENT_STATUS.notPerforming;
//   }
//   if (key === "notset" || key === "notsetvalue" || key === "") {
//     return CONTENT_STATUS.notApplicable;
//   }
//   return CONTENT_STATUS.notApplicable;
// }

// /**
//  * Build the content POST payload.
//  *
//  * ★ attachments are now full URLs:
//  *     ${ATTACHMENT_URL_PREFIX}${Name}
//  *   e.g. "/sampa/files/test-case/content/attachments/scan-01.png"
//  */
// function buildContentPayload(
//   tc,
//   { assessmentRequestId, testcaseItemId, resultImagesByResultItemId },
// ) {
//   const status = mapStatus(tc.PassFail);

//   const payload = {
//     observations: tc.ResultDescription ?? "",
//     status,
//     assessmentRequestId,
//     testcaseItemId,
//   };

//   const resultItemIdRaw = tc.resultItemId;
//   const resultItemIdStr = normalizeIdForMatch(resultItemIdRaw);

//   if (resultItemIdStr !== "") {
//     payload.legacyId = resultItemIdStr;

//     if (resultImagesByResultItemId) {
//       const matches = resultImagesByResultItemId.get(resultItemIdStr);
//       if (Array.isArray(matches) && matches.length > 0) {
//         // ★ Prepend the URL prefix to every attachment name
//         payload.attachments = matches.map(
//           (name) => `${CONFIG.ATTACHMENT_URL_PREFIX}${name}`,
//         );
//       }
//     }
//   }

//   if (DISALLOWED_CRITICALITY_STATUSES.includes(status)) {
//     return {
//       ok: true,
//       payload,
//       status,
//       criticality: null,
//       criticalitySuppressed: true,
//     };
//   }

//   if (REQUIRED_CRITICALITY_STATUSES.includes(status)) {
//     const criticality = mapCriticality(tc.Risk);
//     if (!ALLOWED_CRITICALITY_VALUES.includes(criticality)) {
//       return {
//         ok: false,
//         status,
//         criticality,
//         error: `Mapped criticality "${criticality}" is not one of ${ALLOWED_CRITICALITY_VALUES.join(
//           "|",
//         )}`,
//       };
//     }
//     payload.criticality = criticality;
//     return {
//       ok: true,
//       payload,
//       status,
//       criticality,
//       criticalitySuppressed: false,
//     };
//   }

//   return {
//     ok: false,
//     status,
//     criticality: null,
//     error: `Unknown mapped status "${status}"`,
//   };
// }

// function mapApproach(riskTypeValue) {
//   if (riskTypeValue === null || riskTypeValue === undefined) return undefined;

//   const raw = String(riskTypeValue).trim();
//   if (raw === "") return undefined;
//   if (/^-?\d+$/.test(raw)) return undefined;
//   if (raw.toUpperCase() === "NULL") return undefined;

//   const englishPart = raw
//     .split(/[-\u2013\u2014\u2212]/)[0]
//     .trim()
//     .toLowerCase();
//   const fullLower = raw.toLowerCase();

//   if (englishPart === "avoidance") return REMEDIATE_APPROACH.Avoidance;
//   if (englishPart === "mitigate") return REMEDIATE_APPROACH.Mitigate;
//   if (englishPart === "transfer") return REMEDIATE_APPROACH.Transfer;
//   if (englishPart === "rejection" || englishPart === "reject")
//     return REMEDIATE_APPROACH.Rejection;
//   if (englishPart === "retention" || englishPart === "retain")
//     return REMEDIATE_APPROACH.Retention;

//   if (fullLower.includes("اجتناب")) return REMEDIATE_APPROACH.Avoidance;
//   if (
//     fullLower.includes("تخفيف") ||
//     fullLower.includes("تخفیف") ||
//     fullLower.includes("کاهش")
//   )
//     return REMEDIATE_APPROACH.Mitigate;
//   if (fullLower.includes("انتقال")) return REMEDIATE_APPROACH.Transfer;
//   if (
//     fullLower.includes("رد") ||
//     fullLower.includes("عدم پذیرش") ||
//     fullLower.includes("عدم پذيرش")
//   )
//     return REMEDIATE_APPROACH.Rejection;
//   if (fullLower.includes("پذيرش") || fullLower.includes("پذیرش"))
//     return REMEDIATE_APPROACH.Retention;

//   return undefined;
// }

// function buildRemediateSolution(tc) {
//   const parts = [tc.Responsible, tc.Remediate, tc.NotCompletedReason]
//     .map((value) =>
//       value === null || value === undefined ? "" : String(value),
//     )
//     .map((value) => value.trim())
//     .filter((value) => value !== "")
//     .filter((value) => value.toUpperCase() !== "NULL");

//   return parts.join("\n");
// }

// // ---------------------------------------------------------------------------
// // 8. DATE HELPERS
// // ---------------------------------------------------------------------------
// function toMMDDYYYY(value) {
//   if (value === null || value === undefined || value === "") return "";

//   let d = null;

//   if (value instanceof Date) {
//     d = value;
//   } else if (typeof value === "number") {
//     const excelEpoch = Date.UTC(1899, 11, 30);
//     d = new Date(excelEpoch + value * 24 * 60 * 60 * 1000);
//   } else {
//     const s = String(value).trim();
//     if (s === "") return "";

//     if (/^\d+(\.\d+)?$/.test(s)) {
//       const n = Number(s);
//       const excelEpoch = Date.UTC(1899, 11, 30);
//       d = new Date(excelEpoch + n * 24 * 60 * 60 * 1000);
//     } else {
//       d = new Date(s);
//       if (isNaN(d.getTime())) {
//         const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
//         if (m) d = new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2]));
//       }
//     }
//   }

//   if (!d || isNaN(d.getTime())) return "";
//   const mm = String(d.getMonth() + 1).padStart(2, "0");
//   const dd = String(d.getDate()).padStart(2, "0");
//   const yyyy = d.getFullYear();
//   return `${mm}/${dd}/${yyyy}`;
// }

// function setIfNonEmpty(obj, key, value) {
//   if (value !== undefined && value !== null && value !== "") obj[key] = value;
// }

// // ---------------------------------------------------------------------------
// // 9. API RETRY
// // ---------------------------------------------------------------------------
// function isRetirable(err) {
//   const status = err?.response?.status;
//   if (status === 429 || (status >= 500 && status < 600)) return true;
//   return [
//     "ECONNRESET",
//     "ETIMEDOUT",
//     "ECONNABORTED",
//     "EAI_AGAIN",
//     "ENOTFOUND",
//   ].includes(err?.code);
// }

// async function withRetry(fn, label, context = {}) {
//   let attempt = 0;
//   while (attempt <= CONFIG.MAX_RETRIES) {
//     const startedAt = Date.now();
//     try {
//       const result = await fn();
//       log("DEBUG", "API attempt succeeded", {
//         operation: label,
//         attempt: attempt + 1,
//         durationMs: Date.now() - startedAt,
//         httpStatus: result?.status ?? null,
//         ...context,
//       });
//       return result;
//     } catch (err) {
//       const durationMs = Date.now() - startedAt;
//       const canRetry = attempt < CONFIG.MAX_RETRIES && isRetirable(err);

//       log(
//         canRetry ? "WARN" : "ERROR",
//         canRetry ? "API attempt failed; retry scheduled" : "API request failed",
//         {
//           operation: label,
//           attempt: attempt + 1,
//           maxAttempts: CONFIG.MAX_RETRIES + 1,
//           durationMs,
//           retryable: isRetirable(err),
//           nextRetry: canRetry,
//           waitMs: canRetry ? CONFIG.RETRY_BASE_MS * 2 ** attempt : 0,
//           error: errorDetails(err),
//           ...context,
//         },
//       );

//       if (!canRetry) throw err;
//       await new Promise((r) =>
//         setTimeout(r, CONFIG.RETRY_BASE_MS * 2 ** attempt),
//       );
//       attempt++;
//     }
//   }
//   throw new Error(`Retry loop exhausted for ${label}`);
// }

// async function apiCall({
//   key,
//   method,
//   url,
//   params,
//   data,
//   label,
//   context = {},
// }) {
//   const { client, tokenName } = httpFor(key);
//   const safeContext = { ...context, endpoint: key, method, tokenName };

//   log("INFO", "API request started", safeContext);

//   const response = await withRetry(
//     () => client.request({ method, url, params, data }),
//     label,
//     safeContext,
//   );

//   log("INFO", "API request completed", {
//     ...safeContext,
//     httpStatus: response.status,
//   });
//   return response;
// }

// // ---------------------------------------------------------------------------
// // 10. API ENDPOINTS
// // ---------------------------------------------------------------------------
// async function fetchAssessmentRequestId(requestNumber, context = {}) {
//   const key = "GET  /assessment/data-migration";
//   const response = await apiCall({
//     key,
//     method: "GET",
//     url: `${CONFIG.BASE_URL}/sampa/api/v1/assessment/data-migration`,
//     params: { requestNumber },
//     label: `GET assessment ${requestNumber}`,
//     context: { requestNumber, ...context },
//   });

//   if (response.data?.statusCode !== 200) {
//     throw new Error(
//       `Assessment endpoint returned statusCode=${response.data?.statusCode}`,
//     );
//   }

//   const assessmentRequestId = response.data?.data?.id;
//   if (!assessmentRequestId) {
//     log("WARN", "Assessment record not found (no id in response)", {
//       requestNumber,
//       httpStatus: response.status,
//       responseBody: response.data,
//       ...context,
//     });
//     return null;
//   }
//   return assessmentRequestId;
// }

// async function fetchTestcaseItemId(legacyId, context = {}) {
//   const key = "GET  /admin/test-case/item/data-migration";
//   const response = await apiCall({
//     key,
//     method: "GET",
//     url: `${CONFIG.BASE_URL}/sampa/api/v1/admin/test-case/item/data-migration`,
//     params: { legacyId },
//     label: `GET testcase item ${legacyId}`,
//     context: { legacyId, ...context },
//   });

//   const itemId = response.data?.data?.id ?? response.data?.id;
//   if (!itemId) {
//     throw new Error(`No testcase item id returned for legacyId=${legacyId}`);
//   }
//   return itemId;
// }

// async function postTestCaseContent(payload, context = {}) {
//   const key = "POST /admin/test-case/content";
//   const response = await apiCall({
//     key,
//     method: "POST",
//     url: `${CONFIG.BASE_URL}/sampa/api/v1/admin/test-case/content`,
//     data: payload,
//     label: `POST content item ${payload.testcaseItemId}`,
//     context: {
//       assessmentRequestId: payload.assessmentRequestId,
//       testcaseItemId: payload.testcaseItemId,
//       legacyId: payload.legacyId ?? null,
//       attachmentCount: Array.isArray(payload.attachments)
//         ? payload.attachments.length
//         : 0,
//       ...context,
//     },
//   });

//   const contentId = response.data?.data?.id ?? response.data?.id ?? null;
//   if (!contentId)
//     throw new Error("Content POST succeeded but response contained no id");
//   return { contentId, body: response.data };
// }

// async function fetchUserEntityByAdUsername(adUsername, context = {}) {
//   const key = "GET  /admin/user";
//   const { client, tokenName } = httpFor(key);

//   async function attemptLookup(name, attemptName) {
//     const safeContext = {
//       ...context,
//       endpoint: key,
//       method: "GET",
//       tokenName,
//       adUsername: name,
//       attemptName,
//     };

//     log("INFO", "API request started", safeContext);

//     const response = await withRetry(
//       () =>
//         client.get(CONFIG.USER_BASE_URL, {
//           params: {
//             skip: 0,
//             take: 10,
//             username: name,
//             orderBy: "username",
//             orderDirection: "ASC",
//           },
//           headers: {
//             accept: "application/json",
//             Cookie: `admin_access_token=${TOKENS.ADMIN.value}`,
//           },
//         }),
//       `GET user ${name} [${attemptName}]`,
//       safeContext,
//     );

//     log("INFO", "API request completed", {
//       ...safeContext,
//       httpStatus: response.status,
//     });

//     return extractUserEntityFromResponse(response);
//   }

//   let entity = await attemptLookup(adUsername, "exact");

//   if (entity) {
//     return entity;
//   }

//   const lower = adUsername.toLowerCase();
//   if (lower !== adUsername) {
//     log("INFO", "Retrying user lookup with lowercase", {
//       ...context,
//       endpoint: key,
//       tokenName,
//       original: adUsername,
//       retry: lower,
//     });

//     entity = await attemptLookup(lower, "lowercase");

//     if (entity) {
//       log("INFO", "User resolved via lowercase fallback", {
//         ...context,
//         original: adUsername,
//         resolvedAs: lower,
//         memberId: entity?.id ?? null,
//       });
//       return entity;
//     }
//   }

//   throw new Error(
//     `No user entity returned for adUsername=${adUsername} (tried exact${
//       lower !== adUsername ? " + lowercase" : ""
//     })`,
//   );
// }

// async function postTestCaseRemediate(payload, context = {}) {
//   const key = "POST /test-case/remediate/data-migration";
//   const url = `${CONFIG.BASE_URL}/sampa/api/v1/test-case/remediate/data-migration`;
//   const { client, tokenName } = httpFor(key);

//   dlog("remediate: request about to be sent", {
//     url,
//     method: "POST",
//     tokenName,
//     payload,
//     payloadKeys: Object.keys(payload),
//     payloadApproach: payload.approach ?? null,
//     payloadTestcaseContentId: payload.testcaseContentId ?? null,
//     payloadMemberId: payload.memberId ?? null,
//     payloadReasonLength: (payload.reason ?? "").length,
//     payloadSolutionLength: (payload.solution ?? "").length,
//     payloadCreatedAt: payload.createdAt ?? null,
//     payloadDueDate: payload.dueDate ?? null,
//     context,
//   });

//   const startedAt = Date.now();
//   let response;

//   try {
//     response = await client.request({ method: "POST", url, data: payload });
//   } catch (err) {
//     dlog("remediate: request FAILED", {
//       url,
//       tokenName,
//       durationMs: Date.now() - startedAt,
//       error: {
//         name: err?.name,
//         message: err?.message,
//         code: err?.code,
//         httpStatus: err?.response?.status,
//         responseData: err?.response?.data,
//         requestPayload: err?.config?.data,
//         requestUrl: err?.config?.url,
//         requestMethod: err?.config?.method,
//       },
//       payload,
//       context,
//     });

//     log("ERROR", "POST remediate failed", {
//       endpoint: key,
//       tokenName,
//       httpStatus: err?.response?.status,
//       responseData: err?.response?.data,
//       payloadSent: payload,
//       context,
//     });

//     throw err;
//   }

//   dlog("remediate: request SUCCEEDED", {
//     url,
//     tokenName,
//     durationMs: Date.now() - startedAt,
//     httpStatus: response.status,
//     responseData: response.data,
//     payload,
//     context,
//   });

//   const remediateId = response.data?.data?.id ?? response.data?.id ?? null;
//   if (!remediateId) {
//     dlog("remediate: no id in response", {
//       httpStatus: response.status,
//       responseData: response.data,
//       context,
//     });
//   }
//   return { remediateId, body: response.data };
// }

// // ---------------------------------------------------------------------------
// // 11. AUTH PROBE
// // ---------------------------------------------------------------------------
// async function probeTokens() {
//   logSection("Auth probe started");

//   const probes = [
//     {
//       name: "GET  /assessment/data-migration",
//       run: (client) =>
//         client.get(
//           `${CONFIG.BASE_URL}/sampa/api/v1/assessment/data-migration`,
//           {
//             params: { requestNumber: "AUTH_PROBE" },
//           },
//         ),
//     },
//     {
//       name: "GET  /admin/test-case/item/data-migration",
//       run: (client) =>
//         client.get(
//           `${CONFIG.BASE_URL}/sampa/api/v1/admin/test-case/item/data-migration`,
//           {
//             params: { legacyId: "AUTH_PROBE" },
//           },
//         ),
//     },
//     {
//       name: "POST /admin/test-case/content",
//       run: (client) =>
//         client.post(`${CONFIG.BASE_URL}/sampa/api/v1/admin/test-case/content`, {
//           __probe__: true,
//         }),
//     },
//     {
//       name: "GET  /admin/user",
//       run: (client) =>
//         client.get(CONFIG.USER_BASE_URL, {
//           params: {
//             skip: 0,
//             take: 1,
//             username: "AUTH_PROBE",
//             orderBy: "username",
//             orderDirection: "ASC",
//           },
//         }),
//     },
//     {
//       name: "POST /test-case/remediate/data-migration",
//       run: (client) =>
//         client.post(
//           `${CONFIG.BASE_URL}/sampa/api/v1/test-case/remediate/data-migration`,
//           {
//             __probe__: true,
//           },
//         ),
//     },
//   ];

//   for (const probe of probes) {
//     for (const [tokenName, client] of Object.entries(httpByToken)) {
//       const startedAt = Date.now();
//       try {
//         const response = await probe.run(client);
//         log("INFO", "Auth probe accepted", {
//           endpoint: probe.name,
//           tokenName,
//           httpStatus: response.status,
//           durationMs: Date.now() - startedAt,
//           interpretation: "HTTP response received",
//         });
//       } catch (err) {
//         const status = err?.response?.status;
//         const accepted =
//           status >= 400 && status < 500 && status !== 401 && status !== 403;
//         log(
//           accepted ? "INFO" : "WARN",
//           accepted
//             ? "Auth probe reached endpoint validation"
//             : "Auth probe failed",
//           {
//             endpoint: probe.name,
//             tokenName,
//             httpStatus: status ?? null,
//             durationMs: Date.now() - startedAt,
//             interpretation: accepted
//               ? "Token appears accepted; request may have failed validation"
//               : status === 401 || status === 403
//                 ? "Unauthorized/forbidden"
//                 : "Network/server error or unexpected response",
//             error: errorDetails(err),
//           },
//         );
//       }
//     }
//   }

//   log(
//     "INFO",
//     "Auth probe finished; compare accepted token names with TOKEN_BY_ENDPOINT",
//   );
// }

// // ---------------------------------------------------------------------------
// // 12. COLUMN DEFINITIONS
// // ---------------------------------------------------------------------------
// const REQUEST_COLUMNS = {
//   Id: ["Id", "ID", "id"],
//   AuditParentId: ["AuditParentId", "auditParentId"],
//   Number: ["Number", "number"],
//   Years: ["Years"],
//   SystemId: ["SystemId"],
//   SystemName: ["SystemName"],
//   RequesterEmail: ["RequesterEmail", "requesterEmail", "Email"],
//   RequesterName: ["RequesterName"],
//   PentestId: ["PentestId", "pentestId", "PentestID"],
//   RequestType: ["RequestType"],
//   RequestState: ["RequestState"],
//   PentestState: ["PentestState"],
//   Critical: ["Critical"],
//   High: ["High"],
//   Medium: ["Medium"],
//   Low: ["Low"],
//   StartDate: ["StartDate"],
// };

// const TESTCASE_COLUMNS = {
//   Number: ["Number", "number"],
//   SubClassId: ["SubClassId", "subClassId"],
//   className: ["className", "ClassName", "class"],
//   SubClassName: ["SubClassName", "subClassName"],
//   Template: ["Template", "template"],
//   PentestId: ["PentestId", "pentestId", "PentestID"],
//   ParentSubClassId: ["ParentSubClassId", "parentSubClassId"],
//   IsBase: ["IsBase", "isBase"],
//   resultItemId: ["resultItemId", "ResultItemId", "result_item_id"],

//   PassFail: ["PassFail", "passFail"],
//   PassFailValue: ["PassFailValue", "passFailValue"],
//   Risk: ["Risk", "risk"],
//   RiskType: [
//     "RiskType",
//     "RiskTypeId",
//     "riskType",
//     "riskTypeId",
//     "RiskTypeValue",
//     "RawRiskType",
//     "rawRiskType",
//   ],
//   OprStatusId: ["OprStatusId", "oprStatusId"],
//   ResultDescription: ["ResultDescription", "resultDescription"],

//   Description: ["Description", "description"],

//   Remediate: ["Remediate", "remediate"],
//   Responsible: ["Responsible", "responsible"],
//   NotCompletedReason: ["NotCompletedReason", "notCompletedReason"],
//   DoDateTime: ["DoDateTime", "doDateTime"],

//   StartDate: ["StartDate", "startDate"],
//   RequesterEmail: ["RequesterEmail", "requesterEmail", "Email"],
// };

// const RESULT_IMAGE_COLUMNS = {
//   resultItemId: [
//     "resultItemId",
//     "ResultItemId",
//     "result_item_id",
//     "Result Item Id",
//   ],
//   Name: ["Name", "name", "ImageName", "image_name", "FileName", "file_name"],
// };

// function canonicalFromAliases(aliases, headerMap) {
//   for (const alias of aliases) {
//     const key = normalizeHeader(alias);
//     if (headerMap[key] !== undefined) return headerMap[key];
//   }
//   return undefined;
// }

// // ---------------------------------------------------------------------------
// // 13. WORKBOOK READER
// // ---------------------------------------------------------------------------
// async function readSheet(
//   workbook,
//   sheetName,
//   columnDefs,
//   { debug = false } = {},
// ) {
//   const worksheet = workbook.getWorksheet(sheetName);

//   if (!worksheet) {
//     log("ERROR", "Required worksheet not found", {
//       sheetName,
//       availableSheets: workbook.worksheets.map((w) => w.name),
//     });
//     return [];
//   }

//   const totalRows = Math.min(worksheet.rowCount, CONFIG.MAX_ROWS_SCAN);
//   const totalCols = Math.min(worksheet.columnCount, CONFIG.MAX_COLS);

//   log("INFO", "Reading worksheet", {
//     sheetName,
//     rowCount: worksheet.rowCount,
//     columnCount: worksheet.columnCount,
//     rowsScanned: totalRows,
//     columnsScanned: totalCols,
//   });

//   const rows = [];
//   let headerMap = null;
//   let headerRowNumber = null;

//   for (let r = 1; r <= totalRows; r++) {
//     const row = worksheet.getRow(r);
//     const cellByCol = new Map();

//     for (let c = 1; c <= totalCols; c++) {
//       const scalar = cellToString(row.getCell(c).value);
//       if (scalar !== "") cellByCol.set(c, scalar);
//     }

//     if (cellByCol.size === 0) {
//       if (debug && r <= CONFIG.DEBUG_FIRST_ROWS) {
//         log("DEBUG", "Empty worksheet row", { sheetName, excelRow: r });
//       }
//       continue;
//     }

//     if (debug && r <= CONFIG.DEBUG_FIRST_ROWS) {
//       log("DEBUG", "Worksheet row preview", {
//         sheetName,
//         excelRow: r,
//         values: Object.fromEntries(cellByCol),
//       });
//     }

//     if (!headerMap) {
//       if (r > CONFIG.MAX_HEADER_SCAN) {
//         log("ERROR", "Header row not found within scan limit", {
//           sheetName,
//           maxHeaderScan: CONFIG.MAX_HEADER_SCAN,
//         });
//         break;
//       }

//       const normalizedByCol = {};
//       for (const [c, header] of cellByCol) {
//         normalizedByCol[c] = normalizeHeader(header);
//       }

//       const lookup = {};
//       for (const [c, h] of Object.entries(normalizedByCol)) {
//         if (h) lookup[h] = Number(c);
//       }

//       const resolved = {};
//       const missing = [];
//       for (const [canonical, aliases] of Object.entries(columnDefs)) {
//         const col = canonicalFromAliases(aliases, lookup);
//         if (col !== undefined) resolved[canonical] = col;
//         else missing.push(canonical);
//       }

//       const matchedCount = Object.keys(resolved).length;
//       if (matchedCount === 0) continue;

//       headerMap = resolved;
//       headerRowNumber = r;

//       log("INFO", "Worksheet header detected", {
//         sheetName,
//         headerRow: r,
//         matchedColumns: matchedCount,
//         expectedColumns: Object.keys(columnDefs).length,
//         matched: Object.keys(resolved),
//         missing,
//         columnIndexByHeader: resolved,
//         rawHeaders: normalizedByCol,
//       });

//       continue;
//     }

//     const obj = { __rowNumber: r };
//     for (const [canonical, colNumber] of Object.entries(headerMap)) {
//       const cell = row.getCell(colNumber);
//       const scalar = cellToString(cell.value);
//       if (scalar !== "") obj[canonical] = scalar;
//     }

//     if (Object.keys(obj).length > 1) {
//       rows.push(obj);
//       if (rows.length % 1000 === 0) {
//         log("INFO", "Worksheet read progress", {
//           sheetName,
//           dataRows: rows.length,
//           throughExcelRow: r,
//         });
//       }
//     }
//   }

//   if (!headerMap) {
//     log("ERROR", "Worksheet headers were not detected", {
//       sheetName,
//       wantedColumns: Object.keys(columnDefs),
//     });
//   } else {
//     log("INFO", "Worksheet read completed", {
//       sheetName,
//       headerRow: headerRowNumber,
//       dataRows: rows.length,
//     });
//   }

//   return rows;
// }

// // ---------------------------------------------------------------------------
// // 14. WORKBOOK LOADER + PREP
// // ---------------------------------------------------------------------------
// async function loadWorkbookData(filePath) {
//   logSection("Excel load", { filePath });

//   const workbook = new ExcelJS.Workbook();
//   await workbook.xlsx.readFile(filePath);

//   log("INFO", "Workbook opened", {
//     sheets: workbook.worksheets.map((w) => w.name),
//   });

//   const requestRows = await readSheet(
//     workbook,
//     CONFIG.SHEET_REQUESTS,
//     REQUEST_COLUMNS,
//     { debug: CONFIG.DEBUG_EXCEL },
//   );

//   const testcaseRowsRaw = await readSheet(
//     workbook,
//     CONFIG.SHEET_TESTCASES,
//     TESTCASE_COLUMNS,
//     { debug: CONFIG.DEBUG_EXCEL },
//   );

//   const resultImageRows = await readSheet(
//     workbook,
//     CONFIG.SHEET_RESULT_IMAGES,
//     RESULT_IMAGE_COLUMNS,
//     { debug: CONFIG.DEBUG_EXCEL },
//   );

//   const resultImagesByResultItemId = buildResultImagesMap(resultImageRows);

//   log("INFO", "Workbook sheets loaded", {
//     requestRows: requestRows.length,
//     testcaseRowsRaw: testcaseRowsRaw.length,
//     resultImageRows: resultImageRows.length,
//     distinctResultItemIdsWithImages: resultImagesByResultItemId.size,
//   });

//   if (testcaseRowsRaw[0]) {
//     log("INFO", "First testcase row (raw)", {
//       excelRow: testcaseRowsRaw[0].__rowNumber,
//       Number: testcaseRowsRaw[0].Number,
//       SubClassId: testcaseRowsRaw[0].SubClassId,
//       resultItemId: testcaseRowsRaw[0].resultItemId,
//       Risk: testcaseRowsRaw[0].Risk,
//       RiskType: testcaseRowsRaw[0].RiskType,
//       Description: testcaseRowsRaw[0].Description,
//       PassFail: testcaseRowsRaw[0].PassFail,
//       StartDate: testcaseRowsRaw[0].StartDate,
//       RequesterEmail: testcaseRowsRaw[0].RequesterEmail,
//       ResultDescription: testcaseRowsRaw[0].ResultDescription
//         ? String(testcaseRowsRaw[0].ResultDescription).slice(0, 80) + "..."
//         : null,
//     });
//   }

//   const byId = new Map();
//   for (const row of requestRows) {
//     if (row.Id !== undefined && row.Id !== null) {
//       const key = String(row.Id);
//       if (byId.has(key)) {
//         log(
//           "WARN",
//           "Duplicate request Id in workbook; later row replaces earlier row",
//           { id: key, excelRow: row.__rowNumber },
//         );
//       }
//       byId.set(key, row);
//     }
//   }
//   log("INFO", "Request Id index built", { size: byId.size });

//   for (const row of requestRows) {
//     const chain = buildParentChain(row, byId);

//     row.__chain = chain;
//     row.__parent = chain[0] || null;
//     row.__root = chain[chain.length - 1] || row;
//     row.__depth = chain.length;

//     row.__id = row.Id;
//     row.__number = row.Number;

//     row.__chainIds = chain.map((parent) => parent.Id);
//     row.__parentId = chain[0]?.Id ?? null;
//     row.__rootId = chain[chain.length - 1]?.Id ?? null;

//     row.__chainNumbers = chain.map((parent) => parent.Number);
//     row.__parentNumber = chain[0]?.Number ?? null;
//     row.__rootNumber = chain[chain.length - 1]?.Number ?? null;

//     const lineagePairs = [
//       ...chain
//         .slice()
//         .reverse()
//         .map((parent) => ({ id: parent.Id, number: parent.Number })),
//       { id: row.Id, number: row.Number },
//     ];

//     row.__lineagePairs = lineagePairs;
//     row.__lineageIds = lineagePairs.map((p) => p.id);
//     row.__lineageNumbers = lineagePairs.map((p) => p.number);
//     row.__lineagePath = lineagePairs
//       .map((p) => `${p.id}:${p.number}`)
//       .join(" > ");
//     row.__lineagePathById = lineagePairs.map((p) => p.id).join(" > ");
//     row.__lineagePathByNumber = lineagePairs.map((p) => p.number).join(" > ");
//   }

//   log("INFO", "Parent hierarchy prepared", {
//     requestRows: requestRows.length,
//   });

//   const testcaseRows = [];
//   const skippedTestcases = [];
//   const contentOnlyTestcases = [];

//   for (const tc of testcaseRowsRaw) {
//     const descIsNull = isNullString(tc.Description);
//     const remediateIsNull = isNullString(tc.Remediate);
//     const passFailIsPass = isPassValue(tc.PassFail);
//     const passFailIsSkipped = isSkippedPassFailValue(tc.PassFail);

//     tc.__descIsNull = descIsNull;
//     tc.__remediateIsNull = remediateIsNull;
//     tc.__passFailIsPass = passFailIsPass;
//     tc.__passFailIsSkipped = passFailIsSkipped;

//     if (passFailIsSkipped) {
//       tc.__skipReason = `PassFail="${tc.PassFail}" (NA/NotSet)`;
//       skippedTestcases.push(tc);
//       continue;
//     }

//     if (descIsNull && remediateIsNull && passFailIsPass) {
//       tc.__skipRemediate = true;
//       tc.__contentOnlyReason =
//         'Description="NULL" AND Remediate="NULL" AND PassFail="Pass"';
//       testcaseRows.push(tc);
//       contentOnlyTestcases.push(tc);
//       continue;
//     }

//     testcaseRows.push(tc);
//   }

//   log("INFO", "Testcase filter completed", {
//     input: testcaseRowsRaw.length,
//     kept: testcaseRows.length,
//     skipped: skippedTestcases.length,
//     contentOnly: contentOnlyTestcases.length,
//     skipRule: "PassFail=NA OR PassFail=NotSet",
//     contentOnlyRule:
//       'Description="NULL" AND Remediate="NULL" AND PassFail="Pass"',
//   });

//   return {
//     requestRows,
//     testcaseRows,
//     skippedTestcases,
//     contentOnlyTestcases,
//     resultImagesByResultItemId,
//   };
// }

// /**
//  * Build Map<resultItemId, [Name, Name, …]> from Result_Images rows.
//  * The Name values stored here are the RAW names from Excel.
//  * The URL prefix is applied later, in buildContentPayload.
//  */
// function buildResultImagesMap(resultImageRows) {
//   const map = new Map();
//   let skippedEmptyKey = 0;
//   let skippedEmptyName = 0;

//   for (const r of resultImageRows) {
//     const key = normalizeIdForMatch(r.resultItemId);
//     const name =
//       r.Name !== undefined && r.Name !== null ? String(r.Name).trim() : "";

//     if (!key) {
//       skippedEmptyKey++;
//       continue;
//     }
//     if (!name) {
//       skippedEmptyName++;
//       continue;
//     }

//     if (!map.has(key)) map.set(key, []);
//     map.get(key).push(name);
//   }

//   log("INFO", "Result_Images index built", {
//     inputRows: resultImageRows.length,
//     distinctResultItemIds: map.size,
//     skippedEmptyKey,
//     skippedEmptyName,
//     sampleKeys: [...map.keys()].slice(0, 10),
//     sampleValues: [...map.entries()]
//       .slice(0, 3)
//       .map(([k, v]) => ({ resultItemId: k, rawNames: v })),
//   });

//   return map;
// }

// // ---------------------------------------------------------------------------
// // 15. PHASE A — resolve assessment IDs for root rows
// // ---------------------------------------------------------------------------
// async function fetchAssessmentIdsForAllRoots(requestRows) {
//   logSection("Phase A: resolve assessment IDs");

//   const rootRows = requestRows.filter((row) =>
//     isRootAuditParentId(row.AuditParentId),
//   );

//   log("INFO", "Phase A started", {
//     rootRows: rootRows.length,
//     concurrency: CONFIG.API_CONCURRENCY,
//   });

//   const queue = rootRows.slice();
//   let done = 0;

//   async function worker() {
//     while (queue.length) {
//       const row = queue.shift();

//       row.__assessmentRequestId = null;
//       row.__assessmentError = null;
//       row.__phaseAStatus = "pending";

//       if (
//         row.Number === undefined ||
//         row.Number === null ||
//         row.Number === ""
//       ) {
//         row.__phaseAStatus = "aborted_missing_number";
//         row.__assessmentError = "missing Number";
//         logRowAbort(
//           "Phase A",
//           row,
//           "validate Number",
//           new Error("missing Number"),
//         );
//       } else {
//         try {
//           const id = await fetchAssessmentRequestId(String(row.Number), {
//             phase: "A",
//             ...rowContext(row),
//           });

//           if (id) {
//             row.__assessmentRequestId = id;
//             row.__phaseAStatus = "ok";
//             log("INFO", "Assessment ID resolved", {
//               phase: "A",
//               ...rowContext(row),
//               assessmentRequestId: id,
//             });
//           } else {
//             row.__phaseAStatus = "not_found";
//             row.__assessmentError = "assessment record not found";
//             log("WARN", "Phase A | assessment not found", {
//               ...rowContext(row),
//             });
//           }
//         } catch (err) {
//           row.__phaseAStatus = "aborted_api_error";
//           row.__assessmentError = err?.response?.data ?? err.message;
//           logRowAbort("Phase A", row, "GET assessment/data-migration", err, {
//             requestNumber: String(row.Number),
//           });
//         }
//       }

//       done++;
//       if (done % CONFIG.PROGRESS_EVERY === 0 || done === rootRows.length) {
//         log("INFO", "Phase A progress", {
//           done,
//           total: rootRows.length,
//           percent: rootRows.length
//             ? Math.round((done / rootRows.length) * 100)
//             : 100,
//         });
//       }
//     }
//   }

//   await Promise.all(
//     Array.from(
//       { length: Math.min(CONFIG.API_CONCURRENCY, Math.max(queue.length, 1)) },
//       worker,
//     ),
//   );

//   const ok = rootRows.filter((row) => row.__phaseAStatus === "ok").length;
//   const notFound = rootRows.filter(
//     (row) => row.__phaseAStatus === "not_found",
//   ).length;
//   const failed = rootRows.length - ok - notFound;

//   log("INFO", "Phase A completed", {
//     total: rootRows.length,
//     succeeded: ok,
//     notFound,
//     failed,
//   });
//   return rootRows;
// }

// // ---------------------------------------------------------------------------
// // 16. PHASE B — create content + remediate
// // ---------------------------------------------------------------------------
// async function processAllRequests(
//   requestRows,
//   testcaseRows,
//   resultImagesByResultItemId,
// ) {
//   logSection("Phase B: migrate testcases");

//   const testcasesByNumber = new Map();
//   for (const tc of testcaseRows) {
//     const key = String(tc.Number);
//     if (!testcasesByNumber.has(key)) testcasesByNumber.set(key, []);
//     testcasesByNumber.get(key).push(tc);
//   }

//   log("INFO", "Testcases indexed by request Number", {
//     testcaseRows: testcaseRows.length,
//     distinctNumbers: testcasesByNumber.size,
//   });

//   const requestBucket = new Map();

//   function bucketFor(assessmentRequestId, rootNumber) {
//     if (!requestBucket.has(assessmentRequestId)) {
//       requestBucket.set(assessmentRequestId, {
//         assessmentRequestId,
//         rootNumber: rootNumber ?? null,
//         contents: [],
//         remediates: [],
//       });
//     }
//     return requestBucket.get(assessmentRequestId);
//   }

//   const queue = requestRows.slice();
//   let done = 0;
//   const statusCounts = {};

//   const testcaseCounts = {
//     matched: 0,
//     succeeded: 0,
//     aborted: 0,
//     contentCreated: 0,
//     remediateCreated: 0,
//     skippedNoApproach: 0,
//     skippedContentOnly: 0,
//     criticalitySuppressed: 0,
//     contentWithAttachments: 0,
//   };

//   log("INFO", "Phase B started", {
//     requestRows: requestRows.length,
//     concurrency: CONFIG.API_CONCURRENCY,
//     resultImagesResultItemIds: resultImagesByResultItemId?.size ?? 0,
//     attachmentPrefix: CONFIG.ATTACHMENT_URL_PREFIX,
//   });

//   async function worker() {
//     while (queue.length) {
//       const reqRow = queue.shift();
//       const isRoot = isRootAuditParentId(reqRow.AuditParentId);

//       reqRow.__flowStatus = "pending";
//       reqRow.__abortStage = null;
//       reqRow.__abortReason = null;

//       const sourceRootRow = isRoot ? reqRow : reqRow.__root;
//       const assessmentRequestId = sourceRootRow?.__assessmentRequestId ?? null;

//       log("INFO", "Processing request row", {
//         phase: "B",
//         ...rowContext(reqRow),
//         rowKind: isRoot ? "root" : "non-root",
//         rootNumber: sourceRootRow?.Number ?? null,
//         assessmentRequestId,
//         lineage: reqRow.__lineagePath ?? null,
//       });

//       if (!assessmentRequestId) {
//         const reason = isRoot
//           ? "root row has no assessmentRequestId"
//           : `root ancestor (Id=${sourceRootRow?.Id ?? "?"}, Number=${
//               sourceRootRow?.Number ?? "?"
//             }) has no assessmentRequestId`;

//         reqRow.__flowStatus = "aborted_no_assessment_id";
//         reqRow.__abortStage = "resolve assessmentRequestId";
//         reqRow.__abortReason = reason;

//         logRowAbort(
//           "Phase B",
//           reqRow,
//           "resolve assessmentRequestId",
//           new Error(reason),
//         );

//         statusCounts[reqRow.__flowStatus] =
//           (statusCounts[reqRow.__flowStatus] || 0) + 1;
//         done++;

//         if (done % CONFIG.PROGRESS_EVERY === 0 || done === requestRows.length) {
//           log("INFO", "Phase B progress", {
//             done,
//             total: requestRows.length,
//             statusCounts: { ...statusCounts },
//           });
//         }
//         continue;
//       }

//       reqRow.__assessmentRequestId = assessmentRequestId;
//       reqRow.__sourceRootId = sourceRootRow?.Id ?? null;
//       reqRow.__sourceRootNumber = sourceRootRow?.Number ?? null;

//       const matchedTestcases =
//         testcasesByNumber.get(String(reqRow.Number)) || [];

//       if (matchedTestcases.length === 0) {
//         reqRow.__flowStatus = "skipped_no_testcases";
//         statusCounts[reqRow.__flowStatus] =
//           (statusCounts[reqRow.__flowStatus] || 0) + 1;

//         log("INFO", "Request row skipped: no matching testcases", {
//           ...rowContext(reqRow),
//           assessmentRequestId,
//         });

//         done++;
//         if (done % CONFIG.PROGRESS_EVERY === 0 || done === requestRows.length) {
//           log("INFO", "Phase B progress", {
//             done,
//             total: requestRows.length,
//             statusCounts: { ...statusCounts },
//           });
//         }
//         continue;
//       }

//       testcaseCounts.matched += matchedTestcases.length;

//       log("INFO", "Matching testcases found", {
//         ...rowContext(reqRow),
//         assessmentRequestId,
//         matchedTestcases: matchedTestcases.length,
//       });

//       let memberId = null;
//       let memberResolutionError = null;

//       try {
//         const requesterEmail =
//           reqRow.RequesterEmail ?? matchedTestcases[0]?.RequesterEmail ?? null;

//         const username = extractUsernameFromEmail(requesterEmail);
//         const adUsername = toFullAdUsername(username);

//         log("INFO", "Resolving memberId from RequesterEmail", {
//           ...rowContext(reqRow),
//           requesterEmail: requesterEmail ?? null,
//           requesterEmailSource: reqRow.RequesterEmail
//             ? "requestRow"
//             : matchedTestcases[0]?.RequesterEmail
//               ? "testcaseRow"
//               : "none",
//           username: username ?? null,
//           adUsername: adUsername ?? null,
//         });

//         if (!adUsername) {
//           throw new Error(
//             `RequesterEmail did not yield a usable AD username (raw="${
//               requesterEmail ?? ""
//             }")`,
//           );
//         }

//         const userEntity = await fetchUserEntityByAdUsername(adUsername, {
//           phase: "B",
//           ...rowContext(reqRow),
//         });

//         memberId = userEntity?.id ?? null;
//         if (!memberId) {
//           throw new Error(
//             `User entity returned but has no id (adUsername=${adUsername})`,
//           );
//         }

//         reqRow.__adUsername = adUsername;
//         reqRow.__memberId = memberId;

//         log("INFO", "memberId resolved", {
//           ...rowContext(reqRow),
//           adUsername,
//           memberId,
//         });
//       } catch (err) {
//         memberResolutionError = err;
//         reqRow.__adUsername = null;
//         reqRow.__memberId = null;

//         logRowAbort(
//           "Phase B",
//           reqRow,
//           "resolve memberId via /admin/user",
//           err,
//           {
//             requesterEmail: reqRow.RequesterEmail ?? null,
//           },
//         );
//       }

//       let aborted = false;

//       for (const tc of matchedTestcases) {
//         tc.__flowStatus = "pending";
//         tc.__abortStage = null;
//         tc.__abortReason = null;

//         const tcContext = {
//           phase: "B",
//           requestExcelRow: reqRow.__rowNumber,
//           requestId: reqRow.Id,
//           requestNumber: reqRow.Number,
//           testcaseExcelRow: tc.__rowNumber,
//           testcaseNumber: tc.Number,
//           subClassId: tc.SubClassId ?? null,
//           resultItemId: tc.resultItemId ?? null,
//           assessmentRequestId,
//           memberId,
//         };

//         log("INFO", "Processing testcase", tcContext);

//         const subClassId = tc.SubClassId;

//         if (
//           subClassId === undefined ||
//           subClassId === null ||
//           subClassId === ""
//         ) {
//           tc.__flowStatus = "aborted_missing_subclassid";
//           tc.__abortStage = "validate SubClassId";
//           tc.__abortReason = "missing SubClassId";
//           testcaseCounts.aborted++;

//           logRowAbort(
//             "Phase B",
//             tc,
//             "validate SubClassId",
//             new Error("missing SubClassId"),
//             {
//               requestRowNumber: reqRow.Number,
//               assessmentRequestId,
//             },
//           );
//           aborted = true;
//           break;
//         }

//         let testcaseItemId;
//         try {
//           testcaseItemId = await fetchTestcaseItemId(
//             String(subClassId),
//             tcContext,
//           );
//           tc.__testcaseItemId = testcaseItemId;
//           log("INFO", "Testcase item resolved", {
//             ...tcContext,
//             testcaseItemId,
//           });
//         } catch (err) {
//           tc.__flowStatus = "aborted_get_item";
//           tc.__abortStage = "GET test-case/item/data-migration";
//           tc.__abortReason = err?.response?.data ?? err.message;
//           testcaseCounts.aborted++;

//           logRowAbort("Phase B", tc, "GET test-case/item/data-migration", err, {
//             subClassId: String(subClassId),
//             requestRowNumber: reqRow.Number,
//             assessmentRequestId,
//           });
//           aborted = true;
//           break;
//         }

//         const contentBuild = buildContentPayload(tc, {
//           assessmentRequestId,
//           testcaseItemId,
//           resultImagesByResultItemId,
//         });

//         log("INFO", "Content payload prepared", {
//           ...tcContext,
//           testcaseItemId,
//           legacyIdSent: contentBuild.payload?.legacyId ?? null,
//           status: contentBuild.status,
//           criticalityIncluded: !!contentBuild.payload?.criticality,
//           criticalityValue: contentBuild.payload?.criticality ?? null,
//           criticalitySuppressed: !!contentBuild.criticalitySuppressed,
//           contentBuildOk: contentBuild.ok,
//           attachmentCount: Array.isArray(contentBuild.payload?.attachments)
//             ? contentBuild.payload.attachments.length
//             : 0,
//           attachmentsPreview: Array.isArray(contentBuild.payload?.attachments)
//             ? contentBuild.payload.attachments.slice(0, 3)
//             : [],
//           rawPassFail: tc.PassFail ?? null,
//           rawRisk: tc.Risk ?? null,
//         });

//         if (!contentBuild.ok) {
//           tc.__flowStatus = "aborted_invalid_criticality";
//           tc.__abortStage = "build content payload";
//           tc.__abortReason = contentBuild.error;
//           testcaseCounts.aborted++;

//           logRowAbort(
//             "Phase B",
//             tc,
//             "build content payload",
//             new Error(contentBuild.error),
//             {
//               requestRowNumber: reqRow.Number,
//               assessmentRequestId,
//               testcaseItemId,
//               status: contentBuild.status,
//               criticality: contentBuild.criticality,
//               rawPassFail: tc.PassFail ?? null,
//               rawRisk: tc.Risk ?? null,
//             },
//           );
//           aborted = true;
//           break;
//         }

//         const contentPayload = contentBuild.payload;
//         tc.__contentPayload = contentPayload;

//         if (contentBuild.criticalitySuppressed) {
//           testcaseCounts.criticalitySuppressed++;
//         }

//         let testcaseContentId;
//         try {
//           const { contentId, body } = await postTestCaseContent(
//             contentPayload,
//             tcContext,
//           );
//           testcaseContentId = contentId;
//           tc.__testcaseContentId = contentId;
//           tc.__contentResponse = body;
//           testcaseCounts.contentCreated++;

//           if (
//             Array.isArray(contentPayload.attachments) &&
//             contentPayload.attachments.length > 0
//           ) {
//             testcaseCounts.contentWithAttachments++;
//           }

//           log("INFO", "Testcase content created", {
//             ...tcContext,
//             testcaseContentId,
//             status: contentBuild.status,
//             criticalitySent: contentBuild.payload.criticality ?? null,
//             legacyIdSent: contentBuild.payload.legacyId ?? null,
//             attachmentCount: Array.isArray(contentBuild.payload.attachments)
//               ? contentBuild.payload.attachments.length
//               : 0,
//             attachmentsSent: Array.isArray(contentBuild.payload.attachments)
//               ? contentBuild.payload.attachments
//               : [],
//           });

//           const bucket = bucketFor(
//             assessmentRequestId,
//             sourceRootRow?.Number ?? null,
//           );
//           bucket.contents.push({
//             testcaseContentId,
//             payload: contentPayload,
//             response: body,
//             testcaseRef: {
//               number: tc.Number,
//               SubClassId: tc.SubClassId,
//               resultItemId: tc.resultItemId ?? null,
//               excelRow: tc.__rowNumber,
//               fromRequestId: reqRow.Id,
//               fromRequestNumber: reqRow.Number,
//               isRootRow: isRoot,
//             },
//           });
//         } catch (err) {
//           tc.__flowStatus = "aborted_post_content";
//           tc.__abortStage = "POST test-case/content";
//           tc.__abortReason = err?.response?.data ?? err.message;
//           testcaseCounts.aborted++;

//           logRowAbort("Phase B", tc, "POST test-case/content", err, {
//             requestRowNumber: reqRow.Number,
//             assessmentRequestId,
//             testcaseItemId,
//             payloadSent: contentPayload,
//           });
//           aborted = true;
//           break;
//         }

//         if (tc.__skipRemediate) {
//           tc.__flowStatus = "skipped_content_only";
//           tc.__abortStage = "content-only rule";
//           tc.__abortReason = tc.__contentOnlyReason;
//           testcaseCounts.skippedContentOnly++;

//           log(
//             "SKIP",
//             "Testcase remediate skipped: content-only rule (content was still created)",
//             {
//               ...tcContext,
//               testcaseContentId,
//               contentOnlyReason: tc.__contentOnlyReason,
//             },
//           );
//           continue;
//         }

//         const approach = mapApproach(tc.Description);

//         dlog("approach mapping", {
//           ...tcContext,
//           testcaseContentId,
//           rawRiskType: tc.Description ?? null,
//           rawRiskTypeSource: "Description",
//           mappedApproach: approach ?? null,
//           willCallRemediate: !!approach,
//         });

//         log("INFO", "approach mapping", {
//           phase: "B",
//           requestExcelRow: reqRow.__rowNumber,
//           requestId: reqRow.Id,
//           requestNumber: reqRow.Number,
//           testcaseExcelRow: tc.__rowNumber,
//           testcaseNumber: tc.Number,
//           subClassId: tc.SubClassId ?? null,
//           assessmentRequestId,
//           memberId,
//           testcaseContentId,
//           rawRiskType: tc.Description ?? null,
//           rawRiskTypeSource: "Description",
//           mappedApproach: approach ?? null,
//           willCallRemediate: !!approach,
//         });

//         if (!approach) {
//           tc.__flowStatus = "skipped_no_approach";
//           tc.__abortStage = "map Description to approach";
//           tc.__abortReason = `Description="${
//             tc.Description ?? ""
//           }" does not map to avoidance/mitigate/transfer/rejection/retention`;
//           testcaseCounts.skippedNoApproach++;

//           log(
//             "SKIP",
//             "Testcase remediate skipped: Description does not map to a valid approach (content was still created)",
//             {
//               ...tcContext,
//               testcaseContentId,
//               rawRiskType: tc.Description ?? null,
//               rawRiskTypeSource: "Description",
//             },
//           );
//           continue;
//         }

//         if (!memberId) {
//           tc.__flowStatus = "aborted_missing_member_id";
//           tc.__abortStage = "resolve memberId";
//           tc.__abortReason =
//             memberResolutionError?.message ??
//             "memberId could not be resolved from RequesterEmail";
//           testcaseCounts.aborted++;

//           logRowAbort(
//             "Phase B",
//             tc,
//             "resolve memberId",
//             memberResolutionError ?? new Error("memberId missing"),
//             {
//               requestRowNumber: reqRow.Number,
//               assessmentRequestId,
//               testcaseContentId,
//               requesterEmail: reqRow.RequesterEmail ?? null,
//             },
//           );
//           aborted = true;
//           break;
//         }

//         const remediatePayload = {
//           testcaseContentId,
//           reason: tc.ResultDescription ?? "",
//           solution: buildRemediateSolution(tc),
//           memberId,
//           approach,
//         };

//         setIfNonEmpty(
//           remediatePayload,
//           "createdAt",
//           toMMDDYYYY(reqRow.StartDate ?? tc.StartDate),
//         );
//         setIfNonEmpty(remediatePayload, "dueDate", toMMDDYYYY(tc.DoDateTime));
//         tc.__remediatePayload = remediatePayload;

//         log("INFO", "REMEDIATE PAYLOAD ABOUT TO BE SENT", {
//           ...tcContext,
//           payload: remediatePayload,
//         });

//         try {
//           const { remediateId, body } = await postTestCaseRemediate(
//             remediatePayload,
//             tcContext,
//           );

//           tc.__remediateId = remediateId;
//           tc.__remediateResponse = body;
//           tc.__flowStatus = "success";
//           testcaseCounts.succeeded++;
//           if (remediateId) testcaseCounts.remediateCreated++;

//           log("INFO", "Testcase remediation created", {
//             ...tcContext,
//             testcaseContentId,
//             remediateId,
//             approach,
//           });

//           const bucket = bucketFor(
//             assessmentRequestId,
//             sourceRootRow?.Number ?? null,
//           );
//           bucket.remediates.push({
//             remediateId,
//             testcaseContentId,
//             payload: remediatePayload,
//             response: body,
//             testcaseRef: {
//               number: tc.Number,
//               SubClassId: tc.SubClassId,
//               resultItemId: tc.resultItemId ?? null,
//               excelRow: tc.__rowNumber,
//               fromRequestId: reqRow.Id,
//               fromRequestNumber: reqRow.Number,
//               isRootRow: isRoot,
//             },
//           });
//         } catch (err) {
//           tc.__flowStatus = "aborted_post_remediate";
//           tc.__abortStage = "POST test-case/remediate/data-migration";
//           tc.__abortReason = err?.response?.data ?? err.message;
//           testcaseCounts.aborted++;

//           logRowAbort(
//             "Phase B",
//             tc,
//             "POST test-case/remediate/data-migration",
//             err,
//             {
//               requestRowNumber: reqRow.Number,
//               assessmentRequestId,
//               testcaseContentId,
//               memberId,
//               approach,
//             },
//           );
//           aborted = true;
//           break;
//         }
//       }

//       reqRow.__flowStatus = aborted ? "aborted" : "success";
//       if (aborted) {
//         reqRow.__abortStage = "testcase loop";
//         reqRow.__abortReason =
//           "At least one testcase failed; remaining testcases for this request row were skipped";
//       }

//       statusCounts[reqRow.__flowStatus] =
//         (statusCounts[reqRow.__flowStatus] || 0) + 1;
//       done++;

//       if (done % CONFIG.PROGRESS_EVERY === 0 || done === requestRows.length) {
//         log("INFO", "Phase B progress", {
//           done,
//           total: requestRows.length,
//           percent: requestRows.length
//             ? Math.round((done / requestRows.length) * 100)
//             : 100,
//           statusCounts: { ...statusCounts },
//           testcaseCounts: { ...testcaseCounts },
//         });
//       }
//     }
//   }

//   await Promise.all(
//     Array.from(
//       { length: Math.min(CONFIG.API_CONCURRENCY, Math.max(queue.length, 1)) },
//       worker,
//     ),
//   );

//   log("INFO", "Phase B completed", {
//     totalRequestRows: requestRows.length,
//     requestStatusCounts: statusCounts,
//     testcaseCounts,
//   });

//   return {
//     processed: requestRows,
//     requestBucket,
//     statusCounts,
//     testcaseCounts,
//   };
// }

// // ---------------------------------------------------------------------------
// // 17. MAIN
// // ---------------------------------------------------------------------------
// (async () => {
//   const startedAt = Date.now();

//   logSection("Migration run started", {
//     runId: RUN_ID,
//     workbook: path.resolve(CONFIG.EXCEL_FILE),
//     logFile: LOG_FILE,
//     debugLogFile: DEBUG_LOG_FILE,
//     userBaseUrl: CONFIG.USER_BASE_URL,
//     approachEnum: REMEDIATE_APPROACH,
//     contentCriticalityEnum: CONTENT_CRITICALITY,
//     sheets: {
//       requests: CONFIG.SHEET_REQUESTS,
//       testcases: CONFIG.SHEET_TESTCASES,
//       resultImages: CONFIG.SHEET_RESULT_IMAGES,
//     },
//     attachmentPrefix: CONFIG.ATTACHMENT_URL_PREFIX,
//     runtime: {
//       maxCols: CONFIG.MAX_COLS,
//       apiConcurrency: CONFIG.API_CONCURRENCY,
//       maxRetries: CONFIG.MAX_RETRIES,
//       retryBaseMs: CONFIG.RETRY_BASE_MS,
//       maxRowsScan: CONFIG.MAX_ROWS_SCAN,
//       maxHeaderScan: CONFIG.MAX_HEADER_SCAN,
//       debugExcel: CONFIG.DEBUG_EXCEL,
//       authProbe: CONFIG.RUN_AUTH_PROBE,
//       logLevel: MIN_LEVEL,
//     },
//     tokenConfiguration: {
//       USER_TOKEN: TOKENS.USER.value ? "configured" : "MISSING",
//       ADMIN_TOKEN: TOKENS.ADMIN.value ? "configured" : "MISSING",
//     },
//     endpointTokenMap: TOKEN_BY_ENDPOINT,
//   });

//   try {
//     if (!TOKENS.USER.value || !TOKENS.ADMIN.value) {
//       throw new Error(
//         "Set both USER_TOKEN and ADMIN_TOKEN environment variables before running the migration.",
//       );
//     }

//     if (CONFIG.RUN_AUTH_PROBE) {
//       await probeTokens();
//     }

//     const {
//       requestRows,
//       testcaseRows,
//       skippedTestcases,
//       resultImagesByResultItemId,
//     } = await loadWorkbookData(CONFIG.EXCEL_FILE);

//     log("INFO", "Workbook data ready", {
//       requestRows: requestRows.length,
//       testcaseRows: testcaseRows.length,
//       skippedTestcases: skippedTestcases.length,
//       resultImagesResultItemIds: resultImagesByResultItemId?.size ?? 0,
//     });

//     if (requestRows.length === 0) {
//       log(
//         "WARN",
//         "No request rows found; migration stopped without API processing",
//       );
//       return;
//     }

//     await fetchAssessmentIdsForAllRoots(requestRows);

//     const { requestBucket, statusCounts, testcaseCounts } =
//       await processAllRequests(
//         requestRows,
//         testcaseRows,
//         resultImagesByResultItemId,
//       );

//     logSection("Final summary");

//     let totalContents = 0;
//     let totalRemediates = 0;

//     for (const [assessmentRequestId, bucket] of requestBucket.entries()) {
//       totalContents += bucket.contents.length;
//       totalRemediates += bucket.remediates.length;

//       log("INFO", "Assessment migration bucket", {
//         assessmentRequestId,
//         rootNumber: bucket.rootNumber,
//         contents: bucket.contents.length,
//         remediates: bucket.remediates.length,
//       });
//     }

//     const phaseA = requestRows.filter((row) =>
//       isRootAuditParentId(row.AuditParentId),
//     );
//     const phaseAOk = phaseA.filter((row) => row.__phaseAStatus === "ok").length;
//     const phaseANotFound = phaseA.filter(
//       (row) => row.__phaseAStatus === "not_found",
//     ).length;
//     const phaseAFailed = phaseA.length - phaseAOk - phaseANotFound;

//     const flowCounts = requestRows.reduce((acc, row) => {
//       const key = row.__flowStatus ?? "not_processed";
//       acc[key] = (acc[key] || 0) + 1;
//       return acc;
//     }, {});

//     log("INFO", "Migration totals", {
//       rootRows: phaseA.length,
//       phaseASucceeded: phaseAOk,
//       phaseANotFound,
//       phaseAFailed,
//       requestRows: requestRows.length,
//       requestRowStatuses: flowCounts,
//       phaseBStatusCounts: statusCounts,
//       testcaseCounts,
//       assessmentBuckets: requestBucket.size,
//       contentRecordsCreated: totalContents,
//       remediationRecordsCreated: totalRemediates,
//       skippedTestcases: skippedTestcases.length,
//       resultImagesResultItemIds: resultImagesByResultItemId?.size ?? 0,
//       attachmentPrefix: CONFIG.ATTACHMENT_URL_PREFIX,
//       elapsedMs: Date.now() - startedAt,
//     });

//     log("INFO", "Created record IDs summary", {
//       buckets: [...requestBucket.entries()].map(
//         ([assessmentRequestId, bucket]) => ({
//           assessmentRequestId,
//           rootNumber: bucket.rootNumber,
//           contentIds: bucket.contents.map((item) => item.testcaseContentId),
//           remediateIds: bucket.remediates.map((item) => item.remediateId),
//         }),
//       ),
//     });

//     const hasErrors =
//       phaseAFailed > 0 ||
//       (flowCounts.aborted ?? 0) > 0 ||
//       (flowCounts.aborted_no_assessment_id ?? 0) > 0;

//     logSection("Migration run finished", {
//       outcome: hasErrors ? "finished_with_errors" : "finished",
//       elapsedMs: Date.now() - startedAt,
//       elapsedSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
//     });
//   } catch (err) {
//     log("ERROR", "Fatal migration error", {
//       error: errorDetails(err),
//       stack: err?.stack,
//       elapsedMs: Date.now() - startedAt,
//     });
//     process.exitCode = 1;
//   } finally {
//     logStream.end();
//     debugLogStream.end();
//   }
// })();

// ============================================================================
// SAMPA Content + Remediate Migration Script
// - Reads 3 sheets: RequestPentestInfo, Testcase_Remediate, Result_Images
// - ResultDescription is used AS-IS (no HTML normalization)
// - createdAt on content POST sourced from StartDate column
// ============================================================================

const ExcelJS = require("exceljs");
const https = require("https");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const axios = require("axios");

// ---------------------------------------------------------------------------
// 1. CONFIG
// ---------------------------------------------------------------------------
const CONFIG = {
  MAX_COLS: 300,
  API_CONCURRENCY: 10,
  MAX_RETRIES: 3,
  RETRY_BASE_MS: 500,
  PROGRESS_EVERY: 25,
  DEBUG_FIRST_ROWS: 3,
  MAX_ROWS_SCAN: 200_000,
  MAX_HEADER_SCAN: 100,

  DEBUG_EXCEL: true,
  RUN_AUTH_PROBE: true,

  BASE_URL: "https://sampa-api-development.secuscope.iranet.net",
  USER_BASE_URL:
    "https://idp-api-development.secuscope.iranet.net/idp/api/v1/admin/users/data-migration",
  EXCEL_FILE: process.env.EXCEL_FILE || "./test2.xlsx",

  SHEET_REQUESTS: "RequestPentestInfo",
  SHEET_TESTCASES: "Testcase_Remediate",
  SHEET_RESULT_IMAGES: "Result_Images",

  ATTACHMENT_URL_PREFIX: "/sampa/files/test-case/content/attachments/",
};

const RUN_ID = crypto.randomUUID();

const LOG_FILE = path.join(
  process.cwd(),
  `migration-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`,
);

const DEBUG_LOG_FILE = path.join(
  process.cwd(),
  `debug-remediate-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`,
);

// ---------------------------------------------------------------------------
// 2. AUTH
// ---------------------------------------------------------------------------
const TOKENS = {
  USER: {
    value:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwYWZiNjhiYi05ZDNhLTQ0ZmItOGY0Ni03YTExNGJiZjkzNWYiLCJpYXQiOjE3OTYzODQwODAsImV4cCI6MTc5NjQ3MDQ4MH0.ifA2DkLfCnTX5gGW7RZyyNAXDLtR-mWLc_utRGOz5Yg",
    cookieName: "access_token",
  },
  ADMIN: {
    value:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkY2VlODQ0Yy1mMjFhLTQxMzgtYTMzNi0xYTkxNTliNTg1Y2YiLCJpYXQiOjE3OTY0NjE2MTcsImV4cCI6MTc5NjU0ODAxN30.gHZNWgBAntLhGJInKtOyDVJF6HzPuT0VOfo6kskBtY0",
    cookieName: "admin_access_token",
  },
};

const TOKEN_BY_ENDPOINT = {
  "GET  /assessment/data-migration": "USER",
  "GET  /admin/test-case/item/data-migration": "ADMIN",
  "POST /admin/test-case/content": "ADMIN",
  "GET  /admin/user": "ADMIN",
  "POST /test-case/remediate/data-migration": "USER",
};

// ---------------------------------------------------------------------------
// 3. HTTP CLIENTS
// ---------------------------------------------------------------------------
const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
  keepAlive: true,
  maxSockets: CONFIG.API_CONCURRENCY * 2,
});

const httpByToken = {};
for (const [name, config] of Object.entries(TOKENS)) {
  if (!config.value) continue;
  httpByToken[name] = axios.create({
    httpsAgent,
    timeout: 60000,
    headers: {
      Cookie: `${config.cookieName}=${config.value}`,
      "Content-Type": "application/json",
      accept: "*/*",
    },
  });
}

function httpFor(endpointKey) {
  const tokenName = TOKEN_BY_ENDPOINT[endpointKey];
  if (!tokenName)
    throw new Error(`No token configured for endpoint "${endpointKey}"`);
  const client = httpByToken[tokenName];
  if (!client)
    throw new Error(
      `Missing token "${tokenName}" for endpoint "${endpointKey}"`,
    );
  return { client, tokenName };
}

// ---------------------------------------------------------------------------
// 4. LOGGING
// ---------------------------------------------------------------------------
const logStream = fs.createWriteStream(LOG_FILE, { flags: "a" });
const debugLogStream = fs.createWriteStream(DEBUG_LOG_FILE, { flags: "a" });

let logWriteError = null;
let debugLogWriteError = null;

logStream.on("error", (err) => {
  logWriteError = err;
  console.error(`[LOGGER] Unable to write log file: ${err.message}`);
});

debugLogStream.on("error", (err) => {
  debugLogWriteError = err;
  console.error(
    `[DEBUG-LOGGER] Unable to write debug log file: ${err.message}`,
  );
});

const LEVELS = { DEBUG: 10, INFO: 20, SKIP: 25, WARN: 30, ERROR: 40 };

const MIN_LEVEL = process.env.LOG_LEVEL
  ? String(process.env.LOG_LEVEL).toUpperCase()
  : "INFO";

function safeJson(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ unserializable: String(value) });
  }
}

function errorDetails(err) {
  return {
    name: err?.name,
    message: err?.message ?? String(err),
    code: err?.code,
    httpStatus: err?.response?.status,
    responseData: err?.response?.data,
  };
}

function log(level, message, fields = {}) {
  const normalizedLevel = LEVELS[level] ? level : "INFO";
  if (LEVELS[normalizedLevel] < (LEVELS[MIN_LEVEL] ?? LEVELS.INFO)) return;

  const event = {
    timestamp: new Date().toISOString(),
    level: normalizedLevel,
    runId: RUN_ID,
    message,
    ...fields,
  };

  const fileLine = safeJson(event);
  const consoleLine =
    `[${event.timestamp}] [${normalizedLevel}] [run=${RUN_ID}] ${message}` +
    (Object.keys(fields).length ? ` | ${safeJson(fields)}` : "");

  const consoleMethod =
    normalizedLevel === "ERROR"
      ? console.error
      : normalizedLevel === "WARN" || normalizedLevel === "SKIP"
        ? console.warn
        : console.log;

  consoleMethod(consoleLine);
  if (!logWriteError) logStream.write(fileLine + "\n");
}

function dlog(message, fields = {}) {
  const event = {
    timestamp: new Date().toISOString(),
    runId: RUN_ID,
    message,
    ...fields,
  };
  if (!debugLogWriteError) debugLogStream.write(safeJson(event) + "\n");
}

function logSection(title, fields = {}) {
  log("INFO", `========== ${title} ==========`, fields);
}

function rowContext(row = {}) {
  return {
    excelRow: row.__rowNumber ?? null,
    id: row.__id ?? row.Id ?? null,
    number: row.__number ?? row.Number ?? null,
  };
}

function logRowAbort(kind, row, stage, err, context = {}) {
  log(
    "ERROR",
    "Row/testcase flow aborted; remaining steps for this item will be skipped",
    {
      phase: kind,
      stage,
      ...rowContext(row),
      context,
      error: errorDetails(err),
    },
  );
}

// ---------------------------------------------------------------------------
// 5. GENERIC HELPERS
// ---------------------------------------------------------------------------
function isRootAuditParentId(value) {
  return (
    value === 0 ||
    value === "0" ||
    value === null ||
    value === undefined ||
    value === ""
  );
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

function normalizeIdForMatch(value) {
  if (value === null || value === undefined) return "";
  let s = String(value).trim();
  if (/^\d+\.0+$/.test(s)) {
    s = s.split(".")[0];
  }
  return s;
}

function buildParentChain(row, byId) {
  if (isRootAuditParentId(row.AuditParentId)) return [];

  const chain = [];
  const visited = new Set([String(row.Id)]);
  let currentId = row.AuditParentId;

  while (
    currentId !== undefined &&
    currentId !== null &&
    String(currentId) !== ""
  ) {
    const key = String(currentId);
    if (visited.has(key)) {
      log("WARN", "Cycle detected in AuditParentId hierarchy", {
        ...rowContext(row),
        repeatedParentId: key,
      });
      break;
    }
    visited.add(key);

    const parent = byId.get(key);
    if (!parent) {
      log("WARN", "Parent row not found in workbook", {
        ...rowContext(row),
        missingParentId: key,
      });
      break;
    }
    chain.push(parent);
    if (isRootAuditParentId(parent.AuditParentId)) break;
    currentId = parent.AuditParentId;
  }

  return chain;
}

// ---------------------------------------------------------------------------
// 6. EMAIL / AD USERNAME HELPERS
// ---------------------------------------------------------------------------
function extractUsernameFromEmail(email) {
  if (!email) return null;
  const normalizedEmail = String(email).trim();
  if (!normalizedEmail.includes("@")) return normalizedEmail;
  return normalizedEmail.split("@")[0];
}

function toFullAdUsername(username) {
  if (!username) return null;
  let normalized = String(username).trim();
  if (!normalized) return null;
  if (normalized.includes("\\"))
    normalized = normalized.split("\\").pop().trim();
  if (normalized.includes("/")) normalized = normalized.split("/").pop().trim();
  return normalized || null;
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

// ---------------------------------------------------------------------------
// 7. VALUE MAPPERS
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

const REMEDIATE_APPROACH = {
  Avoidance: "avoidance",
  Mitigate: "mitigate",
  Transfer: "transfer",
  Rejection: "rejection",
  Retention: "retention",
};

function mapCriticality(riskValue) {
  if (riskValue === null || riskValue === undefined)
    return CONTENT_CRITICALITY.low;
  const key = String(riskValue).trim().toLowerCase();
  if (key === "critical" || key === "blocker")
    return CONTENT_CRITICALITY.blocker;
  if (key === "high") return CONTENT_CRITICALITY.high;
  if (key === "medium") return CONTENT_CRITICALITY.medium;
  if (key === "low") return CONTENT_CRITICALITY.low;
  return CONTENT_CRITICALITY.low;
}

function mapStatus(passFailValue) {
  if (passFailValue === null || passFailValue === undefined) {
    return CONTENT_STATUS.notApplicable;
  }
  const key = String(passFailValue).trim().toLowerCase().replace(/\s+/g, "");
  if (key === "fail" || key === "failed") return CONTENT_STATUS.failed;
  if (key === "pass" || key === "passed") return CONTENT_STATUS.accepted;
  if (key === "na" || key === "n/a" || key === "notapplicable") {
    return CONTENT_STATUS.notApplicable;
  }
  if (key === "notperforming" || key === "notperformed") {
    return CONTENT_STATUS.notPerforming;
  }
  if (key === "notset" || key === "notsetvalue" || key === "") {
    return CONTENT_STATUS.notApplicable;
  }
  return CONTENT_STATUS.notApplicable;
}

function buildContentPayload(
  tc,
  {
    assessmentRequestId,
    testcaseItemId,
    resultImagesByResultItemId,
    startDateForCreatedAt,
  },
) {
  const status = mapStatus(tc.PassFail);

  const payload = {
    observations: tc.ResultDescription ?? "",
    status,
    assessmentRequestId,
    testcaseItemId,
  };

  setIfNonEmpty(payload, "createdAt", toMMDDYYYY(startDateForCreatedAt));

  const resultItemIdRaw = tc.resultItemId;
  const resultItemIdStr = normalizeIdForMatch(resultItemIdRaw);

  if (resultItemIdStr !== "") {
    payload.legacyId = resultItemIdStr;

    if (resultImagesByResultItemId) {
      const matches = resultImagesByResultItemId.get(resultItemIdStr);
      if (Array.isArray(matches) && matches.length > 0) {
        payload.attachments = matches.map(
          (name) => `${CONFIG.ATTACHMENT_URL_PREFIX}${name}`,
        );
      }
    }
  }

  if (DISALLOWED_CRITICALITY_STATUSES.includes(status)) {
    return {
      ok: true,
      payload,
      status,
      criticality: null,
      criticalitySuppressed: true,
    };
  }

  if (REQUIRED_CRITICALITY_STATUSES.includes(status)) {
    const criticality = mapCriticality(tc.Risk);
    if (!ALLOWED_CRITICALITY_VALUES.includes(criticality)) {
      return {
        ok: false,
        status,
        criticality,
        error: `Mapped criticality "${criticality}" is not one of ${ALLOWED_CRITICALITY_VALUES.join(
          "|",
        )}`,
      };
    }
    payload.criticality = criticality;
    return {
      ok: true,
      payload,
      status,
      criticality,
      criticalitySuppressed: false,
    };
  }

  return {
    ok: false,
    status,
    criticality: null,
    error: `Unknown mapped status "${status}"`,
  };
}

function mapApproach(riskTypeValue) {
  if (riskTypeValue === null || riskTypeValue === undefined) return undefined;
  const raw = String(riskTypeValue).trim();
  if (raw === "") return undefined;
  if (/^-?\d+$/.test(raw)) return undefined;
  if (raw.toUpperCase() === "NULL") return undefined;

  const englishPart = raw
    .split(/[-\u2013\u2014\u2212]/)[0]
    .trim()
    .toLowerCase();
  const fullLower = raw.toLowerCase();

  if (englishPart === "avoidance") return REMEDIATE_APPROACH.Avoidance;
  if (englishPart === "mitigate") return REMEDIATE_APPROACH.Mitigate;
  if (englishPart === "transfer") return REMEDIATE_APPROACH.Transfer;
  if (englishPart === "rejection" || englishPart === "reject")
    return REMEDIATE_APPROACH.Rejection;
  if (englishPart === "retention" || englishPart === "retain")
    return REMEDIATE_APPROACH.Retention;

  if (fullLower.includes("اجتناب")) return REMEDIATE_APPROACH.Avoidance;
  if (
    fullLower.includes("تخفيف") ||
    fullLower.includes("تخفیف") ||
    fullLower.includes("کاهش")
  )
    return REMEDIATE_APPROACH.Mitigate;
  if (fullLower.includes("انتقال")) return REMEDIATE_APPROACH.Transfer;
  if (
    fullLower.includes("رد") ||
    fullLower.includes("عدم پذیرش") ||
    fullLower.includes("عدم پذيرش")
  )
    return REMEDIATE_APPROACH.Rejection;
  if (fullLower.includes("پذيرش") || fullLower.includes("پذیرش"))
    return REMEDIATE_APPROACH.Retention;

  return undefined;
}

function buildRemediateSolution(tc) {
  const parts = [tc.Responsible, tc.Remediate, tc.NotCompletedReason]
    .map((value) =>
      value === null || value === undefined ? "" : String(value),
    )
    .map((value) => value.trim())
    .filter((value) => value !== "")
    .filter((value) => value.toUpperCase() !== "NULL");

  return parts.join("\n");
}

// ---------------------------------------------------------------------------
// 8. DATE HELPERS
// ---------------------------------------------------------------------------
function toMMDDYYYY(value) {
  if (value === null || value === undefined || value === "") return "";

  let d = null;

  if (value instanceof Date) {
    d = value;
  } else if (typeof value === "number") {
    const excelEpoch = Date.UTC(1899, 11, 30);
    d = new Date(excelEpoch + value * 24 * 60 * 60 * 1000);
  } else {
    const s = String(value).trim();
    if (s === "") return "";

    if (/^\d+(\.\d+)?$/.test(s)) {
      const n = Number(s);
      const excelEpoch = Date.UTC(1899, 11, 30);
      d = new Date(excelEpoch + n * 24 * 60 * 60 * 1000);
    } else {
      d = new Date(s);
      if (isNaN(d.getTime())) {
        const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
        if (m) d = new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2]));
      }
    }
  }

  if (!d || isNaN(d.getTime())) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

function setIfNonEmpty(obj, key, value) {
  if (value !== undefined && value !== null && value !== "") obj[key] = value;
}
// ---------------------------------------------------------------------------
// 9. API RETRY
// ---------------------------------------------------------------------------
function isRetirable(err) {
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

async function withRetry(fn, label, context = {}) {
  let attempt = 0;
  while (attempt <= CONFIG.MAX_RETRIES) {
    const startedAt = Date.now();
    try {
      const result = await fn();
      log("DEBUG", "API attempt succeeded", {
        operation: label,
        attempt: attempt + 1,
        durationMs: Date.now() - startedAt,
        httpStatus: result?.status ?? null,
        ...context,
      });
      return result;
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      const canRetry = attempt < CONFIG.MAX_RETRIES && isRetirable(err);

      log(
        canRetry ? "WARN" : "ERROR",
        canRetry ? "API attempt failed; retry scheduled" : "API request failed",
        {
          operation: label,
          attempt: attempt + 1,
          maxAttempts: CONFIG.MAX_RETRIES + 1,
          durationMs,
          retryable: isRetirable(err),
          nextRetry: canRetry,
          waitMs: canRetry ? CONFIG.RETRY_BASE_MS * 2 ** attempt : 0,
          error: errorDetails(err),
          ...context,
        },
      );

      if (!canRetry) throw err;
      await new Promise((r) =>
        setTimeout(r, CONFIG.RETRY_BASE_MS * 2 ** attempt),
      );
      attempt++;
    }
  }
  throw new Error(`Retry loop exhausted for ${label}`);
}

async function apiCall({
  key,
  method,
  url,
  params,
  data,
  label,
  context = {},
}) {
  const { client, tokenName } = httpFor(key);
  const safeContext = { ...context, endpoint: key, method, tokenName };

  log("INFO", "API request started", safeContext);

  const response = await withRetry(
    () => client.request({ method, url, params, data }),
    label,
    safeContext,
  );

  log("INFO", "API request completed", {
    ...safeContext,
    httpStatus: response.status,
  });
  return response;
}

// ---------------------------------------------------------------------------
// 10. API ENDPOINTS
// ---------------------------------------------------------------------------
async function fetchAssessmentRequestId(requestNumber, context = {}) {
  const key = "GET  /assessment/data-migration";
  const response = await apiCall({
    key,
    method: "GET",
    url: `${CONFIG.BASE_URL}/sampa/api/v1/assessment/data-migration`,
    params: { requestNumber },
    label: `GET assessment ${requestNumber}`,
    context: { requestNumber, ...context },
  });

  if (response.data?.statusCode !== 200) {
    throw new Error(
      `Assessment endpoint returned statusCode=${response.data?.statusCode}`,
    );
  }

  const assessmentRequestId = response.data?.data?.id;
  if (!assessmentRequestId) {
    log("WARN", "Assessment record not found (no id in response)", {
      requestNumber,
      httpStatus: response.status,
      responseBody: response.data,
      ...context,
    });
    return null;
  }
  return assessmentRequestId;
}

async function fetchTestcaseItemId(legacyId, context = {}) {
  const key = "GET  /admin/test-case/item/data-migration";
  const response = await apiCall({
    key,
    method: "GET",
    url: `${CONFIG.BASE_URL}/sampa/api/v1/admin/test-case/item/data-migration`,
    params: { legacyId },
    label: `GET testcase item ${legacyId}`,
    context: { legacyId, ...context },
  });

  const itemId = response.data?.data?.id ?? response.data?.id;
  if (!itemId) {
    throw new Error(`No testcase item id returned for legacyId=${legacyId}`);
  }
  return itemId;
}

async function postTestCaseContent(payload, context = {}) {
  const key = "POST /admin/test-case/content";
  const response = await apiCall({
    key,
    method: "POST",
    url: `${CONFIG.BASE_URL}/sampa/api/v1/admin/test-case/content`,
    data: payload,
    label: `POST content item ${payload.testcaseItemId}`,
    context: {
      assessmentRequestId: payload.assessmentRequestId,
      testcaseItemId: payload.testcaseItemId,
      legacyId: payload.legacyId ?? null,
      createdAt: payload.createdAt ?? null,
      attachmentCount: Array.isArray(payload.attachments)
        ? payload.attachments.length
        : 0,
      ...context,
    },
  });

  const contentId = response.data?.data?.id ?? response.data?.id ?? null;
  if (!contentId)
    throw new Error("Content POST succeeded but response contained no id");
  return { contentId, body: response.data };
}

async function fetchUserEntityByAdUsername(adUsername, context = {}) {
  const key = "GET  /admin/user";
  const { client, tokenName } = httpFor(key);

  async function attemptLookup(name, attemptName) {
    const safeContext = {
      ...context,
      endpoint: key,
      method: "GET",
      tokenName,
      adUsername: name,
      attemptName,
    };

    log("INFO", "API request started", safeContext);

    const response = await withRetry(
      () =>
        client.get(CONFIG.USER_BASE_URL, {
          params: {
            skip: 0,
            take: 10,
            username: name,
            orderBy: "username",
            orderDirection: "ASC",
          },
          headers: {
            accept: "application/json",
            Cookie: `admin_access_token=${TOKENS.ADMIN.value}`,
          },
        }),
      `GET user ${name} [${attemptName}]`,
      safeContext,
    );

    log("INFO", "API request completed", {
      ...safeContext,
      httpStatus: response.status,
    });

    return extractUserEntityFromResponse(response);
  }

  let entity = await attemptLookup(adUsername, "exact");
  if (entity) return entity;

  const lower = adUsername.toLowerCase();
  if (lower !== adUsername) {
    log("INFO", "Retrying user lookup with lowercase", {
      ...context,
      endpoint: key,
      tokenName,
      original: adUsername,
      retry: lower,
    });

    entity = await attemptLookup(lower, "lowercase");

    if (entity) {
      log("INFO", "User resolved via lowercase fallback", {
        ...context,
        original: adUsername,
        resolvedAs: lower,
        memberId: entity?.id ?? null,
      });
      return entity;
    }
  }

  throw new Error(
    `No user entity returned for adUsername=${adUsername} (tried exact${
      lower !== adUsername ? " + lowercase" : ""
    })`,
  );
}

async function postTestCaseRemediate(payload, context = {}) {
  const key = "POST /test-case/remediate/data-migration";
  const url = `${CONFIG.BASE_URL}/sampa/api/v1/test-case/remediate/data-migration`;
  const { client, tokenName } = httpFor(key);

  dlog("remediate: request about to be sent", {
    url,
    method: "POST",
    tokenName,
    payload,
    payloadKeys: Object.keys(payload),
    payloadApproach: payload.approach ?? null,
    payloadTestcaseContentId: payload.testcaseContentId ?? null,
    payloadMemberId: payload.memberId ?? null,
    payloadReasonLength: (payload.reason ?? "").length,
    payloadSolutionLength: (payload.solution ?? "").length,
    payloadCreatedAt: payload.createdAt ?? null,
    payloadDueDate: payload.dueDate ?? null,
    context,
  });

  const startedAt = Date.now();
  let response;

  try {
    response = await client.request({ method: "POST", url, data: payload });
  } catch (err) {
    dlog("remediate: request FAILED", {
      url,
      tokenName,
      durationMs: Date.now() - startedAt,
      error: {
        name: err?.name,
        message: err?.message,
        code: err?.code,
        httpStatus: err?.response?.status,
        responseData: err?.response?.data,
        requestPayload: err?.config?.data,
        requestUrl: err?.config?.url,
        requestMethod: err?.config?.method,
      },
      payload,
      context,
    });

    log("ERROR", "POST remediate failed", {
      endpoint: key,
      tokenName,
      httpStatus: err?.response?.status,
      responseData: err?.response?.data,
      payloadSent: payload,
      context,
    });

    throw err;
  }

  dlog("remediate: request SUCCEEDED", {
    url,
    tokenName,
    durationMs: Date.now() - startedAt,
    httpStatus: response.status,
    responseData: response.data,
    payload,
    context,
  });

  const remediateId = response.data?.data?.id ?? response.data?.id ?? null;
  if (!remediateId) {
    dlog("remediate: no id in response", {
      httpStatus: response.status,
      responseData: response.data,
      context,
    });
  }
  return { remediateId, body: response.data };
}

// ---------------------------------------------------------------------------
// 11. AUTH PROBE
// ---------------------------------------------------------------------------
async function probeTokens() {
  logSection("Auth probe started");

  const probes = [
    {
      name: "GET  /assessment/data-migration",
      run: (client) =>
        client.get(
          `${CONFIG.BASE_URL}/sampa/api/v1/assessment/data-migration`,
          { params: { requestNumber: "AUTH_PROBE" } },
        ),
    },
    {
      name: "GET  /admin/test-case/item/data-migration",
      run: (client) =>
        client.get(
          `${CONFIG.BASE_URL}/sampa/api/v1/admin/test-case/item/data-migration`,
          { params: { legacyId: "AUTH_PROBE" } },
        ),
    },
    {
      name: "POST /admin/test-case/content",
      run: (client) =>
        client.post(`${CONFIG.BASE_URL}/sampa/api/v1/admin/test-case/content`, {
          __probe__: true,
        }),
    },
    {
      name: "GET  /admin/user",
      run: (client) =>
        client.get(CONFIG.USER_BASE_URL, {
          params: {
            skip: 0,
            take: 1,
            username: "AUTH_PROBE",
            orderBy: "username",
            orderDirection: "ASC",
          },
        }),
    },
    {
      name: "POST /test-case/remediate/data-migration",
      run: (client) =>
        client.post(
          `${CONFIG.BASE_URL}/sampa/api/v1/test-case/remediate/data-migration`,
          { __probe__: true },
        ),
    },
  ];

  for (const probe of probes) {
    for (const [tokenName, client] of Object.entries(httpByToken)) {
      const startedAt = Date.now();
      try {
        const response = await probe.run(client);
        log("INFO", "Auth probe accepted", {
          endpoint: probe.name,
          tokenName,
          httpStatus: response.status,
          durationMs: Date.now() - startedAt,
          interpretation: "HTTP response received",
        });
      } catch (err) {
        const status = err?.response?.status;
        const accepted =
          status >= 400 && status < 500 && status !== 401 && status !== 403;
        log(
          accepted ? "INFO" : "WARN",
          accepted
            ? "Auth probe reached endpoint validation"
            : "Auth probe failed",
          {
            endpoint: probe.name,
            tokenName,
            httpStatus: status ?? null,
            durationMs: Date.now() - startedAt,
            interpretation: accepted
              ? "Token appears accepted; request may have failed validation"
              : status === 401 || status === 403
                ? "Unauthorized/forbidden"
                : "Network/server error or unexpected response",
            error: errorDetails(err),
          },
        );
      }
    }
  }

  log(
    "INFO",
    "Auth probe finished; compare accepted token names with TOKEN_BY_ENDPOINT",
  );
}

// ---------------------------------------------------------------------------
// 12. COLUMN DEFINITIONS
// ---------------------------------------------------------------------------
const REQUEST_COLUMNS = {
  Id: ["Id", "ID", "id"],
  AuditParentId: ["AuditParentId", "auditParentId"],
  Number: ["Number", "number"],
  Years: ["Years"],
  SystemId: ["SystemId"],
  SystemName: ["SystemName"],
  RequesterEmail: ["RequesterEmail", "requesterEmail", "Email"],
  RequesterName: ["RequesterName"],
  PentestId: ["PentestId", "pentestId", "PentestID"],
  RequestType: ["RequestType"],
  RequestState: ["RequestState"],
  PentestState: ["PentestState"],
  Critical: ["Critical"],
  High: ["High"],
  Medium: ["Medium"],
  Low: ["Low"],
  StartDate: ["StartDate"],
};

const TESTCASE_COLUMNS = {
  Number: ["Number", "number"],
  SubClassId: ["SubClassId", "subClassId"],
  className: ["className", "ClassName", "class"],
  SubClassName: ["SubClassName", "subClassName"],
  Template: ["Template", "template"],
  PentestId: ["PentestId", "pentestId", "PentestID"],
  ParentSubClassId: ["ParentSubClassId", "parentSubClassId"],
  IsBase: ["IsBase", "isBase"],
  resultItemId: ["resultItemId", "ResultItemId", "result_item_id"],

  PassFail: ["PassFail", "passFail"],
  PassFailValue: ["PassFailValue", "passFailValue"],
  Risk: ["Risk", "risk"],
  RiskType: [
    "RiskType",
    "RiskTypeId",
    "riskType",
    "riskTypeId",
    "RiskTypeValue",
    "RawRiskType",
    "rawRiskType",
  ],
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

const RESULT_IMAGE_COLUMNS = {
  resultItemId: [
    "resultItemId",
    "ResultItemId",
    "result_item_id",
    "Result Item Id",
  ],
  Name: ["Name", "name", "ImageName", "image_name", "FileName", "file_name"],
};

function canonicalFromAliases(aliases, headerMap) {
  for (const alias of aliases) {
    const key = normalizeHeader(alias);
    if (headerMap[key] !== undefined) return headerMap[key];
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// 13. WORKBOOK READER
// ---------------------------------------------------------------------------
async function readSheet(
  workbook,
  sheetName,
  columnDefs,
  { debug = false } = {},
) {
  const worksheet = workbook.getWorksheet(sheetName);

  if (!worksheet) {
    log("ERROR", "Required worksheet not found", {
      sheetName,
      availableSheets: workbook.worksheets.map((w) => w.name),
    });
    return [];
  }

  const totalRows = Math.min(worksheet.rowCount, CONFIG.MAX_ROWS_SCAN);
  const totalCols = Math.min(worksheet.columnCount, CONFIG.MAX_COLS);

  log("INFO", "Reading worksheet", {
    sheetName,
    rowCount: worksheet.rowCount,
    columnCount: worksheet.columnCount,
    rowsScanned: totalRows,
    columnsScanned: totalCols,
  });

  const rows = [];
  let headerMap = null;
  let headerRowNumber = null;

  for (let r = 1; r <= totalRows; r++) {
    const row = worksheet.getRow(r);
    const cellByCol = new Map();

    for (let c = 1; c <= totalCols; c++) {
      const scalar = cellToString(row.getCell(c).value);
      if (scalar !== "") cellByCol.set(c, scalar);
    }

    if (cellByCol.size === 0) {
      if (debug && r <= CONFIG.DEBUG_FIRST_ROWS) {
        log("DEBUG", "Empty worksheet row", { sheetName, excelRow: r });
      }
      continue;
    }

    if (debug && r <= CONFIG.DEBUG_FIRST_ROWS) {
      log("DEBUG", "Worksheet row preview", {
        sheetName,
        excelRow: r,
        values: Object.fromEntries(cellByCol),
      });
    }

    if (!headerMap) {
      if (r > CONFIG.MAX_HEADER_SCAN) {
        log("ERROR", "Header row not found within scan limit", {
          sheetName,
          maxHeaderScan: CONFIG.MAX_HEADER_SCAN,
        });
        break;
      }

      const normalizedByCol = {};
      for (const [c, header] of cellByCol) {
        normalizedByCol[c] = normalizeHeader(header);
      }

      const lookup = {};
      for (const [c, h] of Object.entries(normalizedByCol)) {
        if (h) lookup[h] = Number(c);
      }

      const resolved = {};
      const missing = [];
      for (const [canonical, aliases] of Object.entries(columnDefs)) {
        const col = canonicalFromAliases(aliases, lookup);
        if (col !== undefined) resolved[canonical] = col;
        else missing.push(canonical);
      }

      const matchedCount = Object.keys(resolved).length;
      if (matchedCount === 0) continue;

      headerMap = resolved;
      headerRowNumber = r;

      log("INFO", "Worksheet header detected", {
        sheetName,
        headerRow: r,
        matchedColumns: matchedCount,
        expectedColumns: Object.keys(columnDefs).length,
        matched: Object.keys(resolved),
        missing,
        columnIndexByHeader: resolved,
        rawHeaders: normalizedByCol,
      });

      continue;
    }

    const obj = { __rowNumber: r };
    for (const [canonical, colNumber] of Object.entries(headerMap)) {
      const cell = row.getCell(colNumber);
      const scalar = cellToString(cell.value);
      if (scalar !== "") obj[canonical] = scalar;
    }

    if (Object.keys(obj).length > 1) {
      rows.push(obj);
      if (rows.length % 1000 === 0) {
        log("INFO", "Worksheet read progress", {
          sheetName,
          dataRows: rows.length,
          throughExcelRow: r,
        });
      }
    }
  }

  if (!headerMap) {
    log("ERROR", "Worksheet headers were not detected", {
      sheetName,
      wantedColumns: Object.keys(columnDefs),
    });
  } else {
    log("INFO", "Worksheet read completed", {
      sheetName,
      headerRow: headerRowNumber,
      dataRows: rows.length,
    });
  }

  return rows;
}

// ---------------------------------------------------------------------------
// 14. WORKBOOK LOADER + PREP
// ---------------------------------------------------------------------------
async function loadWorkbookData(filePath) {
  logSection("Excel load", { filePath });

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  log("INFO", "Workbook opened", {
    sheets: workbook.worksheets.map((w) => w.name),
  });

  const requestRows = await readSheet(
    workbook,
    CONFIG.SHEET_REQUESTS,
    REQUEST_COLUMNS,
    { debug: CONFIG.DEBUG_EXCEL },
  );

  const testcaseRowsRaw = await readSheet(
    workbook,
    CONFIG.SHEET_TESTCASES,
    TESTCASE_COLUMNS,
    { debug: CONFIG.DEBUG_EXCEL },
  );

  const resultImageRows = await readSheet(
    workbook,
    CONFIG.SHEET_RESULT_IMAGES,
    RESULT_IMAGE_COLUMNS,
    { debug: CONFIG.DEBUG_EXCEL },
  );

  const resultImagesByResultItemId = buildResultImagesMap(resultImageRows);

  log("INFO", "Workbook sheets loaded", {
    requestRows: requestRows.length,
    testcaseRowsRaw: testcaseRowsRaw.length,
    resultImageRows: resultImageRows.length,
    distinctResultItemIdsWithImages: resultImagesByResultItemId.size,
  });

  if (testcaseRowsRaw[0]) {
    log("INFO", "First testcase row (raw)", {
      excelRow: testcaseRowsRaw[0].__rowNumber,
      Number: testcaseRowsRaw[0].Number,
      SubClassId: testcaseRowsRaw[0].SubClassId,
      resultItemId: testcaseRowsRaw[0].resultItemId,
      Risk: testcaseRowsRaw[0].Risk,
      RiskType: testcaseRowsRaw[0].RiskType,
      Description: testcaseRowsRaw[0].Description,
      PassFail: testcaseRowsRaw[0].PassFail,
      StartDate: testcaseRowsRaw[0].StartDate,
      RequesterEmail: testcaseRowsRaw[0].RequesterEmail,
      ResultDescription: testcaseRowsRaw[0].ResultDescription
        ? String(testcaseRowsRaw[0].ResultDescription).slice(0, 80) + "..."
        : null,
    });
  }

  const byId = new Map();
  for (const row of requestRows) {
    if (row.Id !== undefined && row.Id !== null) {
      const key = String(row.Id);
      if (byId.has(key)) {
        log(
          "WARN",
          "Duplicate request Id in workbook; later row replaces earlier row",
          { id: key, excelRow: row.__rowNumber },
        );
      }
      byId.set(key, row);
    }
  }
  log("INFO", "Request Id index built", { size: byId.size });

  for (const row of requestRows) {
    const chain = buildParentChain(row, byId);

    row.__chain = chain;
    row.__parent = chain[0] || null;
    row.__root = chain[chain.length - 1] || row;
    row.__depth = chain.length;

    row.__id = row.Id;
    row.__number = row.Number;

    row.__chainIds = chain.map((parent) => parent.Id);
    row.__parentId = chain[0]?.Id ?? null;
    row.__rootId = chain[chain.length - 1]?.Id ?? null;

    row.__chainNumbers = chain.map((parent) => parent.Number);
    row.__parentNumber = chain[0]?.Number ?? null;
    row.__rootNumber = chain[chain.length - 1]?.Number ?? null;

    const lineagePairs = [
      ...chain
        .slice()
        .reverse()
        .map((parent) => ({ id: parent.Id, number: parent.Number })),
      { id: row.Id, number: row.Number },
    ];

    row.__lineagePairs = lineagePairs;
    row.__lineageIds = lineagePairs.map((p) => p.id);
    row.__lineageNumbers = lineagePairs.map((p) => p.number);
    row.__lineagePath = lineagePairs
      .map((p) => `${p.id}:${p.number}`)
      .join(" > ");
    row.__lineagePathById = lineagePairs.map((p) => p.id).join(" > ");
    row.__lineagePathByNumber = lineagePairs.map((p) => p.number).join(" > ");
  }

  log("INFO", "Parent hierarchy prepared", {
    requestRows: requestRows.length,
  });

  const testcaseRows = [];
  const skippedTestcases = [];
  const contentOnlyTestcases = [];

  for (const tc of testcaseRowsRaw) {
    const descIsNull = isNullString(tc.Description);
    const remediateIsNull = isNullString(tc.Remediate);
    const passFailIsPass = isPassValue(tc.PassFail);
    const passFailIsSkipped = isSkippedPassFailValue(tc.PassFail);

    tc.__descIsNull = descIsNull;
    tc.__remediateIsNull = remediateIsNull;
    tc.__passFailIsPass = passFailIsPass;
    tc.__passFailIsSkipped = passFailIsSkipped;

    if (passFailIsSkipped) {
      tc.__skipReason = `PassFail="${tc.PassFail}" (NA/NotSet)`;
      skippedTestcases.push(tc);
      continue;
    }

    if (descIsNull && remediateIsNull && passFailIsPass) {
      tc.__skipRemediate = true;
      tc.__contentOnlyReason =
        'Description="NULL" AND Remediate="NULL" AND PassFail="Pass"';
      testcaseRows.push(tc);
      contentOnlyTestcases.push(tc);
      continue;
    }

    testcaseRows.push(tc);
  }

  log("INFO", "Testcase filter completed", {
    input: testcaseRowsRaw.length,
    kept: testcaseRows.length,
    skipped: skippedTestcases.length,
    contentOnly: contentOnlyTestcases.length,
    skipRule: "PassFail=NA OR PassFail=NotSet",
    contentOnlyRule:
      'Description="NULL" AND Remediate="NULL" AND PassFail="Pass"',
  });

  return {
    requestRows,
    testcaseRows,
    skippedTestcases,
    contentOnlyTestcases,
    resultImagesByResultItemId,
  };
}

function buildResultImagesMap(resultImageRows) {
  const map = new Map();
  let skippedEmptyKey = 0;
  let skippedEmptyName = 0;

  for (const r of resultImageRows) {
    const key = normalizeIdForMatch(r.resultItemId);
    const name =
      r.Name !== undefined && r.Name !== null ? String(r.Name).trim() : "";

    if (!key) {
      skippedEmptyKey++;
      continue;
    }
    if (!name) {
      skippedEmptyName++;
      continue;
    }

    if (!map.has(key)) map.set(key, []);
    map.get(key).push(name);
  }

  log("INFO", "Result_Images index built", {
    inputRows: resultImageRows.length,
    distinctResultItemIds: map.size,
    skippedEmptyKey,
    skippedEmptyName,
    sampleKeys: [...map.keys()].slice(0, 10),
    sampleValues: [...map.entries()]
      .slice(0, 3)
      .map(([k, v]) => ({ resultItemId: k, rawNames: v })),
  });

  return map;
}

// ---------------------------------------------------------------------------
// 15. PHASE A — resolve assessment IDs for root rows
// ---------------------------------------------------------------------------
async function fetchAssessmentIdsForAllRoots(requestRows) {
  logSection("Phase A: resolve assessment IDs");

  const rootRows = requestRows.filter((row) =>
    isRootAuditParentId(row.AuditParentId),
  );

  log("INFO", "Phase A started", {
    rootRows: rootRows.length,
    concurrency: CONFIG.API_CONCURRENCY,
  });

  const queue = rootRows.slice();
  let done = 0;

  async function worker() {
    while (queue.length) {
      const row = queue.shift();

      row.__assessmentRequestId = null;
      row.__assessmentError = null;
      row.__phaseAStatus = "pending";

      if (
        row.Number === undefined ||
        row.Number === null ||
        row.Number === ""
      ) {
        row.__phaseAStatus = "aborted_missing_number";
        row.__assessmentError = "missing Number";
        logRowAbort(
          "Phase A",
          row,
          "validate Number",
          new Error("missing Number"),
        );
      } else {
        try {
          const id = await fetchAssessmentRequestId(String(row.Number), {
            phase: "A",
            ...rowContext(row),
          });

          if (id) {
            row.__assessmentRequestId = id;
            row.__phaseAStatus = "ok";
            log("INFO", "Assessment ID resolved", {
              phase: "A",
              ...rowContext(row),
              assessmentRequestId: id,
            });
          } else {
            row.__phaseAStatus = "not_found";
            row.__assessmentError = "assessment record not found";
            log("WARN", "Phase A | assessment not found", {
              ...rowContext(row),
            });
          }
        } catch (err) {
          row.__phaseAStatus = "aborted_api_error";
          row.__assessmentError = err?.response?.data ?? err.message;
          logRowAbort("Phase A", row, "GET assessment/data-migration", err, {
            requestNumber: String(row.Number),
          });
        }
      }

      done++;
      if (done % CONFIG.PROGRESS_EVERY === 0 || done === rootRows.length) {
        log("INFO", "Phase A progress", {
          done,
          total: rootRows.length,
          percent: rootRows.length
            ? Math.round((done / rootRows.length) * 100)
            : 100,
        });
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(CONFIG.API_CONCURRENCY, Math.max(queue.length, 1)) },
      worker,
    ),
  );

  const ok = rootRows.filter((row) => row.__phaseAStatus === "ok").length;
  const notFound = rootRows.filter(
    (row) => row.__phaseAStatus === "not_found",
  ).length;
  const failed = rootRows.length - ok - notFound;

  log("INFO", "Phase A completed", {
    total: rootRows.length,
    succeeded: ok,
    notFound,
    failed,
  });
  return rootRows;
}
// ---------------------------------------------------------------------------
// 16. PHASE B — create content + remediate
// ---------------------------------------------------------------------------
async function processAllRequests(
  requestRows,
  testcaseRows,
  resultImagesByResultItemId,
) {
  logSection("Phase B: migrate testcases");

  const testcasesByNumber = new Map();
  for (const tc of testcaseRows) {
    const key = String(tc.Number);
    if (!testcasesByNumber.has(key)) testcasesByNumber.set(key, []);
    testcasesByNumber.get(key).push(tc);
  }

  log("INFO", "Testcases indexed by request Number", {
    testcaseRows: testcaseRows.length,
    distinctNumbers: testcasesByNumber.size,
  });

  const requestBucket = new Map();

  function bucketFor(assessmentRequestId, rootNumber) {
    if (!requestBucket.has(assessmentRequestId)) {
      requestBucket.set(assessmentRequestId, {
        assessmentRequestId,
        rootNumber: rootNumber ?? null,
        contents: [],
        remediates: [],
      });
    }
    return requestBucket.get(assessmentRequestId);
  }

  const queue = requestRows.slice();
  let done = 0;
  const statusCounts = {};

  const testcaseCounts = {
    matched: 0,
    succeeded: 0,
    aborted: 0,
    contentCreated: 0,
    remediateCreated: 0,
    skippedNoApproach: 0,
    skippedContentOnly: 0,
    criticalitySuppressed: 0,
    contentWithAttachments: 0,
    contentWithCreatedAt: 0,
  };

  log("INFO", "Phase B started", {
    requestRows: requestRows.length,
    concurrency: CONFIG.API_CONCURRENCY,
    resultImagesResultItemIds: resultImagesByResultItemId?.size ?? 0,
    attachmentPrefix: CONFIG.ATTACHMENT_URL_PREFIX,
  });

  async function worker() {
    while (queue.length) {
      const reqRow = queue.shift();
      const isRoot = isRootAuditParentId(reqRow.AuditParentId);

      reqRow.__flowStatus = "pending";
      reqRow.__abortStage = null;
      reqRow.__abortReason = null;

      const sourceRootRow = isRoot ? reqRow : reqRow.__root;
      const assessmentRequestId = sourceRootRow?.__assessmentRequestId ?? null;

      log("INFO", "Processing request row", {
        phase: "B",
        ...rowContext(reqRow),
        rowKind: isRoot ? "root" : "non-root",
        rootNumber: sourceRootRow?.Number ?? null,
        assessmentRequestId,
        lineage: reqRow.__lineagePath ?? null,
      });

      if (!assessmentRequestId) {
        const reason = isRoot
          ? "root row has no assessmentRequestId"
          : `root ancestor (Id=${sourceRootRow?.Id ?? "?"}, Number=${
              sourceRootRow?.Number ?? "?"
            }) has no assessmentRequestId`;

        reqRow.__flowStatus = "aborted_no_assessment_id";
        reqRow.__abortStage = "resolve assessmentRequestId";
        reqRow.__abortReason = reason;

        logRowAbort(
          "Phase B",
          reqRow,
          "resolve assessmentRequestId",
          new Error(reason),
        );

        statusCounts[reqRow.__flowStatus] =
          (statusCounts[reqRow.__flowStatus] || 0) + 1;
        done++;

        if (done % CONFIG.PROGRESS_EVERY === 0 || done === requestRows.length) {
          log("INFO", "Phase B progress", {
            done,
            total: requestRows.length,
            statusCounts: { ...statusCounts },
          });
        }
        continue;
      }

      reqRow.__assessmentRequestId = assessmentRequestId;
      reqRow.__sourceRootId = sourceRootRow?.Id ?? null;
      reqRow.__sourceRootNumber = sourceRootRow?.Number ?? null;

      const matchedTestcases =
        testcasesByNumber.get(String(reqRow.Number)) || [];

      if (matchedTestcases.length === 0) {
        reqRow.__flowStatus = "skipped_no_testcases";
        statusCounts[reqRow.__flowStatus] =
          (statusCounts[reqRow.__flowStatus] || 0) + 1;

        log("INFO", "Request row skipped: no matching testcases", {
          ...rowContext(reqRow),
          assessmentRequestId,
        });

        done++;
        if (done % CONFIG.PROGRESS_EVERY === 0 || done === requestRows.length) {
          log("INFO", "Phase B progress", {
            done,
            total: requestRows.length,
            statusCounts: { ...statusCounts },
          });
        }
        continue;
      }

      testcaseCounts.matched += matchedTestcases.length;

      log("INFO", "Matching testcases found", {
        ...rowContext(reqRow),
        assessmentRequestId,
        matchedTestcases: matchedTestcases.length,
      });

      let memberId = null;
      let memberResolutionError = null;

      try {
        const requesterEmail =
          reqRow.RequesterEmail ?? matchedTestcases[0]?.RequesterEmail ?? null;

        const username = extractUsernameFromEmail(requesterEmail);
        const adUsername = toFullAdUsername(username);

        log("INFO", "Resolving memberId from RequesterEmail", {
          ...rowContext(reqRow),
          requesterEmail: requesterEmail ?? null,
          requesterEmailSource: reqRow.RequesterEmail
            ? "requestRow"
            : matchedTestcases[0]?.RequesterEmail
              ? "testcaseRow"
              : "none",
          username: username ?? null,
          adUsername: adUsername ?? null,
        });

        if (!adUsername) {
          throw new Error(
            `RequesterEmail did not yield a usable AD username (raw="${
              requesterEmail ?? ""
            }")`,
          );
        }

        const userEntity = await fetchUserEntityByAdUsername(adUsername, {
          phase: "B",
          ...rowContext(reqRow),
        });

        memberId = userEntity?.id ?? null;
        if (!memberId) {
          throw new Error(
            `User entity returned but has no id (adUsername=${adUsername})`,
          );
        }

        reqRow.__adUsername = adUsername;
        reqRow.__memberId = memberId;

        log("INFO", "memberId resolved", {
          ...rowContext(reqRow),
          adUsername,
          memberId,
        });
      } catch (err) {
        memberResolutionError = err;
        reqRow.__adUsername = null;
        reqRow.__memberId = null;

        logRowAbort(
          "Phase B",
          reqRow,
          "resolve memberId via /admin/user",
          err,
          {
            requesterEmail: reqRow.RequesterEmail ?? null,
          },
        );
      }

      let aborted = false;

      for (const tc of matchedTestcases) {
        tc.__flowStatus = "pending";
        tc.__abortStage = null;
        tc.__abortReason = null;

        const tcContext = {
          phase: "B",
          requestExcelRow: reqRow.__rowNumber,
          requestId: reqRow.Id,
          requestNumber: reqRow.Number,
          testcaseExcelRow: tc.__rowNumber,
          testcaseNumber: tc.Number,
          subClassId: tc.SubClassId ?? null,
          resultItemId: tc.resultItemId ?? null,
          assessmentRequestId,
          memberId,
        };

        log("INFO", "Processing testcase", tcContext);

        const subClassId = tc.SubClassId;

        if (
          subClassId === undefined ||
          subClassId === null ||
          subClassId === ""
        ) {
          tc.__flowStatus = "aborted_missing_subclassid";
          tc.__abortStage = "validate SubClassId";
          tc.__abortReason = "missing SubClassId";
          testcaseCounts.aborted++;

          logRowAbort(
            "Phase B",
            tc,
            "validate SubClassId",
            new Error("missing SubClassId"),
            {
              requestRowNumber: reqRow.Number,
              assessmentRequestId,
            },
          );
          aborted = true;
          break;
        }

        let testcaseItemId;
        try {
          testcaseItemId = await fetchTestcaseItemId(
            String(subClassId),
            tcContext,
          );
          tc.__testcaseItemId = testcaseItemId;
          log("INFO", "Testcase item resolved", {
            ...tcContext,
            testcaseItemId,
          });
        } catch (err) {
          tc.__flowStatus = "aborted_get_item";
          tc.__abortStage = "GET test-case/item/data-migration";
          tc.__abortReason = err?.response?.data ?? err.message;
          testcaseCounts.aborted++;

          logRowAbort("Phase B", tc, "GET test-case/item/data-migration", err, {
            subClassId: String(subClassId),
            requestRowNumber: reqRow.Number,
            assessmentRequestId,
          });
          aborted = true;
          break;
        }

        const startDateForCreatedAt = reqRow.StartDate ?? tc.StartDate;

        const contentBuild = buildContentPayload(tc, {
          assessmentRequestId,
          testcaseItemId,
          resultImagesByResultItemId,
          startDateForCreatedAt,
        });

        log("INFO", "Content payload prepared", {
          ...tcContext,
          testcaseItemId,
          legacyIdSent: contentBuild.payload?.legacyId ?? null,
          createdAtSent: contentBuild.payload?.createdAt ?? null,
          status: contentBuild.status,
          criticalityIncluded: !!contentBuild.payload?.criticality,
          criticalityValue: contentBuild.payload?.criticality ?? null,
          criticalitySuppressed: !!contentBuild.criticalitySuppressed,
          contentBuildOk: contentBuild.ok,
          attachmentCount: Array.isArray(contentBuild.payload?.attachments)
            ? contentBuild.payload.attachments.length
            : 0,
          attachmentsPreview: Array.isArray(contentBuild.payload?.attachments)
            ? contentBuild.payload.attachments.slice(0, 3)
            : [],
          rawPassFail: tc.PassFail ?? null,
          rawRisk: tc.Risk ?? null,
        });

        if (!contentBuild.ok) {
          tc.__flowStatus = "aborted_invalid_criticality";
          tc.__abortStage = "build content payload";
          tc.__abortReason = contentBuild.error;
          testcaseCounts.aborted++;

          logRowAbort(
            "Phase B",
            tc,
            "build content payload",
            new Error(contentBuild.error),
            {
              requestRowNumber: reqRow.Number,
              assessmentRequestId,
              testcaseItemId,
              status: contentBuild.status,
              criticality: contentBuild.criticality,
              rawPassFail: tc.PassFail ?? null,
              rawRisk: tc.Risk ?? null,
            },
          );
          aborted = true;
          break;
        }

        const contentPayload = contentBuild.payload;
        tc.__contentPayload = contentPayload;

        if (contentBuild.criticalitySuppressed) {
          testcaseCounts.criticalitySuppressed++;
        }

        let testcaseContentId;
        try {
          const { contentId, body } = await postTestCaseContent(
            contentPayload,
            tcContext,
          );
          testcaseContentId = contentId;
          tc.__testcaseContentId = contentId;
          tc.__contentResponse = body;
          testcaseCounts.contentCreated++;

          if (
            Array.isArray(contentPayload.attachments) &&
            contentPayload.attachments.length > 0
          ) {
            testcaseCounts.contentWithAttachments++;
          }

          if (contentPayload.createdAt) {
            testcaseCounts.contentWithCreatedAt++;
          }

          log("INFO", "Testcase content created", {
            ...tcContext,
            testcaseContentId,
            status: contentBuild.status,
            criticalitySent: contentBuild.payload.criticality ?? null,
            legacyIdSent: contentBuild.payload.legacyId ?? null,
            createdAtSent: contentBuild.payload.createdAt ?? null,
            attachmentCount: Array.isArray(contentBuild.payload.attachments)
              ? contentBuild.payload.attachments.length
              : 0,
            attachmentsSent: Array.isArray(contentBuild.payload.attachments)
              ? contentBuild.payload.attachments
              : [],
          });

          const bucket = bucketFor(
            assessmentRequestId,
            sourceRootRow?.Number ?? null,
          );
          bucket.contents.push({
            testcaseContentId,
            payload: contentPayload,
            response: body,
            testcaseRef: {
              number: tc.Number,
              SubClassId: tc.SubClassId,
              resultItemId: tc.resultItemId ?? null,
              excelRow: tc.__rowNumber,
              fromRequestId: reqRow.Id,
              fromRequestNumber: reqRow.Number,
              isRootRow: isRoot,
            },
          });
        } catch (err) {
          tc.__flowStatus = "aborted_post_content";
          tc.__abortStage = "POST test-case/content";
          tc.__abortReason = err?.response?.data ?? err.message;
          testcaseCounts.aborted++;

          logRowAbort("Phase B", tc, "POST test-case/content", err, {
            requestRowNumber: reqRow.Number,
            assessmentRequestId,
            testcaseItemId,
            payloadSent: contentPayload,
          });
          aborted = true;
          break;
        }
        if (tc.__skipRemediate) {
          tc.__flowStatus = "skipped_content_only";
          tc.__abortStage = "content-only rule";
          tc.__abortReason = tc.__contentOnlyReason;
          testcaseCounts.skippedContentOnly++;

          log(
            "SKIP",
            "Testcase remediate skipped: content-only rule (content was still created)",
            {
              ...tcContext,
              testcaseContentId,
              contentOnlyReason: tc.__contentOnlyReason,
            },
          );
          continue;
        }

        const approach = mapApproach(tc.Description);

        dlog("approach mapping", {
          ...tcContext,
          testcaseContentId,
          rawRiskType: tc.Description ?? null,
          rawRiskTypeSource: "Description",
          mappedApproach: approach ?? null,
          willCallRemediate: !!approach,
        });

        log("INFO", "approach mapping", {
          phase: "B",
          requestExcelRow: reqRow.__rowNumber,
          requestId: reqRow.Id,
          requestNumber: reqRow.Number,
          testcaseExcelRow: tc.__rowNumber,
          testcaseNumber: tc.Number,
          subClassId: tc.SubClassId ?? null,
          assessmentRequestId,
          memberId,
          testcaseContentId,
          rawRiskType: tc.Description ?? null,
          rawRiskTypeSource: "Description",
          mappedApproach: approach ?? null,
          willCallRemediate: !!approach,
        });

        if (!approach) {
          tc.__flowStatus = "skipped_no_approach";
          tc.__abortStage = "map Description to approach";
          tc.__abortReason = `Description="${
            tc.Description ?? ""
          }" does not map to avoidance/mitigate/transfer/rejection/retention`;
          testcaseCounts.skippedNoApproach++;

          log(
            "SKIP",
            "Testcase remediate skipped: Description does not map to a valid approach (content was still created)",
            {
              ...tcContext,
              testcaseContentId,
              rawRiskType: tc.Description ?? null,
              rawRiskTypeSource: "Description",
            },
          );
          continue;
        }

        if (!memberId) {
          tc.__flowStatus = "aborted_missing_member_id";
          tc.__abortStage = "resolve memberId";
          tc.__abortReason =
            memberResolutionError?.message ??
            "memberId could not be resolved from RequesterEmail";
          testcaseCounts.aborted++;

          logRowAbort(
            "Phase B",
            tc,
            "resolve memberId",
            memberResolutionError ?? new Error("memberId missing"),
            {
              requestRowNumber: reqRow.Number,
              assessmentRequestId,
              testcaseContentId,
              requesterEmail: reqRow.RequesterEmail ?? null,
            },
          );
          aborted = true;
          break;
        }

        const remediatePayload = {
          testcaseContentId,
          reason: tc.ResultDescription ?? "",
          solution: buildRemediateSolution(tc),
          memberId,
          approach,
        };

        setIfNonEmpty(
          remediatePayload,
          "createdAt",
          toMMDDYYYY(reqRow.StartDate ?? tc.StartDate),
        );
        setIfNonEmpty(remediatePayload, "dueDate", toMMDDYYYY(tc.DoDateTime));
        tc.__remediatePayload = remediatePayload;

        log("INFO", "REMEDIATE PAYLOAD ABOUT TO BE SENT", {
          ...tcContext,
          payload: remediatePayload,
        });

        try {
          const { remediateId, body } = await postTestCaseRemediate(
            remediatePayload,
            tcContext,
          );

          tc.__remediateId = remediateId;
          tc.__remediateResponse = body;
          tc.__flowStatus = "success";
          testcaseCounts.succeeded++;
          if (remediateId) testcaseCounts.remediateCreated++;

          log("INFO", "Testcase remediation created", {
            ...tcContext,
            testcaseContentId,
            remediateId,
            approach,
          });

          const bucket = bucketFor(
            assessmentRequestId,
            sourceRootRow?.Number ?? null,
          );
          bucket.remediates.push({
            remediateId,
            testcaseContentId,
            payload: remediatePayload,
            response: body,
            testcaseRef: {
              number: tc.Number,
              SubClassId: tc.SubClassId,
              resultItemId: tc.resultItemId ?? null,
              excelRow: tc.__rowNumber,
              fromRequestId: reqRow.Id,
              fromRequestNumber: reqRow.Number,
              isRootRow: isRoot,
            },
          });
        } catch (err) {
          tc.__flowStatus = "aborted_post_remediate";
          tc.__abortStage = "POST test-case/remediate/data-migration";
          tc.__abortReason = err?.response?.data ?? err.message;
          testcaseCounts.aborted++;

          logRowAbort(
            "Phase B",
            tc,
            "POST test-case/remediate/data-migration",
            err,
            {
              requestRowNumber: reqRow.Number,
              assessmentRequestId,
              testcaseContentId,
              memberId,
              approach,
            },
          );
          aborted = true;
          break;
        }
      }

      reqRow.__flowStatus = aborted ? "aborted" : "success";
      if (aborted) {
        reqRow.__abortStage = "testcase loop";
        reqRow.__abortReason =
          "At least one testcase failed; remaining testcases for this request row were skipped";
      }

      statusCounts[reqRow.__flowStatus] =
        (statusCounts[reqRow.__flowStatus] || 0) + 1;
      done++;

      if (done % CONFIG.PROGRESS_EVERY === 0 || done === requestRows.length) {
        log("INFO", "Phase B progress", {
          done,
          total: requestRows.length,
          percent: requestRows.length
            ? Math.round((done / requestRows.length) * 100)
            : 100,
          statusCounts: { ...statusCounts },
          testcaseCounts: { ...testcaseCounts },
        });
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(CONFIG.API_CONCURRENCY, Math.max(queue.length, 1)) },
      worker,
    ),
  );

  log("INFO", "Phase B completed", {
    totalRequestRows: requestRows.length,
    requestStatusCounts: statusCounts,
    testcaseCounts,
  });

  return {
    processed: requestRows,
    requestBucket,
    statusCounts,
    testcaseCounts,
  };
}

// ---------------------------------------------------------------------------
// 17. MAIN
// ---------------------------------------------------------------------------
(async () => {
  const startedAt = Date.now();

  logSection("Migration run started", {
    runId: RUN_ID,
    workbook: path.resolve(CONFIG.EXCEL_FILE),
    logFile: LOG_FILE,
    debugLogFile: DEBUG_LOG_FILE,
    userBaseUrl: CONFIG.USER_BASE_URL,
    approachEnum: REMEDIATE_APPROACH,
    contentCriticalityEnum: CONTENT_CRITICALITY,
    sheets: {
      requests: CONFIG.SHEET_REQUESTS,
      testcases: CONFIG.SHEET_TESTCASES,
      resultImages: CONFIG.SHEET_RESULT_IMAGES,
    },
    attachmentPrefix: CONFIG.ATTACHMENT_URL_PREFIX,
    runtime: {
      maxCols: CONFIG.MAX_COLS,
      apiConcurrency: CONFIG.API_CONCURRENCY,
      maxRetries: CONFIG.MAX_RETRIES,
      retryBaseMs: CONFIG.RETRY_BASE_MS,
      maxRowsScan: CONFIG.MAX_ROWS_SCAN,
      maxHeaderScan: CONFIG.MAX_HEADER_SCAN,
      debugExcel: CONFIG.DEBUG_EXCEL,
      authProbe: CONFIG.RUN_AUTH_PROBE,
      logLevel: MIN_LEVEL,
    },
    tokenConfiguration: {
      USER_TOKEN: TOKENS.USER.value ? "configured" : "MISSING",
      ADMIN_TOKEN: TOKENS.ADMIN.value ? "configured" : "MISSING",
    },
    endpointTokenMap: TOKEN_BY_ENDPOINT,
  });

  try {
    if (!TOKENS.USER.value || !TOKENS.ADMIN.value) {
      throw new Error(
        "Set both USER_TOKEN and ADMIN_TOKEN environment variables before running the migration.",
      );
    }

    if (CONFIG.RUN_AUTH_PROBE) {
      await probeTokens();
    }

    const {
      requestRows,
      testcaseRows,
      skippedTestcases,
      resultImagesByResultItemId,
    } = await loadWorkbookData(CONFIG.EXCEL_FILE);

    log("INFO", "Workbook data ready", {
      requestRows: requestRows.length,
      testcaseRows: testcaseRows.length,
      skippedTestcases: skippedTestcases.length,
      resultImagesResultItemIds: resultImagesByResultItemId?.size ?? 0,
    });

    if (requestRows.length === 0) {
      log(
        "WARN",
        "No request rows found; migration stopped without API processing",
      );
      return;
    }

    await fetchAssessmentIdsForAllRoots(requestRows);

    const { requestBucket, statusCounts, testcaseCounts } =
      await processAllRequests(
        requestRows,
        testcaseRows,
        resultImagesByResultItemId,
      );

    logSection("Final summary");

    let totalContents = 0;
    let totalRemediates = 0;

    for (const [assessmentRequestId, bucket] of requestBucket.entries()) {
      totalContents += bucket.contents.length;
      totalRemediates += bucket.remediates.length;

      log("INFO", "Assessment migration bucket", {
        assessmentRequestId,
        rootNumber: bucket.rootNumber,
        contents: bucket.contents.length,
        remediates: bucket.remediates.length,
      });
    }

    const phaseA = requestRows.filter((row) =>
      isRootAuditParentId(row.AuditParentId),
    );
    const phaseAOk = phaseA.filter((row) => row.__phaseAStatus === "ok").length;
    const phaseANotFound = phaseA.filter(
      (row) => row.__phaseAStatus === "not_found",
    ).length;
    const phaseAFailed = phaseA.length - phaseAOk - phaseANotFound;

    const flowCounts = requestRows.reduce((acc, row) => {
      const key = row.__flowStatus ?? "not_processed";
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    log("INFO", "Migration totals", {
      rootRows: phaseA.length,
      phaseASucceeded: phaseAOk,
      phaseANotFound,
      phaseAFailed,
      requestRows: requestRows.length,
      requestRowStatuses: flowCounts,
      phaseBStatusCounts: statusCounts,
      testcaseCounts,
      assessmentBuckets: requestBucket.size,
      contentRecordsCreated: totalContents,
      remediationRecordsCreated: totalRemediates,
      skippedTestcases: skippedTestcases.length,
      resultImagesResultItemIds: resultImagesByResultItemId?.size ?? 0,
      attachmentPrefix: CONFIG.ATTACHMENT_URL_PREFIX,
      elapsedMs: Date.now() - startedAt,
    });

    log("INFO", "Created record IDs summary", {
      buckets: [...requestBucket.entries()].map(
        ([assessmentRequestId, bucket]) => ({
          assessmentRequestId,
          rootNumber: bucket.rootNumber,
          contentIds: bucket.contents.map((item) => item.testcaseContentId),
          remediateIds: bucket.remediates.map((item) => item.remediateId),
        }),
      ),
    });

    const hasErrors =
      phaseAFailed > 0 ||
      (flowCounts.aborted ?? 0) > 0 ||
      (flowCounts.aborted_no_assessment_id ?? 0) > 0;

    logSection("Migration run finished", {
      outcome: hasErrors ? "finished_with_errors" : "finished",
      elapsedMs: Date.now() - startedAt,
      elapsedSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
    });
  } catch (err) {
    log("ERROR", "Fatal migration error", {
      error: errorDetails(err),
      stack: err?.stack,
      elapsedMs: Date.now() - startedAt,
    });
    process.exitCode = 1;
  } finally {
    logStream.end();
    debugLogStream.end();
  }
})();
