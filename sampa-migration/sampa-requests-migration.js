// =========== Create Group ===========
// find asset   ----> DONE
// find asset type   ----> DONE
// find applicants   ----> DONE
// find superior    ----> DONE

// =========== Create Group Membership ===========
// get group id   ----> DONE
// get users data and lead data   ----> DONE

// =========== Create Request ===========
// find environment  ----> DONE
// find asset  ----> DONE
// find assessment types   ----> DONE
// add legacyId to request   ----> DONE
// fix state in request and layer   ----> DONE
// save high,low,... in layers   ----> DONE
// read the states of requests and layers and convert to my states   ----> DONE
// get supervisor and auditors with idp and create assessment-team for layer ----> DONE
// create comment for request ----> DONE

// ************** API for Assessment Team
// add - sam;     ----> DONE
// add - supervisor;     ----> DONE
// add - auditors;    ----> DONE
// api call ( write duplicate service for migration ) - SAM;    ----> DONE
// api call ( write duplicate service for migration ) - supervisor;    ----> DONE
// api call ( write duplicate service for migration ) - auditors;    ----> DONE

//=================================================================
//=================================================================

const ExcelJS = require("exceljs");
const axios = require("axios");
const fs = require("fs/promises");
const https = require("https");
const path = require("path");

const INPUT_FILE = path.join(__dirname, "test.xlsx");

const CHUNK_SIZE = 100;
const VERBOSE_LOGS = true;

/* =========================================================
 * Migration Log Directory
 * ========================================================= */

const ERROR_DIRECTORY = path.join(__dirname, "sampa-migration-errors");

/* =========================================================
 * Migration Log Files
 * ========================================================= */

const ASSET_ERROR_FILE = path.join(ERROR_DIRECTORY, "asset-errors.txt");

const EMPLOYEE_ERROR_FILE = path.join(ERROR_DIRECTORY, "employee-errors.txt");

const PENTESTER_ERROR_FILE = path.join(ERROR_DIRECTORY, "pentester-errors.txt");

const USER_ERROR_FILE = path.join(ERROR_DIRECTORY, "user-errors.txt");

const ERROR_FILE = path.join(ERROR_DIRECTORY, "errors.txt");

const MIGRATION_ERROR_FILE = path.join(ERROR_DIRECTORY, "migration-errors.txt");

const SKIPPED_REQUEST_FILE = path.join(
  ERROR_DIRECTORY,
  "skipped-request-errors.txt",
);

const ASSESSMENT_TYPE_ERROR_FILE = path.join(
  ERROR_DIRECTORY,
  "assessment-type-errors.txt",
);

const ENVIRONMENT_ERROR_FILE = path.join(
  ERROR_DIRECTORY,
  "environment-errors.txt",
);

const ASSESSMENT_ERROR_FILE = path.join(
  ERROR_DIRECTORY,
  "assessment-errors.txt",
);

const ASSESSMENT_TEAM_MEMBER_ERROR_FILE = path.join(
  ERROR_DIRECTORY,
  "assessment-team-member-error.txt",
);

const ASSESSMENT_TEAM_SUPERVISOR_ERROR_FILE = path.join(
  ERROR_DIRECTORY,
  "assessment-team-supervisor-error.txt",
);

const ASSESSMENT_TEAM_SAM_MEMBER_ERROR_FILE = path.join(
  ERROR_DIRECTORY,
  "assessment-team-sam-error.txt",
);

const REQUEST_COMMENT_ERROR_FILE = path.join(
  ERROR_DIRECTORY,
  "request-comment-error.txt",
);

const ASSESSMENT_LAYER_SAM_ERROR_FILE = path.join(
  ERROR_DIRECTORY,
  "sam-error.txt",
);

const ASSESSMENT_LAYER_SUPERVISOR_ERROR_FILE = path.join(
  ERROR_DIRECTORY,
  "supervisor-error.txt",
);

const ASSESSMENT_LAYER_AUDITOR_ERROR_FILE = path.join(
  ERROR_DIRECTORY,
  "auditor-errors.txt",
);

const ADMIN_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkY2VlODQ0Yy1mMjFhLTQxMzgtYTMzNi0xYTkxNTliNTg1Y2YiLCJpYXQiOjE3OTY0NjE2MTcsImV4cCI6MTc5NjU0ODAxN30.gHZNWgBAntLhGJInKtOyDVJF6HzPuT0VOfo6kskBtY0";
const USER_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwYWZiNjhiYi05ZDNhLTQ0ZmItOGY0Ni03YTExNGJiZjkzNWYiLCJpYXQiOjE3OTYzODQwODAsImV4cCI6MTc5NjQ3MDQ4MH0.ifA2DkLfCnTX5gGW7RZyyNAXDLtR-mWLc_utRGOz5Yg";

const ASSET_BASE_URL = `https://asset-api-development.secuscope.iranet.net/asset-management/api/v1/admin/asset`;

const SAMPA_BASE_URL = `https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/admin/asset`;

const IDP_EMPLOYEE_BASE_URL = `https://idp-api-development.secuscope.iranet.net/idp/api/v1/auth/get-all-employees`;

const USER_BASE_URL =
  "https://idp-api-development.secuscope.iranet.net/idp/api/v1/admin/users/data-migration";

const SAMPA_GROUPING_URL =
  "https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/group/data-migration";

const ASSESSMENT_TYPE_BASE_URL =
  "https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/admin/assessment-type";

const ENVIRONMENT_BASE_URL =
  "https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/admin/environment";

const ASSESSMENT_BASE_URL =
  "https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/assessment/new-request/data-migration";

const REQUEST_COMMENT_BASE_URL =
  "https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/request-comment/data-migration";

const ASSESSMENT_LAYER_ADD_SAM_BASE_URL =
  "https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/assessment-layer/add-sam/data-migration";

const ASSESSMENT_LAYER_ADD_SUPERVISOR_BASE_URL =
  "https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/assessment-layer/add-supervisor/data-migration";

const ASSESSMENT_LAYER_ADD_AUDITOR_BASE_URL =
  "https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/assessment-layer/add-auditors/data-migration";

const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
});

const COLORS = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  white: "\x1b[37m",
  gray: "\x1b[90m",
  bgRed: "\x1b[41m",
  bgGreen: "\x1b[42m",
  bgYellow: "\x1b[43m",
  bgBlue: "\x1b[44m",
};

/* =========================================================
 * Log Symbols
 * ========================================================= */
const SYMBOLS = {
  info: "›",
  success: "✓",
  warning: "⚠",
  error: "✗",
  start: "▶",
  stop: "■",
  row: "│",
  arrow: "→",
  bullet: "•",
};

/* =========================================================
 * Logging Helpers
 * ========================================================= */

function colorize(color, value) {
  return `${color}${value}${COLORS.reset}`;
}

function safeJson(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function normalizeLogValue(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const result = typeof value === "object" ? safeJson(value) : String(value);
  return result.replace(/\r?\n/g, "\\n").replace(/\r/g, "\\r");
}

function buildContext(context = {}) {
  return Object.entries(context)
    .map(([key, value]) => {
      const normalizedValue = normalizeLogValue(value);

      if (normalizedValue === null) {
        return null;
      }

      return `${key}=${normalizedValue}`;
    })
    .filter(Boolean)
    .join(" | ");
}

function getTimestamp() {
  return new Date().toISOString().replace("T", " ").replace("Z", "");
}

function formatPlainLog(level, scope, message, context = {}) {
  const contextText = buildContext(context);
  return [getTimestamp(), level, scope, message, contextText]
    .filter(Boolean)
    .join(" | ");
}

/* ---------------------------------------------------------
 * Console Logs
 * --------------------------------------------------------- */

function logInfo(scope, message, context = {}) {
  if (!VERBOSE_LOGS) {
    return;
  }

  const contextText = buildContext(context);
  console.log(
    [
      colorize(COLORS.gray, getTimestamp()),
      colorize(COLORS.cyan, `${SYMBOLS.info} ${scope}`),
      message,
      contextText ? colorize(COLORS.gray, contextText) : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
}

function logSuccess(scope, message, context = {}) {
  const contextText = buildContext(context);
  console.log(
    [
      colorize(COLORS.green, `${SYMBOLS.success} ${scope}`),
      colorize(COLORS.green, message),
      contextText ? colorize(COLORS.gray, contextText) : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
}

function logWarn(scope, message, context = {}) {
  const contextText = buildContext(context);
  console.warn(
    [
      colorize(COLORS.yellow, `${SYMBOLS.warning} ${scope}`),
      colorize(COLORS.yellow, message),
      contextText ? colorize(COLORS.gray, contextText) : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
}

function logError(scope, message, context = {}) {
  const contextText = buildContext(context);
  console.error(
    [
      colorize(COLORS.red, `${SYMBOLS.error} ${scope}`),
      colorize(COLORS.red, message),
      contextText ? colorize(COLORS.gray, contextText) : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
}

/* =========================================================
 * Visual Sections
 * ========================================================= */

function printSection(title, color = COLORS.blue) {
  const line = "═".repeat(70);

  console.log("");
  console.log(colorize(color, line));
  console.log(colorize(COLORS.bold + color, `  ${title}`));
  console.log(colorize(color, line));
}

function printSubSection(title, color = COLORS.cyan) {
  console.log("");
  console.log(
    colorize(
      color,
      `── ${title} ${"─".repeat(Math.max(5, 55 - title.length))}`,
    ),
  );
}

function printMigrationStart() {
  console.log("");
  console.log(
    colorize(
      COLORS.bold + COLORS.blue,
      "╔══════════════════════════════════════════════════════════════════════╗",
    ),
  );
  console.log(
    colorize(
      COLORS.bold + COLORS.blue,
      "║                    DATA MIGRATION STARTED                            ║",
    ),
  );
  console.log(
    colorize(
      COLORS.bold + COLORS.blue,
      "╚══════════════════════════════════════════════════════════════════════╝",
    ),
  );
  console.log("");
}

function printMigrationEnd(summary) {
  console.log("");
  console.log(
    colorize(
      COLORS.bold + COLORS.green,
      "╔══════════════════════════════════════════════════════════════════════╗",
    ),
  );
  console.log(
    colorize(
      COLORS.bold + COLORS.green,
      "║                    MIGRATION COMPLETED                               ║",
    ),
  );
  console.log(
    colorize(
      COLORS.bold + COLORS.green,
      "╚══════════════════════════════════════════════════════════════════════╝",
    ),
  );

  console.log("");
  console.log(colorize(COLORS.bold, "  Migration Summary"));
  console.log(
    `  ${colorize(COLORS.gray, "•")} Processed rows       : ${colorize(COLORS.cyan, summary.processedRows)}`,
  );
  console.log(
    `  ${colorize(COLORS.gray, "•")} Skipped requests     : ${colorize(COLORS.yellow, summary.skippedRequests)}`,
  );
  console.log(
    `  ${colorize(COLORS.gray, "•")} Created groups       : ${colorize(COLORS.green, summary.createdGroups)}`,
  );
  console.log(
    `  ${colorize(COLORS.gray, "•")} Failed groups        : ${colorize(COLORS.red, summary.failedGroups)}`,
  );
  console.log(
    `  ${colorize(COLORS.gray, "•")} Prepared assessments : ${colorize(COLORS.green, summary.createdAssessments)}`,
  );
  console.log(
    `  ${colorize(COLORS.gray, "•")} Failed assessments   : ${colorize(COLORS.red, summary.failedAssessments)}`,
  );
  console.log("");
}

/* =========================================================
 * File Logging
 * ========================================================= */
async function appendLog(file, message) {
  await fs.mkdir(path.dirname(file), {
    recursive: true,
  });

  await fs.appendFile(file, `${message}\n`, "utf8");
}

async function writeErrorLog(
  file,
  scope,
  code,
  message,
  context = {},
  details = null,
) {
  const logLine = formatPlainLog("ERROR", scope, message, {
    code,
    ...context,
  });

  let finalLine = logLine;

  if (details !== null && details !== undefined) {
    finalLine += ` | details=${safeJson(details)}`;
  }

  await appendLog(file, finalLine);
  logError(scope, message, {
    code,
    ...context,
  });
}

async function clearLogFiles() {
  // Ensure the migration error directory exists.
  await fs.mkdir(ERROR_DIRECTORY, {
    recursive: true,
  });

  const files = [
    ASSET_ERROR_FILE,
    EMPLOYEE_ERROR_FILE,
    PENTESTER_ERROR_FILE,
    USER_ERROR_FILE,
    ERROR_FILE,
    MIGRATION_ERROR_FILE,
    SKIPPED_REQUEST_FILE,
    ASSESSMENT_TYPE_ERROR_FILE,
    ENVIRONMENT_ERROR_FILE,
    ASSESSMENT_ERROR_FILE,
    ASSESSMENT_TEAM_MEMBER_ERROR_FILE,
    ASSESSMENT_TEAM_SUPERVISOR_ERROR_FILE,
    ASSESSMENT_TEAM_SAM_MEMBER_ERROR_FILE,
    REQUEST_COMMENT_ERROR_FILE,
    ASSESSMENT_LAYER_SAM_ERROR_FILE,
    ASSESSMENT_LAYER_SUPERVISOR_ERROR_FILE,
    ASSESSMENT_LAYER_AUDITOR_ERROR_FILE,
  ];

  await Promise.all(files.map((file) => fs.writeFile(file, "", "utf8")));

  logSuccess("LOG_FILES", "Migration log files initialized", {
    directory: ERROR_DIRECTORY,
    count: files.length,
  });
}
/* =========================================================
 * Axios Error Helper
 * ========================================================= */

function getAxiosErrorDetails(error) {
  return {
    message: error?.message ?? "Unknown error",
    status: error?.response?.status ?? null,
    response: error?.response?.data ?? null,
  };
}

/* =========================================================
 * Excel Helpers
 * ========================================================= */

function getStreamingRowValue(rowValues, columnNumber) {
  if (!columnNumber) {
    return null;
  }

  return rowValues[columnNumber] ?? null;
}

function createColumnMap(headerValues) {
  const map = {};

  for (
    let columnNumber = 1;
    columnNumber < headerValues.length;
    columnNumber++
  ) {
    const value = headerValues[columnNumber];
    const header = String(value ?? "").trim();
    if (header) {
      map[header] = columnNumber;
    }
  }

  return map;
}

function getExcelValue(rowValues, columnMap, columnName) {
  return getStreamingRowValue(rowValues, columnMap[columnName]);
}

function validateRequiredColumns(columnMap) {
  const requiredColumns = [
    "Id",
    "AuditParentId",
    "SystemId",
    "SystemName",
    "RequesterEmail",
    "SystemCategory",
    "RequestTypeAbr",
    "ProccessBrifDescription",
    "RequestState",
    "PentestState",
  ];

  const missingColumns = requiredColumns.filter((column) => !columnMap[column]);

  if (missingColumns.length > 0) {
    throw new Error(
      `Missing required Excel columns: ${missingColumns.join(", ")}`,
    );
  }
}

/* =========================================================
 * Numeric Excel Helper
 * ========================================================= */

function toNumberOrZero(value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return 0;
  }

  const number = Number(value);
  return Number.isNaN(number) ? 0 : number;
}

/* =========================================================
 * String Excel Helper
 * ========================================================= */
function toSafeStringOrEmpty(value) {
  if (value === null || value === undefined) {
    return "";
  }

  const raw = String(value).trim();
  if (!raw) {
    return "";
  }

  if (raw.toUpperCase() === "NULL") {
    return "";
  }

  return raw;
}

/* =========================================================
 * Date Helpers
 * ========================================================= */

function excelSerialToDate(serial) {
  const EXCEL_EPOCH_OFFSET_DAYS = 25569;
  const MS_PER_DAY = 24 * 60 * 60 * 1000;

  const utcMs = (Number(serial) - EXCEL_EPOCH_OFFSET_DAYS) * MS_PER_DAY;

  return new Date(utcMs);
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

function formatDateAsMmDdYyyy(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return null;
  }

  const month = pad2(date.getUTCMonth() + 1);
  const day = pad2(date.getUTCDate());
  const year = date.getUTCFullYear();

  return `${month}/${day}/${year}`;
}

function toApiDate(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (value instanceof Date) {
    return formatDateAsMmDdYyyy(value);
  }

  const raw = String(value).trim();
  if (!raw) {
    return null;
  }

  const mmDdYyyyMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mmDdYyyyMatch) {
    const [, m, d, y] = mmDdYyyyMatch;
    return `${pad2(m)}/${pad2(d)}/${y}`;
  }

  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    const numeric = Number(raw);

    if (numeric > 0 && numeric < 100000) {
      const date = excelSerialToDate(numeric);
      const formatted = formatDateAsMmDdYyyy(date);

      if (formatted) {
        return formatted;
      }
    }
  }

  const parsed = new Date(raw);

  if (!Number.isNaN(parsed.getTime())) {
    return formatDateAsMmDdYyyy(parsed);
  }

  return null;
}

/* =========================================================
 * Request State Helper
 * ========================================================= */

function resolveRequestState(requestState) {
  const normalizedState = String(requestState ?? "").trim();

  if (normalizedState === "Darkhast") {
    return {
      action: "CREATE",
      requestState: "Draft",
    };
  }

  if (normalizedState === "EndOfTest") {
    return {
      action: "CREATE",
      requestState: "closed",
    };
  }

  if (
    normalizedState === "RejectAmniat" ||
    normalizedState === "RejectReqRaees" ||
    normalizedState === "TaeedRaees"
  ) {
    return {
      action: "SKIP",
      requestState: null,
    };
  }

  if (normalizedState === "TaeedAmniat") {
    return {
      action: "CREATE",
      requestState: "accepted",
    };
  }

  return {
    action: "CREATE",
    requestState: undefined,
  };
}

/* =========================================================
 * Pentest State Helper
 * ========================================================= */

function resolvePentestState(pentestState) {
  const normalizedState = String(pentestState ?? "").trim();

  const layerStateMap = {
    AppResultByBoss: "layerAssessmentReviewBySAMDone",
    AppResultByManager: "layerAssessmentReviewBySAM",
    AppResultBySupervisor: "layerAssessmentCompleted",
    EndOfTest: "layerClosure",
    WaitforAppReqByBoss: "groupReady",
    WaitforAppReqBySupervisor: "groupReady",
    WaitforTester: "onboarding",
  };

  if (
    normalizedState === "" ||
    normalizedState.toUpperCase() === "NULL" ||
    normalizedState === "RejectAmniat"
  ) {
    return {
      action: "SKIP",
      layerState: null,
      reason: "EMPTY_OR_REJECTED_PENTEST_STATE",
    };
  }

  const layerState = layerStateMap[normalizedState];
  if (layerState) {
    return {
      action: "CREATE",
      layerState,
    };
  }

  return {
    action: "SKIP",
    layerState: null,
    reason: "UNKNOWN_PENTEST_STATE",
  };
}

/* =========================================================
 * Assessment Team Members / Supervisors Helper
 * ========================================================= */

function buildAssessmentTeamMembers(rawUsers) {
  if (rawUsers === null || rawUsers === undefined) {
    return [];
  }

  const raw = String(rawUsers).trim();

  if (!raw) {
    return [];
  }

  if (raw.toUpperCase() === "NULL") {
    return [];
  }

  const parts = raw
    .split("+")
    .map((part) => String(part).trim())
    .filter((part) => part.length > 0)
    .filter((part) => part.toUpperCase() !== "NULL");

  return parts.map((part) => part.toLowerCase());
}

/* =========================================================
 * ManagerPCode Helper
 * ========================================================= */

function buildAssessmentSAMMemberPersonnelCodes(managerPCode) {
  if (managerPCode === null || managerPCode === undefined) {
    return [];
  }

  const raw = String(managerPCode).trim();
  if (!raw) {
    return [];
  }

  const upper = raw.toUpperCase();
  if (upper === "NULL" || upper === "0") {
    return [];
  }

  return [raw];
}

/* =========================================================
 * AD Username Normalizer
 * ========================================================= */

function normalizeAdUsername(adUsername) {
  if (adUsername === null || adUsername === undefined) {
    return null;
  }

  const raw = String(adUsername).trim();
  if (!raw) {
    return null;
  }

  const stripped = raw.replace(/^iranet[\\/]/i, "").trim();
  if (!stripped) {
    return null;
  }

  return stripped.toLowerCase();
}

/* =========================================================
 * Trace Context
 * ========================================================= */

function createRowContext(item, rowNumber) {
  return {
    row: rowNumber,
    rowId: item.id,
    systemName: item.systemName,
    systemId: item.systemId,
    requestType: item.requestTypeAbr,
    requesterEmail: item.requesterEmail,
  };
}

/* =========================================================
 * User Helpers
 * ========================================================= */

function extractUsernameFromEmail(email) {
  if (!email) {
    return null;
  }

  const normalizedEmail = String(email).trim();
  if (!normalizedEmail.includes("@")) {
    return normalizedEmail;
  }

  return normalizedEmail.split("@")[0];
}

function toFullAdUsername(username) {
  if (!username) {
    return null;
  }

  const normalizedUsername = String(username).trim();
  if (!normalizedUsername) {
    return null;
  }

  if (normalizedUsername.includes("\\") || normalizedUsername.includes("/")) {
    return normalizedUsername;
  }

  return `iranet\\${normalizedUsername}`;
}

/* =========================================================
 * Response Helpers
 * ========================================================= */

function extractGroupId(response) {
  return (
    response?.data?.group?.id ??
    response?.group?.id ??
    response?.data?.id ??
    response?.id ??
    null
  );
}

function extractFirstId(response) {
  return (
    response?.data?.data?.[0]?.id ??
    response?.data?.data?.data?.[0]?.id ??
    response?.data?.[0]?.id ??
    response?.data?.id ??
    response?.data?.data?.id ??
    response?.id ??
    null
  );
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

function extractIdpEmployeeEntityFromResponse(response) {
  return (
    response?.data?.data?.[0] ??
    response?.data?.data?.data?.[0] ??
    response?.data?.[0] ??
    response?.data?.users?.[0] ??
    response?.data?.data?.users?.[0] ??
    response?.data?.employees?.[0] ??
    response?.data?.data?.employees?.[0] ??
    response?.data ??
    null
  );
}

function extractAdUsernameFromEmployeeEntity(employee) {
  if (!employee || typeof employee !== "object") {
    return null;
  }

  return (
    employee.ADUserName ??
    employee.adUserName ??
    employee.adUsername ??
    employee.AdUserName ??
    employee.Username ??
    employee.username ??
    employee.userName ??
    employee.UserName ??
    null
  );
}

/* =========================================================
 * Assessment Result Helpers
 * ========================================================= */

function extractAssessmentRequestId(assessmentResult) {
  if (!assessmentResult || typeof assessmentResult !== "object") {
    return null;
  }

  return (
    assessmentResult?.assessmentRequest?.id ??
    assessmentResult?.data?.assessmentRequest?.id ??
    assessmentResult?.id ??
    null
  );
}

function extractAssessmentLayerIds(assessmentResult) {
  if (!assessmentResult || typeof assessmentResult !== "object") {
    return [];
  }

  const rawLayers =
    assessmentResult?.assessmentLayers ??
    assessmentResult?.data?.assessmentLayers ??
    assessmentResult?.layers ??
    assessmentResult?.data?.layers ??
    null;

  if (!rawLayers) {
    return [];
  }

  const list = Array.isArray(rawLayers) ? rawLayers : [rawLayers];

  return list
    .map((layer) => (layer && typeof layer === "object" ? layer.id : layer))
    .filter((id) => id !== null && id !== undefined && String(id).trim() !== "")
    .map((id) => String(id));
}

/* =========================================================
 * Asset API
 * ========================================================= */

async function fetchAsset(externalRefId, traceContext = {}) {
  const context = {
    ...traceContext,
    externalRefId,
  };

  logInfo("ASSET", "Searching asset", context);

  try {
    const response = await axios.get(ASSET_BASE_URL, {
      params: {
        skip: 0,
        take: 10,
        externalRefId,
      },
      headers: {
        accept: "application/json",
        Cookie: `admin_access_token=${ADMIN_TOKEN}`,
      },
      httpsAgent,
    });

    const asset = response?.data?.data?.data?.[0] ?? null;

    if (!asset) {
      await writeErrorLog(
        ASSET_ERROR_FILE,
        "ASSET",
        "ASSET_NOT_FOUND",
        "Asset was not found",
        context,
      );

      return null;
    }

    const assetReferenceId = asset?.asset?.referenceId ?? null;
    const assetTypeId =
      asset?.asset?.assetTypeId ??
      asset?.assetTypeVersion?.assetTypeId ??
      asset?.assetTypeVersion?.assetType?.id ??
      null;

    if (!assetReferenceId || !assetTypeId) {
      await writeErrorLog(
        ASSET_ERROR_FILE,
        "ASSET",
        "ASSET_INVALID",
        "Asset was found but required data is missing",
        {
          ...context,
          assetReferenceId,
          assetTypeId,
        },
      );

      return null;
    }

    logSuccess("ASSET", "Asset resolved", {
      ...context,
      assetReferenceId,
      assetTypeId,
    });

    return asset;
  } catch (error) {
    await writeErrorLog(
      ASSET_ERROR_FILE,
      "ASSET",
      "ASSET_API_ERROR",
      "Asset API request failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * User API
 * ========================================================= */

async function fetchUser(username, traceContext = {}) {
  const context = {
    ...traceContext,
    username,
  };

  logInfo("REQUESTER", "Searching requester", context);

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

    const user = extractUserEntityFromResponse(response);
    if (!user) {
      await writeErrorLog(
        EMPLOYEE_ERROR_FILE,
        "REQUESTER",
        "REQUESTER_NOT_FOUND",
        "Requester was not found",
        context,
      );

      return null;
    }

    logSuccess("REQUESTER", "Requester resolved", {
      ...context,
      userId: user?.id,
      resolvedUsername: user?.username ?? user?.userName ?? username,
    });

    return user;
  } catch (error) {
    await writeErrorLog(
      USER_ERROR_FILE,
      "REQUESTER",
      "USER_API_ERROR",
      "Requester API request failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * Shared user lookup by username
 * ========================================================= */

async function fetchUserIdByUsername(
  username,
  errorFile,
  scope,
  traceContext = {},
) {
  const context = {
    ...traceContext,
    username,
  };

  logInfo(scope, "Searching user", context);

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

    const user = extractUserEntityFromResponse(response);

    if (!user) {
      await writeErrorLog(
        errorFile,
        scope,
        "USER_NOT_FOUND",
        "User was not found",
        context,
      );

      return null;
    }

    const userId = user?.id ?? null;

    if (!userId) {
      await writeErrorLog(
        errorFile,
        scope,
        "USER_ID_NOT_FOUND",
        "User was resolved but id could not be extracted",
        context,
        {
          response: response?.data ?? null,
        },
      );

      return null;
    }

    logSuccess(scope, "User resolved", {
      ...context,
      userId,
      resolvedUsername: user?.username ?? user?.userName ?? username,
    });

    return userId;
  } catch (error) {
    await writeErrorLog(
      errorFile,
      scope,
      "USER_API_ERROR",
      "User API request failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * IDP Employee API (by PersonnelCode)
 * ========================================================= */

async function fetchEmployeeEntityByPersonnelCode(
  personnelCode,
  traceContext = {},
) {
  const context = {
    ...traceContext,
    personnelCode,
  };

  logInfo("IDP_SAM_MEMBER", "Searching employee by personnel code", context);

  try {
    const response = await axios.get(IDP_EMPLOYEE_BASE_URL, {
      params: {
        PersonnelCode: personnelCode,
      },
      headers: {
        accept: "application/json",
        Cookie: `access_token=${USER_TOKEN}`,
      },
      httpsAgent,
    });

    const employee = extractIdpEmployeeEntityFromResponse(response);
    if (!employee) {
      await writeErrorLog(
        ASSESSMENT_TEAM_SAM_MEMBER_ERROR_FILE,
        "IDP_SAM_MEMBER",
        "EMPLOYEE_NOT_FOUND",
        "Employee was not found by personnel code",
        context,
        {
          response: response?.data ?? null,
        },
      );

      return null;
    }

    return employee;
  } catch (error) {
    await writeErrorLog(
      ASSESSMENT_TEAM_SAM_MEMBER_ERROR_FILE,
      "IDP_SAM_MEMBER",
      "EMPLOYEE_API_ERROR",
      "IDP employee API request failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * IDP Employee API (by AD username)
 * ========================================================= */

async function fetchEmployeeIdByAdUsername(adUsername, traceContext = {}) {
  return fetchUserIdByUsername(
    adUsername,
    ASSESSMENT_TEAM_MEMBER_ERROR_FILE,
    "IDP_EMPLOYEE",
    traceContext,
  );
}

/* =========================================================
 * Request Comment API (data migration)
 * ========================================================= */

async function createRequestComment(
  { requestId, supervisorId, comment },
  traceContext = {},
) {
  const context = {
    ...traceContext,
    requestId,
    supervisorId,
    comment,
  };

  logInfo("REQUEST_COMMENT", "Creating request comment", context);

  try {
    const response = await axios.post(
      REQUEST_COMMENT_BASE_URL,
      {
        requestId,
        supervisorId,
        comment,
      },
      {
        headers: {
          accept: "application/json",
          "Content-Type": "application/json",
          Cookie: `access_token=${USER_TOKEN}`,
        },
        httpsAgent,
      },
    );

    logSuccess("REQUEST_COMMENT", "Request comment created", {
      ...context,
      status: response?.status,
    });

    return response.data;
  } catch (error) {
    await writeErrorLog(
      REQUEST_COMMENT_ERROR_FILE,
      "REQUEST_COMMENT",
      "REQUEST_COMMENT_CREATE_ERROR",
      "Request comment creation failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * Assessment Layer Add SAM API (data migration)
 * ========================================================= */

async function addSAMToAssessmentLayers(payload, traceContext = {}) {
  const context = {
    ...traceContext,
    layerCount: Array.isArray(payload?.dataList) ? payload.dataList.length : 0,
    dataList: payload?.dataList,
  };

  logInfo("ASSESSMENT_LAYER_SAM", "Adding SAM to assessment layers", context);

  try {
    const response = await axios.patch(
      ASSESSMENT_LAYER_ADD_SAM_BASE_URL,
      payload,
      {
        headers: {
          accept: "application/json",
          "Content-Type": "application/json",
          Cookie: `access_token=${USER_TOKEN}`,
        },
        httpsAgent,
      },
    );

    logSuccess("ASSESSMENT_LAYER_SAM", "SAM added to assessment layers", {
      ...context,
      status: response?.status,
    });

    return response.data;
  } catch (error) {
    await writeErrorLog(
      ASSESSMENT_LAYER_SAM_ERROR_FILE,
      "ASSESSMENT_LAYER_SAM",
      "ASSESSMENT_LAYER_ADD_SAM_ERROR",
      "Adding SAM to assessment layers failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * Assessment Layer Add Supervisor API (data migration)
 * ========================================================= */

async function addSupervisorsToAssessmentLayers(payload, traceContext = {}) {
  const context = {
    ...traceContext,
    layerCount: Array.isArray(payload?.dataList) ? payload.dataList.length : 0,
    dataList: payload?.dataList,
  };

  logInfo(
    "ASSESSMENT_LAYER_SUPERVISOR",
    "Adding supervisors to assessment layers",
    context,
  );

  try {
    const response = await axios.patch(
      ASSESSMENT_LAYER_ADD_SUPERVISOR_BASE_URL,
      payload,
      {
        headers: {
          accept: "application/json",
          "Content-Type": "application/json",
          Cookie: `access_token=${USER_TOKEN}`,
        },

        httpsAgent,
      },
    );

    logSuccess(
      "ASSESSMENT_LAYER_SUPERVISOR",
      "Supervisors added to assessment layers",
      {
        ...context,
        status: response?.status,
      },
    );

    return response.data;
  } catch (error) {
    await writeErrorLog(
      ASSESSMENT_LAYER_SUPERVISOR_ERROR_FILE,
      "ASSESSMENT_LAYER_SUPERVISOR",
      "ASSESSMENT_LAYER_ADD_SUPERVISOR_ERROR",
      "Adding supervisors to assessment layers failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * Assessment Layer Add Auditors API (data migration)
 * ========================================================= */

async function addAuditorsToAssessmentLayers(payload, traceContext = {}) {
  const context = {
    ...traceContext,
    layerCount: Array.isArray(payload?.dataList) ? payload.dataList.length : 0,
    dataList: payload?.dataList,
  };

  logInfo(
    "ASSESSMENT_LAYER_AUDITOR",
    "Adding auditors to assessment layers",
    context,
  );

  try {
    const response = await axios.patch(
      ASSESSMENT_LAYER_ADD_AUDITOR_BASE_URL,
      payload,
      {
        headers: {
          accept: "application/json",
          "Content-Type": "application/json",
          Cookie: `access_token=${USER_TOKEN}`,
        },
        httpsAgent,
      },
    );

    logSuccess(
      "ASSESSMENT_LAYER_AUDITOR",
      "Auditors added to assessment layers",
      {
        ...context,
        status: response?.status,
      },
    );

    return response.data;
  } catch (error) {
    await writeErrorLog(
      ASSESSMENT_LAYER_AUDITOR_ERROR_FILE,
      "ASSESSMENT_LAYER_AUDITOR",
      "ASSESSMENT_LAYER_ADD_AUDITOR_ERROR",
      "Adding auditors to assessment layers failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * Group API
 * ========================================================= */

async function createGroup(payload, traceContext = {}) {
  const context = {
    ...traceContext,
    assetReferenceId: payload?.assetReferenceId,
    assetTypeId: payload?.assetTypeId,
    applicant: payload?.applicants?.[0],
    superiorId: payload?.superiorId,
  };

  logInfo("GROUP", "Creating grouping", context);

  try {
    const response = await axios.post(SAMPA_GROUPING_URL, payload, {
      headers: {
        accept: "application/json",
        "Content-Type": "application/json",
        Cookie: `admin_access_token=${ADMIN_TOKEN}`,
      },
      httpsAgent,
    });

    logSuccess("GROUP", "Grouping created", {
      ...context,
      status: response?.status,
    });

    return response.data;
  } catch (error) {
    await writeErrorLog(
      MIGRATION_ERROR_FILE,
      "GROUP",
      "GROUP_CREATE_ERROR",
      "Grouping creation failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * Assessment Type API
 * ========================================================= */

async function fetchAssessmentTypeByName(
  assessmentTypeDesc,
  traceContext = {},
) {
  const context = {
    ...traceContext,
    assessmentType: assessmentTypeDesc,
  };

  logInfo("ASSESSMENT_TYPE", "Searching assessment type", context);

  try {
    const response = await axios.get(ASSESSMENT_TYPE_BASE_URL, {
      params: {
        skip: 0,
        take: 10,
        description: assessmentTypeDesc,
      },
      headers: {
        accept: "application/json",
        Cookie: `admin_access_token=${ADMIN_TOKEN}`,
      },
      httpsAgent,
    });

    const assessmentTypeId = extractFirstId(response);
    if (!assessmentTypeId) {
      await writeErrorLog(
        ASSESSMENT_TYPE_ERROR_FILE,
        "ASSESSMENT_TYPE",
        "ASSESSMENT_TYPE_NOT_FOUND",
        "Assessment type was not found",
        context,
      );

      return null;
    }

    logSuccess("ASSESSMENT_TYPE", "Assessment type resolved", {
      ...context,
      assessmentTypeId,
    });

    return assessmentTypeId;
  } catch (error) {
    await writeErrorLog(
      ASSESSMENT_TYPE_ERROR_FILE,
      "ASSESSMENT_TYPE",
      "ASSESSMENT_TYPE_API_ERROR",
      "Assessment type API request failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * Environment API
 * ========================================================= */

async function fetchEnvironmentId(requestTypeAbr, traceContext = {}) {
  const context = {
    ...traceContext,
    requestType: requestTypeAbr,
  };

  let environmentName = null;

  if (requestTypeAbr === "PenTest") {
    environmentName = "Development";
  } else if (requestTypeAbr === "Operation") {
    environmentName = "Operation";
  } else if (requestTypeAbr === "Audit") {
    logInfo(
      "ENVIRONMENT",
      "Audit request does not require environment",
      context,
    );

    return null;
  } else {
    await writeErrorLog(
      ENVIRONMENT_ERROR_FILE,
      "ENVIRONMENT",
      "UNKNOWN_REQUEST_TYPE",
      "Unknown request type; environment cannot be resolved",
      context,
    );

    return null;
  }

  const environmentContext = {
    ...context,
    environmentName,
  };

  logInfo("ENVIRONMENT", "Searching environment", environmentContext);

  try {
    const response = await axios.get(ENVIRONMENT_BASE_URL, {
      params: {
        skip: 0,
        take: 10,
        name: environmentName,
      },

      headers: {
        accept: "application/json",
        Cookie: `admin_access_token=${ADMIN_TOKEN}`,
      },

      httpsAgent,
    });

    const environmentId = extractFirstId(response);

    if (!environmentId) {
      await writeErrorLog(
        ENVIRONMENT_ERROR_FILE,
        "ENVIRONMENT",
        "ENVIRONMENT_NOT_FOUND",
        "Environment was not found",
        environmentContext,
      );

      return null;
    }

    logSuccess("ENVIRONMENT", "Environment resolved", {
      ...environmentContext,
      environmentId,
    });

    return environmentId;
  } catch (error) {
    await writeErrorLog(
      ENVIRONMENT_ERROR_FILE,
      "ENVIRONMENT",
      "ENVIRONMENT_API_ERROR",
      "Environment API request failed",
      environmentContext,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * Assessment
 * ========================================================= */

async function createAssessment(payload, traceContext = {}) {
  const context = {
    ...traceContext,
    requestNumber: payload?.requestNumber,
    assetReferenceId: payload?.assetReferenceId,
    legacyId: payload?.legacyId,
    groupId: payload?.groupId,
    assessmentTypeIds: payload?.assessmentTypeIds?.join(","),
    environmentId: payload?.environmentId,
    type: payload?.type,
    requestState: payload?.requestState,
    layerState: payload?.layerState,
    critical: payload?.criticalVulnerabilitiesCount,
    high: payload?.highVulnerabilitiesCount,
    medium: payload?.mediumVulnerabilitiesCount,
    low: payload?.lowVulnerabilitiesCount,
    iterationCount: payload?.iterationCount,
    createdAt: payload?.createdAt,
    info: payload?.info,
  };

  logInfo("ASSESSMENT", "Creating assessment", context);

  try {
    const response = await axios.post(ASSESSMENT_BASE_URL, payload, {
      headers: {
        accept: "application/json",
        "Content-Type": "application/json",
        Cookie: `access_token=${USER_TOKEN}`,
      },

      httpsAgent,
    });

    logSuccess("ASSESSMENT", "Assessment created", {
      ...context,
      status: response?.status,
    });

    return response.data;
  } catch (error) {
    await writeErrorLog(
      ASSESSMENT_ERROR_FILE,
      "ASSESSMENT",
      "ASSESSMENT_CREATE_ERROR",
      "Assessment creation failed",
      context,
      getAxiosErrorDetails(error),
    );

    return null;
  }
}

/* =========================================================
 * Build Excel Item
 * ========================================================= */

function buildItem(rowValues, columnMap) {
  return {
    id: getExcelValue(rowValues, columnMap, "Id"),
    years: getExcelValue(rowValues, columnMap, "Years"),
    auditParentId: getExcelValue(rowValues, columnMap, "AuditParentId"),
    systemId: getExcelValue(rowValues, columnMap, "SystemId"),
    systemName: getExcelValue(rowValues, columnMap, "SystemName"),
    number: getExcelValue(rowValues, columnMap, "Number"),
    requesterEmail: getExcelValue(rowValues, columnMap, "RequesterEmail"),
    personCode: getExcelValue(rowValues, columnMap, "PersonCode"),
    requesterName: getExcelValue(rowValues, columnMap, "RequesterName"),
    requesterGroup: getExcelValue(rowValues, columnMap, "RequesterGroup"),
    critical: getExcelValue(rowValues, columnMap, "Critical"),
    high: getExcelValue(rowValues, columnMap, "High"),
    medium: getExcelValue(rowValues, columnMap, "Medium"),
    low: getExcelValue(rowValues, columnMap, "Low"),
    allTestItemsCount: getExcelValue(rowValues, columnMap, "AllTestItemsCount"),
    pentestId: getExcelValue(rowValues, columnMap, "PentestId"),
    requestType: getExcelValue(rowValues, columnMap, "RequestType"),
    requestTypeAbr: getExcelValue(rowValues, columnMap, "RequestTypeAbr"),
    categoryAbbr: getExcelValue(rowValues, columnMap, "CategoryAbbr"),
    systemCategory: getExcelValue(rowValues, columnMap, "SystemCategory"),
    systemType: getExcelValue(rowValues, columnMap, "SystemType"),
    systemTypeId: getExcelValue(rowValues, columnMap, "SystemTypeId"),

    /* =====================================================
     * Request State
     * ===================================================== */
    requestStateId: getExcelValue(rowValues, columnMap, "RequestStateId"),
    requestState: getExcelValue(rowValues, columnMap, "RequestState"),

    /* =====================================================
     * Pentest State
     * ===================================================== */
    pentestStateId: getExcelValue(rowValues, columnMap, "PentestStateId"),
    pentestStateDescription: getExcelValue(
      rowValues,
      columnMap,
      "PentestStateDescription",
    ),
    pentestState: getExcelValue(rowValues, columnMap, "PentestState"),
    pentestSubStateId: getExcelValue(rowValues, columnMap, "PentestSubStateId"),
    pentestSubstateDescription: getExcelValue(
      rowValues,
      columnMap,
      "PentestSubstateDescription",
    ),
    requesterGroupKey: getExcelValue(rowValues, columnMap, "RequesterGroupKey"),
    requestSendDate: getExcelValue(rowValues, columnMap, "RequestSendDate"),
    bossRequestSendDate: getExcelValue(
      rowValues,
      columnMap,
      "BossRequestSendDate",
    ),
    finalReportSendDate: getExcelValue(
      rowValues,
      columnMap,
      "FinalReportSendDate",
    ),
    sendReportToBossDate: getExcelValue(
      rowValues,
      columnMap,
      "SendReportToBossDate",
    ),
    requesterMoavenatKey: getExcelValue(
      rowValues,
      columnMap,
      "RequesterMoavenatKey",
    ),
    supervisorId: getExcelValue(rowValues, columnMap, "SupervisorId"),
    supervisorName: getExcelValue(rowValues, columnMap, "SupervisorName"),
    supervisorPersonalCode: getExcelValue(
      rowValues,
      columnMap,
      "SupervisorPersonalCode",
    ),
    supervisorUserName: getExcelValue(
      rowValues,
      columnMap,
      "SupervisorUserName",
    ),
    pentesters: getExcelValue(rowValues, columnMap, "Pentesters"),
    pentestersPCode: getExcelValue(rowValues, columnMap, "PentestersPCode"),
    requesterMoavenat: getExcelValue(rowValues, columnMap, "RequesterMoavenat"),
    supervisorResultApproveDate: getExcelValue(
      rowValues,
      columnMap,
      "SupervisorResultApproveDate",
    ),
    managerRequestRecieveDate: getExcelValue(
      rowValues,
      columnMap,
      "ManagerRequestRecieveDate",
    ),
    managerResultRecieveDate: getExcelValue(
      rowValues,
      columnMap,
      "ManagerResultRecieveDate",
    ),
    managerResultApproveDate: getExcelValue(
      rowValues,
      columnMap,
      "ManagerResultApproveDate",
    ),
    moaven: getExcelValue(rowValues, columnMap, "Moaven"),
    moavenPCode: getExcelValue(rowValues, columnMap, "MoavenPCode"),
    manager: getExcelValue(rowValues, columnMap, "Manager"),
    managerPCode: getExcelValue(rowValues, columnMap, "ManagerPCode"),
    proccessBrifDescription: getExcelValue(
      rowValues,
      columnMap,
      "ProccessBrifDescription",
    ),
  };
}

/* =========================================================
 * Process One Row
 * ========================================================= */

async function processRow(item, rowNumber, summary) {
  const rowContext = createRowContext(item, rowNumber);
  summary.processedRows++;
  printSubSection(`ROW ${rowNumber} → ${item.systemName ?? "Unknown System"}`);

  logInfo("ROW", "Processing", rowContext);

  /* -------------------------------------------------------
   * Request State
   * ------------------------------------------------------- */

  const requestStateResult = resolveRequestState(item.requestState);

  if (requestStateResult.action === "SKIP") {
    summary.skippedRequests++;
    await writeErrorLog(
      SKIPPED_REQUEST_FILE,
      "ROW",
      "SKIPPED_REQUEST_STATE",
      "Request skipped because of request state",
      {
        ...rowContext,
        requestState: item.requestState,
      },
    );

    return;
  }

  const requestState = requestStateResult.requestState;

  logInfo("ROW", "Request state resolved", {
    ...rowContext,
    requestStateFromExcel: item.requestState,
    requestState,
  });

  /* -------------------------------------------------------
   * Pentest State
   * ------------------------------------------------------- */

  const pentestStateResult = resolvePentestState(item.pentestState);

  if (pentestStateResult.action === "SKIP") {
    summary.skippedRequests++;

    await writeErrorLog(
      SKIPPED_REQUEST_FILE,
      "ROW",
      pentestStateResult.reason === "UNKNOWN_PENTEST_STATE"
        ? "SKIPPED_UNKNOWN_PENTEST_STATE"
        : "SKIPPED_PENTEST_STATE",
      "Request skipped because PentestState cannot be mapped to layerState",
      {
        ...rowContext,
        pentestState: item.pentestState,
      },
    );

    return;
  }

  const layerState = pentestStateResult.layerState;

  logInfo("ROW", "Pentest state resolved", {
    ...rowContext,
    pentestStateFromExcel: item.pentestState,
    layerState,
  });

  /* -------------------------------------------------------
   * Skip child requests
   * ------------------------------------------------------- */

  if (Number(item.auditParentId) !== 0) {
    summary.skippedRequests++;

    await writeErrorLog(
      SKIPPED_REQUEST_FILE,
      "ROW",
      "SKIPPED_CHILD_REQUEST",
      "Request skipped because AuditParentId is not zero",
      {
        ...rowContext,
        auditParentId: item.auditParentId,
      },
    );

    return;
  }

  /* -------------------------------------------------------
   * Asset
   * ------------------------------------------------------- */

  const externalRefId = `${item.systemName}@${item.systemId}`;
  const asset = await fetchAsset(externalRefId, rowContext);
  const assetReferenceId = asset?.asset?.referenceId ?? null;

  const assetTypeId =
    asset?.asset?.assetTypeId ??
    asset?.assetTypeVersion?.assetTypeId ??
    asset?.assetTypeVersion?.assetType?.id ??
    null;

  const assetTitle = asset?.asset?.name ?? item.systemName;

  if (!asset || !assetReferenceId || !assetTypeId) {
    logWarn("ROW", "Stopped: asset data incomplete", {
      ...rowContext,
      assetReferenceId,
      assetTypeId,
    });

    return;
  }

  /* -------------------------------------------------------
   * Requester
   * ------------------------------------------------------- */

  const requesterUsername = extractUsernameFromEmail(item.requesterEmail);
  if (!requesterUsername) {
    await writeErrorLog(
      EMPLOYEE_ERROR_FILE,
      "REQUESTER",
      "REQUESTER_USERNAME_INVALID",
      "Requester username could not be extracted from email",
      rowContext,
    );

    return;
  }

  const requesterFullUsername = toFullAdUsername(requesterUsername);
  if (!requesterFullUsername) {
    await writeErrorLog(
      EMPLOYEE_ERROR_FILE,
      "REQUESTER",
      "REQUESTER_USERNAME_INVALID",
      "Requester AD username could not be created",
      {
        ...rowContext,
        requesterUsername,
      },
    );

    return;
  }

  const requester = await fetchUser(requesterUsername, rowContext);
  if (!requester) {
    return;
  }

  /* -------------------------------------------------------
   * Group
   * ------------------------------------------------------- */

  const groupPayload = {
    assetReferenceId,
    assetTitle,
    assetTypeId,
    applicants: [requesterFullUsername],
    baseline: "1",
    bindingType: "asset-based",
    superiorId: requester.id,
  };

  const groupResponse = await createGroup(groupPayload, {
    ...rowContext,
    assetReferenceId,
    assetTypeId,
  });

  if (!groupResponse) {
    summary.failedGroups++;
    return;
  }

  const groupId = extractGroupId(groupResponse);
  if (!groupId) {
    summary.failedGroups++;
    await writeErrorLog(
      MIGRATION_ERROR_FILE,
      "GROUP",
      "GROUP_ID_NOT_FOUND",
      "Grouping was created but group ID could not be extracted",
      {
        ...rowContext,
        assetReferenceId,
        assetTypeId,
      },
    );

    return;
  }

  summary.createdGroups++;
  logSuccess("GROUP", "Group resolved", {
    ...rowContext,
    groupId,
    assetReferenceId,
  });

  /* -------------------------------------------------------
   * Assessment Type
   * ------------------------------------------------------- */

  const assessmentTypeId = await fetchAssessmentTypeByName(
    item.systemCategory,
    {
      ...rowContext,
      groupId,
    },
  );

  if (!assessmentTypeId) {
    await writeErrorLog(
      ASSESSMENT_ERROR_FILE,
      "ASSESSMENT",
      "ASSESSMENT_TYPE_ID_NOT_FOUND",
      "Assessment cannot be created because assessment type ID is missing",
      {
        ...rowContext,
        groupId,
        systemCategory: item.systemCategory,
      },
    );

    summary.failedAssessments++;
    return;
  }

  /* -------------------------------------------------------
   * Environment
   * ------------------------------------------------------- */

  const requestType = String(item.requestTypeAbr ?? "").trim();
  const environmentId = await fetchEnvironmentId(requestType, {
    ...rowContext,
    groupId,
    assessmentTypeId,
  });

  if (!environmentId) {
    await writeErrorLog(
      ASSESSMENT_ERROR_FILE,
      "ASSESSMENT",
      "ENVIRONMENT_ID_NOT_FOUND",
      "Assessment cannot be created because environment ID is missing",
      {
        ...rowContext,
        groupId,
        assessmentTypeId,
        requestType,
      },
    );

    summary.failedAssessments++;
    return;
  }

  /* -------------------------------------------------------
   * Assessment DTO
   * ------------------------------------------------------- */

  const createdAt = toApiDate(item.requestSendDate);

  if (item.requestSendDate && !createdAt) {
    logWarn("ASSESSMENT", "createdAt could not be parsed", {
      ...rowContext,
      requestSendDate: item.requestSendDate,
    });
  }

  const safeInfo = toSafeStringOrEmpty(item.proccessBrifDescription);

  if (
    item.proccessBrifDescription !== null &&
    item.proccessBrifDescription !== undefined &&
    String(item.proccessBrifDescription).trim() !== "" &&
    String(item.proccessBrifDescription).trim().toUpperCase() === "NULL"
  ) {
    logInfo("ASSESSMENT", "info was NULL and normalized to empty string", {
      ...rowContext,
      infoSource: item.proccessBrifDescription,
      infoNormalized: safeInfo,
    });
  }

  const assessmentPayload = {
    requestNumber:
      item.number !== null && item.number !== undefined
        ? String(item.number)
        : undefined,
    assetReferenceId: String(assetReferenceId),
    environmentId: String(environmentId),
    legacyId: String(item.id),
    groupId: String(groupId),
    type: "submitted",
    info: safeInfo,
    assetToAuditBaseline: "1",
    assessmentTypeIds: [String(assessmentTypeId)],
    criticalVulnerabilitiesCount: toNumberOrZero(item.critical),
    highVulnerabilitiesCount: toNumberOrZero(item.high),
    mediumVulnerabilitiesCount: toNumberOrZero(item.medium),
    lowVulnerabilitiesCount: toNumberOrZero(item.low),
    iterationCount: 1,
    createdAt,
    requestState,
    layerState,
  };

  /* -------------------------------------------------------
   * Validate Assessment DTO
   * ------------------------------------------------------- */

  const missingAssessmentFields = [];

  if (!assessmentPayload.requestNumber) {
    missingAssessmentFields.push("requestNumber");
  }

  if (!assessmentPayload.assetReferenceId) {
    missingAssessmentFields.push("assetReferenceId");
  }

  if (!assessmentPayload.environmentId) {
    missingAssessmentFields.push("environmentId");
  }

  if (!assessmentPayload.legacyId) {
    missingAssessmentFields.push("legacyId");
  }

  if (!assessmentPayload.groupId) {
    missingAssessmentFields.push("groupId");
  }

  if (!assessmentPayload.type) {
    missingAssessmentFields.push("type");
  }

  if (!assessmentPayload.assetToAuditBaseline) {
    missingAssessmentFields.push("assetToAuditBaseline");
  }

  if (
    !Array.isArray(assessmentPayload.assessmentTypeIds) ||
    assessmentPayload.assessmentTypeIds.length === 0
  ) {
    missingAssessmentFields.push("assessmentTypeIds");
  }

  if (
    assessmentPayload.iterationCount === undefined ||
    assessmentPayload.iterationCount === null
  ) {
    missingAssessmentFields.push("iterationCount");
  }

  if (missingAssessmentFields.length > 0) {
    await writeErrorLog(
      ASSESSMENT_ERROR_FILE,
      "ASSESSMENT",
      "ASSESSMENT_PAYLOAD_INVALID",
      "Assessment payload is missing required fields",
      {
        ...rowContext,
        groupId,
        assetReferenceId,
        assessmentTypeId,
        environmentId,
        requestType,
        requestState,
        layerState,
        missingFields: missingAssessmentFields.join(","),
      },
    );

    summary.failedAssessments++;
    return;
  }

  /* -------------------------------------------------------
   * Assessment Payload Log
   * ------------------------------------------------------- */

  logInfo("ASSESSMENT", "Assessment payload prepared", {
    ...rowContext,
    groupId,
    requestNumber: assessmentPayload.requestNumber,
    assetReferenceId,
    environmentId,
    legacyId: assessmentPayload.legacyId,
    assessmentTypeId,
    requestState: assessmentPayload.requestState,
    layerState: assessmentPayload.layerState,
    critical: assessmentPayload.criticalVulnerabilitiesCount,
    high: assessmentPayload.highVulnerabilitiesCount,
    medium: assessmentPayload.mediumVulnerabilitiesCount,
    low: assessmentPayload.lowVulnerabilitiesCount,
    iterationCount: assessmentPayload.iterationCount,
    createdAt: assessmentPayload.createdAt,
    createdAtSource: item.requestSendDate,
    infoSource: item.proccessBrifDescription,
    infoNormalized: assessmentPayload.info,
  });

  /* -------------------------------------------------------
   * Assessment Creation
   * ------------------------------------------------------- */

  const assessmentResult = await createAssessment(assessmentPayload, {
    ...rowContext,
    groupId,
  });

  if (!assessmentResult) {
    summary.failedAssessments++;
    await writeErrorLog(
      ASSESSMENT_ERROR_FILE,
      "ASSESSMENT",
      "ASSESSMENT_CREATE_ERROR",
      "Assessment creation failed",
      {
        ...rowContext,
        groupId,
        assetReferenceId,
        assessmentTypeId,
        environmentId,
        requestState,
        layerState,
      },
    );

    return;
  }

  summary.createdAssessments++;

  /* -------------------------------------------------------
   * Assessment Request Id + Layer Ids
   * ------------------------------------------------------- */

  const assessmentRequestId = extractAssessmentRequestId(assessmentResult);
  if (!assessmentRequestId) {
    await writeErrorLog(
      REQUEST_COMMENT_ERROR_FILE,
      "REQUEST_COMMENT",
      "ASSESSMENT_REQUEST_ID_NOT_FOUND",
      "Assessment was created but assessmentRequest.id could not be extracted",
      {
        ...rowContext,
        groupId,
      },
      {
        assessmentResult,
      },
    );
  } else {
    logInfo("ASSESSMENT", "Assessment request id resolved", {
      ...rowContext,
      groupId,
      assessmentRequestId,
    });
  }

  const assessmentLayerIds = extractAssessmentLayerIds(assessmentResult);
  if (assessmentLayerIds.length === 0) {
    await writeErrorLog(
      ASSESSMENT_LAYER_SAM_ERROR_FILE,
      "ASSESSMENT_LAYER_SAM",
      "ASSESSMENT_LAYER_IDS_NOT_FOUND",
      "Assessment was created but no assessment layer ids could be extracted",
      {
        ...rowContext,
        groupId,
      },
      {
        assessmentResult,
      },
    );
  } else {
    logInfo("ASSESSMENT_LAYER_SAM", "Assessment layer ids resolved", {
      ...rowContext,
      groupId,
      assessmentLayerIds,
      assessmentLayerIdsCount: assessmentLayerIds.length,
    });
  }

  /* -------------------------------------------------------
   * Assessment Team Members
   * ------------------------------------------------------- */

  const assessmentTeamMembers = buildAssessmentTeamMembers(
    item.pentestersPCode,
  );

  console.log(
    "======================================== [TEAM-DEBUG] PENTESTERS",
    {
      rowNumber,
      rowId: item.id,
      groupId,
      rawPentestersPCode: item.pentestersPCode,
      rawPentesters: item.pentesters,
      parsedAssessmentTeamMembers: assessmentTeamMembers,
      parsedCount: assessmentTeamMembers.length,
    },
  );

  logInfo("ASSESSMENT_TEAM", "Assessment team members parsed", {
    ...rowContext,
    groupId,
    pentestersPCodeFromExcel: item.pentestersPCode,
    assessmentTeamMembers,
    assessmentTeamMembersCount: assessmentTeamMembers.length,
  });

  /* -------------------------------------------------------
   * Assessment Team Member Ids
   * ------------------------------------------------------- */

  const assessmentTeamMemberIds = [];
  for (const username of assessmentTeamMembers) {
    // [TEAM-DEBUG] auditor lookup attempt
    console.log("==============================[TEAM-DEBUG] AUDITOR-LOOKUP", {
      rowNumber,
      rowId: item.id,
      groupId,
      usernameSent: username,
    });

    const userId = await fetchUserIdByUsername(
      username,
      ASSESSMENT_TEAM_MEMBER_ERROR_FILE,
      "IDP_EMPLOYEE",
      { ...rowContext, groupId },
    );

    // [TEAM-DEBUG] auditor lookup result
    console.log(
      "=============================[TEAM-DEBUG] AUDITOR-LOOKUP-RESULT",
      {
        rowNumber,
        groupId,
        usernameSent: username,
        resolvedUserId: userId,
        ok: Boolean(userId),
      },
    );

    if (userId) {
      assessmentTeamMemberIds.push(userId);
    }
  }

  // [TEAM-DEBUG] auditors summary
  console.log(
    "=================================[TEAM-DEBUG] AUDITORS-SUMMARY",
    {
      rowNumber,
      groupId,
      parsedCount: assessmentTeamMembers.length,
      resolvedCount: assessmentTeamMemberIds.length,
      resolvedIds: assessmentTeamMemberIds,
      missingUsernames: assessmentTeamMembers.filter(
        (u, i) => !assessmentTeamMemberIds[i] || false,
      ),
    },
  );

  logInfo(
    "=========================ASSESSMENT_TEAM",
    "Assessment team member ids resolved",
    {
      ...rowContext,
      groupId,
      assessmentTeamMembers,
      assessmentTeamMemberIds,
      assessmentTeamMemberIdsCount: assessmentTeamMemberIds.length,
    },
  );

  /* -------------------------------------------------------
   * Assessment Team Supervisor
   * ------------------------------------------------------- */

  const assessmentTeamSupervisors = buildAssessmentTeamMembers(
    item.supervisorUserName,
  );

  // [TEAM-DEBUG] Supervisor - raw vs parsed
  console.log("==================================[TEAM-DEBUG] SUPERVISOR", {
    rowNumber,
    rowId: item.id,
    groupId,
    rawSupervisorUserName: item.supervisorUserName,
    rawSupervisorName: item.supervisorName,
    rawSupervisorPersonalCode: item.supervisorPersonalCode,
    parsedAssessmentTeamSupervisors: assessmentTeamSupervisors,
    parsedCount: assessmentTeamSupervisors.length,
  });

  logInfo("ASSESSMENT_TEAM", "Assessment team supervisor parsed", {
    ...rowContext,
    groupId,
    supervisorUserNameFromExcel: item.supervisorUserName,
    assessmentTeamSupervisors,
    assessmentTeamSupervisorsCount: assessmentTeamSupervisors.length,
  });

  /* -------------------------------------------------------
   * Assessment Team Supervisor Ids
   * ------------------------------------------------------- */

  const assessmentTeamSupervisor = [];
  for (const username of assessmentTeamSupervisors) {
    console.log("============================[TEAM-DEBUG] SUPERVISOR-LOOKUP", {
      rowNumber,
      groupId,
      usernameSent: username,
    });

    const userId = await fetchUserIdByUsername(
      username,
      ASSESSMENT_TEAM_SUPERVISOR_ERROR_FILE,
      "IDP_SUPERVISOR",
      { ...rowContext, groupId },
    );

    console.log(
      "============================[TEAM-DEBUG] SUPERVISOR-LOOKUP-RESULT",
      {
        rowNumber,
        groupId,
        usernameSent: username,
        resolvedUserId: userId,
        ok: Boolean(userId),
      },
    );

    if (userId) {
      assessmentTeamSupervisor.push(userId);
    }
  }

  console.log("=============================[TEAM-DEBUG] SUPERVISOR-SUMMARY", {
    rowNumber,
    groupId,
    parsedCount: assessmentTeamSupervisors.length,
    resolvedCount: assessmentTeamSupervisor.length,
    resolvedIds: assessmentTeamSupervisor,
  });
  logInfo("ASSESSMENT_TEAM", "Assessment team supervisor ids resolved", {
    ...rowContext,
    groupId,
    assessmentTeamSupervisors,
    assessmentTeamSupervisor,
    assessmentTeamSupervisorCount: assessmentTeamSupervisor.length,
  });

  /* -------------------------------------------------------
   * Assessment Team SAM Member (ManagerPCode)
   * ------------------------------------------------------- */

  const managerPCodes = buildAssessmentSAMMemberPersonnelCodes(
    item.managerPCode,
  );

  // [TEAM-DEBUG] SAM - raw vs parsed
  console.log("=================================[TEAM-DEBUG] SAM", {
    rowNumber,
    rowId: item.id,
    groupId,
    rawManagerPCode: item.managerPCode,
    rawManager: item.manager,
    parsedManagerPCodes: managerPCodes,
    parsedCount: managerPCodes.length,
  });

  logInfo(
    "ASSESSMENT_TEAM",
    "Assessment team SAM member personnel codes parsed",
    {
      ...rowContext,
      groupId,
      managerPCodeFromExcel: item.managerPCode,
      managerPCodes,
      managerPCodesCount: managerPCodes.length,
    },
  );

  const assessmentTeamSAMMember = [];

  for (const personnelCode of managerPCodes) {
    console.log("[TEAM-DEBUG] SAM-STEP1-FETCH-EMPLOYEE", {
      rowNumber,
      groupId,
      personnelCode,
    });

    const employee = await fetchEmployeeEntityByPersonnelCode(personnelCode, {
      ...rowContext,
      groupId,
    });

    if (!employee) {
      console.log("[TEAM-DEBUG] SAM-STEP1-RESULT", {
        rowNumber,
        groupId,
        personnelCode,
        ok: false,
        reason: "EMPLOYEE_NOT_FOUND",
      });
      continue;
    }

    const rawAdUsername = extractAdUsernameFromEmployeeEntity(employee);

    console.log(
      "=============================[TEAM-DEBUG] SAM-STEP2-AD-USERNAME",
      {
        rowNumber,
        groupId,
        personnelCode,
        rawAdUsername,
        employeeId: employee?.id ?? null,
        employeeKeys:
          employee && typeof employee === "object"
            ? Object.keys(employee)
            : null,
      },
    );

    if (!rawAdUsername) {
      await writeErrorLog(
        ASSESSMENT_TEAM_SAM_MEMBER_ERROR_FILE,
        "IDP_SAM_MEMBER",
        "EMPLOYEE_AD_USERNAME_NOT_FOUND",
        "Employee was resolved but ADUserName could not be extracted",
        { ...rowContext, groupId, personnelCode },
        { employee },
      );
      continue;
    }

    const username = normalizeAdUsername(rawAdUsername);

    console.log(
      "=======================================[TEAM-DEBUG] SAM-STEP3-NORMALIZED-USERNAME",
      {
        rowNumber,
        groupId,
        personnelCode,
        rawAdUsername,
        normalizedUsername: username,
      },
    );

    if (!username) {
      await writeErrorLog(
        ASSESSMENT_TEAM_SAM_MEMBER_ERROR_FILE,
        "IDP_SAM_MEMBER",
        "EMPLOYEE_AD_USERNAME_INVALID",
        "Employee ADUserName is empty after normalization",
        { ...rowContext, groupId, personnelCode, rawAdUsername },
      );
      continue;
    }

    const userId = await fetchUserIdByUsername(
      username,
      ASSESSMENT_TEAM_SAM_MEMBER_ERROR_FILE,
      "IDP_SAM_MEMBER",
      { ...rowContext, groupId, personnelCode },
    );

    console.log(
      "===============================[TEAM-DEBUG] SAM-STEP4-USER-ID",
      {
        rowNumber,
        groupId,
        personnelCode,
        usernameSent: username,
        resolvedUserId: userId,
        ok: Boolean(userId),
      },
    );

    if (userId) {
      assessmentTeamSAMMember.push(userId);
    }
  }

  console.log("===========================[TEAM-DEBUG] SAM-SUMMARY", {
    rowNumber,
    groupId,
    parsedCount: managerPCodes.length,
    resolvedCount: assessmentTeamSAMMember.length,
    resolvedIds: assessmentTeamSAMMember,
  });

  logInfo("ASSESSMENT_TEAM", "Assessment team SAM member ids resolved", {
    ...rowContext,
    groupId,
    managerPCodes,
    assessmentTeamSAMMember,
    assessmentTeamSAMMemberCount: assessmentTeamSAMMember.length,
  });

  /* -------------------------------------------------------
   * Assessment Layer - Add SAM (data migration)
   * ------------------------------------------------------- */

  if (assessmentLayerIds.length > 0 && assessmentTeamSAMMember.length > 0) {
    const addSAMPayload = {
      dataList: assessmentLayerIds.map((layerId) => ({
        layerId,
        SAMIds: assessmentTeamSAMMember,
      })),
    };

    logInfo("ASSESSMENT_LAYER_SAM", "Add SAM payload prepared", {
      ...rowContext,
      groupId,
      layerIds: assessmentLayerIds,
      layerIdsCount: assessmentLayerIds.length,
      SAMIds: assessmentTeamSAMMember,
      SAMIdsCount: assessmentTeamSAMMember.length,
    });

    await addSAMToAssessmentLayers(addSAMPayload, {
      ...rowContext,
      groupId,
    });
  } else {
    const reason =
      assessmentLayerIds.length === 0 ? "NO_LAYER_IDS" : "NO_SAM_IDS";

    logInfo("ASSESSMENT_LAYER_SAM", "Skipping add-SAM call", {
      ...rowContext,
      groupId,
      reason,
      layerIdsCount: assessmentLayerIds.length,
      SAMIdsCount: assessmentTeamSAMMember.length,
    });
  }

  /* -------------------------------------------------------
   * Assessment Layer - Add Supervisor (data migration)
   * ------------------------------------------------------- */

  if (assessmentLayerIds.length > 0 && assessmentTeamSupervisor.length > 0) {
    const addSupervisorPayload = {
      dataList: assessmentLayerIds.map((layerId) => ({
        layerId,
        supervisorIds: assessmentTeamSupervisor,
      })),
    };

    logInfo("ASSESSMENT_LAYER_SUPERVISOR", "Add supervisor payload prepared", {
      ...rowContext,
      groupId,
      layerIds: assessmentLayerIds,
      layerIdsCount: assessmentLayerIds.length,
      supervisorIds: assessmentTeamSupervisor,
      supervisorIdsCount: assessmentTeamSupervisor.length,
    });

    await addSupervisorsToAssessmentLayers(addSupervisorPayload, {
      ...rowContext,
      groupId,
    });
  } else {
    const reason =
      assessmentLayerIds.length === 0 ? "NO_LAYER_IDS" : "NO_SUPERVISOR_IDS";

    logInfo("ASSESSMENT_LAYER_SUPERVISOR", "Skipping add-supervisor call", {
      ...rowContext,
      groupId,
      reason,
      layerIdsCount: assessmentLayerIds.length,
      supervisorIdsCount: assessmentTeamSupervisor.length,
    });
  }

  /* -------------------------------------------------------
   * Assessment Layer - Add Auditors (data migration)
   * ------------------------------------------------------- */

  const auditorLeadId = assessmentTeamSupervisor[0] ?? null;
  if (
    assessmentLayerIds.length > 0 &&
    auditorLeadId &&
    assessmentTeamMemberIds.length > 0
  ) {
    const addAuditorPayload = {
      dataList: assessmentLayerIds.map((layerId) => ({
        layerId,
        leadId: auditorLeadId,
        auditorIds: assessmentTeamMemberIds,
      })),
    };

    logInfo("ASSESSMENT_LAYER_AUDITOR", "Add auditor payload prepared", {
      ...rowContext,
      groupId,
      layerIds: assessmentLayerIds,
      layerIdsCount: assessmentLayerIds.length,
      leadId: auditorLeadId,
      auditorIds: assessmentTeamMemberIds,
      auditorIdsCount: assessmentTeamMemberIds.length,
    });

    await addAuditorsToAssessmentLayers(addAuditorPayload, {
      ...rowContext,
      groupId,
    });
  } else {
    let reason = null;

    if (assessmentLayerIds.length === 0) {
      reason = "NO_LAYER_IDS";
    } else if (!auditorLeadId) {
      reason = "NO_LEAD_ID";
    } else if (assessmentTeamMemberIds.length === 0) {
      reason = "NO_AUDITOR_IDS";
    }

    logInfo("ASSESSMENT_LAYER_AUDITOR", "Skipping add-auditor call", {
      ...rowContext,
      groupId,
      reason,
      layerIdsCount: assessmentLayerIds.length,
      leadId: auditorLeadId,
      auditorIdsCount: assessmentTeamMemberIds.length,
    });
  }

  /* -------------------------------------------------------
   * Request Comment (data migration)
   * ------------------------------------------------------- */

  const requestCommentPayload = {
    requestId: assessmentRequestId,
    supervisorId: assessmentTeamSupervisor[0] ?? null,
    comment: item.pentestStateDescription
      ? String(item.pentestStateDescription)
      : null,
  };

  logInfo("REQUEST_COMMENT", "Request comment payload prepared", {
    ...rowContext,
    groupId,
    requestId: requestCommentPayload.requestId,
    supervisorId: requestCommentPayload.supervisorId,
    comment: requestCommentPayload.comment,
  });

  const missingRequestCommentFields = [];

  if (!requestCommentPayload.requestId) {
    missingRequestCommentFields.push("requestId");
  }

  if (!requestCommentPayload.supervisorId) {
    missingRequestCommentFields.push("supervisorId");
  }

  if (
    requestCommentPayload.comment === null ||
    requestCommentPayload.comment === undefined ||
    String(requestCommentPayload.comment).trim() === ""
  ) {
    missingRequestCommentFields.push("comment");
  }

  if (missingRequestCommentFields.length > 0) {
    await writeErrorLog(
      REQUEST_COMMENT_ERROR_FILE,
      "REQUEST_COMMENT",
      "REQUEST_COMMENT_PAYLOAD_INVALID",
      "Request comment payload is missing required fields",
      {
        ...rowContext,
        groupId,
        requestId: requestCommentPayload.requestId,
        supervisorId: requestCommentPayload.supervisorId,
        comment: requestCommentPayload.comment,
        missingFields: missingRequestCommentFields.join(","),
      },
    );
  } else {
    await createRequestComment(requestCommentPayload, {
      ...rowContext,
      groupId,
    });
  }

  logSuccess("ROW", "Migration flow completed", {
    ...rowContext,
    groupId,
    requestNumber: assessmentPayload.requestNumber,
    assetReferenceId,
    assessmentTypeId,
    environmentId,
    requestState: assessmentPayload.requestState,
    layerState: assessmentPayload.layerState,
    critical: assessmentPayload.criticalVulnerabilitiesCount,
    high: assessmentPayload.highVulnerabilitiesCount,
    medium: assessmentPayload.mediumVulnerabilitiesCount,
    low: assessmentPayload.lowVulnerabilitiesCount,
    iterationCount: assessmentPayload.iterationCount,
    createdAt: assessmentPayload.createdAt,
    infoSource: item.proccessBrifDescription,
    infoNormalized: assessmentPayload.info,
    assessmentRequestId,
    assessmentLayerIds,
    assessmentLayerIdsCount: assessmentLayerIds.length,
    assessmentTeamMembers,
    assessmentTeamMembersCount: assessmentTeamMembers.length,
    assessmentTeamMemberIds,
    assessmentTeamMemberIdsCount: assessmentTeamMemberIds.length,
    assessmentTeamSupervisors,
    assessmentTeamSupervisorsCount: assessmentTeamSupervisors.length,
    assessmentTeamSupervisor,
    assessmentTeamSupervisorCount: assessmentTeamSupervisor.length,
    managerPCodes,
    managerPCodesCount: managerPCodes.length,
    assessmentTeamSAMMember,
    assessmentTeamSAMMemberCount: assessmentTeamSAMMember.length,
    auditorLeadId,
    requestCommentRequestId: requestCommentPayload.requestId,
    requestCommentSupervisorId: requestCommentPayload.supervisorId,
    requestComment: requestCommentPayload.comment,
  });
}

/* =========================================================
 * Process Chunk
 * ========================================================= */

async function processChunk(chunk, summary, chunkNumber) {
  printSection(`CHUNK ${chunkNumber}  •  ${chunk.length} ROWS`, COLORS.magenta);

  const firstRow = chunk[0]?.rowNumber;
  const lastRow = chunk[chunk.length - 1]?.rowNumber;

  logInfo("CHUNK", "Started", {
    chunk: chunkNumber,
    size: chunk.length,
    fromRow: firstRow,
    toRow: lastRow,
  });

  for (const entry of chunk) {
    await processRow(entry.item, entry.rowNumber, summary);
  }

  logSuccess("CHUNK", "Completed", {
    chunk: chunkNumber,
    size: chunk.length,
    fromRow: firstRow,
    toRow: lastRow,
  });
}

/* =========================================================
 * Main
 * ========================================================= */

async function main() {
  const startedAt = Date.now();

  await clearLogFiles();
  printMigrationStart();
  printSection("CONFIGURATION", COLORS.blue);

  logInfo("CONFIG", "Input file", {
    file: INPUT_FILE,
  });

  logInfo("CONFIG", "Chunk size", {
    chunkSize: CHUNK_SIZE,
  });

  logInfo("CONFIG", "Processing mode", {
    mode: "streaming + sequential chunks",
  });

  printSection("OPENING EXCEL STREAM", COLORS.cyan);

  const workbookReader = new ExcelJS.stream.xlsx.WorkbookReader(INPUT_FILE, {
    entries: "emit",
    sharedStrings: "cache",
    hyperlinks: "ignore",
    worksheets: "emit",
  });

  const summary = {
    processedRows: 0,
    skippedRequests: 0,
    createdGroups: 0,
    failedGroups: 0,
    createdAssessments: 0,
    failedAssessments: 0,
  };

  let worksheetFound = false;
  let chunk = [];
  let chunkNumber = 0;

  for await (const worksheetReader of workbookReader) {
    worksheetFound = true;
    printSection(`WORKSHEET: ${worksheetReader.name}`, COLORS.cyan);

    let headerValues = null;
    let columnMap = null;
    let rowNumber = 0;

    for await (const row of worksheetReader) {
      rowNumber = row.number;

      if (rowNumber === 1) {
        headerValues = row.values;
        columnMap = createColumnMap(headerValues);
        validateRequiredColumns(columnMap);
        logSuccess("EXCEL", "Header validated", {
          worksheet: worksheetReader.name,
          columns: Object.keys(columnMap).length,
        });

        continue;
      }

      const item = buildItem(row.values, columnMap);
      chunk.push({
        rowNumber,
        item,
      });

      if (chunk.length >= CHUNK_SIZE) {
        chunkNumber++;
        await processChunk(chunk, summary, chunkNumber);
        chunk = [];
        await new Promise((resolve) => setImmediate(resolve));
      }
    }

    if (chunk.length > 0) {
      chunkNumber++;
      await processChunk(chunk, summary, chunkNumber);
      chunk = [];
    }
  }

  if (!worksheetFound) {
    throw new Error("No worksheet found in Excel file");
  }

  const durationSeconds = (Date.now() - startedAt) / 1000;
  printMigrationEnd(summary);
  printSection("PERFORMANCE", COLORS.blue);
  logSuccess("PERFORMANCE", "Migration runtime", {
    seconds: durationSeconds.toFixed(2),
    minutes: (durationSeconds / 60).toFixed(2),
    chunks: chunkNumber,
  });
}

/* =========================================================
 * Application Entry Point
 * ========================================================= */

main().catch(async (error) => {
  await writeErrorLog(
    ERROR_FILE,
    "MIGRATION",
    "FATAL_ERROR",
    "Migration terminated unexpectedly",
    {},
    getAxiosErrorDetails(error),
  );

  console.error("");

  console.error(
    colorize(
      COLORS.bgRed + COLORS.white + COLORS.bold,
      " FATAL MIGRATION ERROR ",
    ),
  );

  console.error(
    colorize(COLORS.red, error?.stack ?? error?.message ?? String(error)),
  );

  process.exitCode = 1;
});
