const ExcelJS = require("exceljs");
const https = require("https");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");
const axios = require("axios");

// ---------------------------------------------------------------------------
// 1. CONFIG
// ---------------------------------------------------------------------------
const CONFIG = {
  BASE_URL: "https://sampa-api-development.secuscope.iranet.net",
  EXCEL_FILE: process.env.EXCEL_FILE || "./test2.xlsx",
  SHEET_ITEM: "Testcase_Item",
  SHEET_REMEDIATE: "Testcase_Remediate",
  OUTPUT_COLUMN: "ResolvedLegacyId",

  COLUMNS: {
    tcId: ["tcId", "TcId", "TCID", "LegacyId", "legacyId"],
    testCaseId: [
      "testCaseId",
      "TestCaseId",
      "TestCaseID",
      "TestcaseId",
      "SubClassId",
      "subClassId",
    ],
    name: ["name", "Name"],
    nameFa: ["nameFa", "NameFa", "name_fa"],
    testcaseGroupId: ["testcaseGroupId"],
    Layer: ["Layer", "layer"],
    isEnabled: ["isEnabled"],
    isOptional: ["isOptional"],
    isMultiValue: ["isMultiValue"],
    assetTestcase: ["assetTestcase"],
    testcaseEnvironment: ["testcaseEnvironment"],
  },

  CHUNK_SIZE: 500,
  RESET_LOG_FILES: true,

  MAX_RETRIES: 5,
  RETRY_BASE_MS: 2000,
  HTTP_TIMEOUT: 90000,

  // Debug logging can be disabled without affecting migration behavior.
  DEBUG_ENABLED: true,

  API: {
    TESTCASE_ITEM: "/sampa/api/v1/admin/test-case/item",
    TESTCASE_ITEM_DM: "/sampa/api/v1/admin/test-case/item/data-migration",
    TESTCASE_GROUP_DM: "/sampa/api/v1/admin/test-case/group/data-migration",
    ASSESSMENT_TYPE: "/sampa/api/v1/admin/assessment-type",
    ENVIRONMENT: "/sampa/api/v1/admin/environment",
    ASSET_TYPE: "/sampa/api/v1/admin/asset-type",
  },

  LOOKUP_ALIASES: {
    softwareproduct: ["softwareproduct", "softwareproduct", "spr"],
    softwareservice: ["softwareservice", "softwareservice", "ssr"],
  },
};

const RUN_ID = crypto.randomUUID();

const LOG_DIR = process.cwd();
const SUBMITTED_LOG_FILE = path.join(LOG_DIR, "submitted_requests.txt");
const ERROR_LOG_FILE = path.join(LOG_DIR, "errored_requests.txt");
const DEBUG_LOG_FILE = path.join(LOG_DIR, "debug_requests.txt");
const DUPLICATE_REPORT_FILE = path.join(LOG_DIR, "duplicate_namefa_report.txt");
const MAPPING_REPORT_FILE = path.join(
  LOG_DIR,
  `resolved-legacy-id-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
);

// ---------------------------------------------------------------------------
// 2. AUTH
// ---------------------------------------------------------------------------
// Set the token before running:
// Bash: export ADMIN_TOKEN='your-new-token'
// PowerShell: $env:ADMIN_TOKEN='your-new-token'
const ADMIN_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDQwNDg5Zi0yOTVhLTQzOWEtYjExNi0wZDY5NTY4NmE1NTAiLCJpYXQiOjE3OTY0NTYzMzUsImV4cCI6MTc5NjU0MjczNX0.pJqkSDwgU0mJFYq-hQlh6y-H7X5SwQPRIXIVC4VMr6c";

if (!ADMIN_TOKEN) {
  throw new Error(
    "ADMIN_TOKEN environment variable is missing. Set it before running the migration.",
  );
}

function getAuthHeaders() {
  return {
    accept: "application/json",
    "Content-Type": "application/json",
    Cookie: `admin_access_token=${ADMIN_TOKEN}`,
  };
}

// ---------------------------------------------------------------------------
// 3. HTTP
// ---------------------------------------------------------------------------
const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
  keepAlive: true,
});

// ---------------------------------------------------------------------------
// 4. IN-MEMORY CACHE
// ---------------------------------------------------------------------------

// Keep only the nameFa index instead of retaining both an array and a Map.
let nameFaIndex = null;
let existingTestcaseCount = 0;

const existingByLegacyId = new Map();
const skippedDueToDuplicate = [];

// Reference-data caches.
const assessmentTypeCache = new Map();
const testcaseGroupCache = new Map();
const environmentCache = new Map();
const assetTypeCache = new Map();

// ---------------------------------------------------------------------------
// 5. MEMORY MONITORING
// ---------------------------------------------------------------------------
function logMemory(stage) {
  const memory = process.memoryUsage();

  const toMB = (value) => Number((value / 1024 / 1024).toFixed(1));

  console.log(`[MEMORY] ${stage}`, {
    rssMB: toMB(memory.rss),
    heapUsedMB: toMB(memory.heapUsed),
    heapTotalMB: toMB(memory.heapTotal),
    externalMB: toMB(memory.external),
    arrayBuffersMB: toMB(memory.arrayBuffers),
  });
}

// ---------------------------------------------------------------------------
// 6. NAME HELPERS
// ---------------------------------------------------------------------------
function buildTestcaseName(name, tcId) {
  const safeName = name == null ? "" : String(name).trim();
  const safeTcId = tcId == null ? "" : String(tcId).trim();

  if (safeName && safeTcId) return `${safeName}-${safeTcId}`;

  return safeName || safeTcId || "";
}

function normalizeNameFa(value) {
  return String(value ?? "")
    .replace(/[\u200B-\u200D\uFEFF]/g, " ")
    .replace(/\u064A/g, "\u06CC")
    .replace(/\u0643/g, "\u06A9")
    .replace(/[\u0660-\u0669]/g, (d) =>
      String.fromCharCode(d.charCodeAt(0) - 0x0660 + 0x30),
    )
    .replace(/[\u06F0-\u06F9]/g, (d) =>
      String.fromCharCode(d.charCodeAt(0) - 0x06f0 + 0x30),
    )
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizeForMatch(value) {
  return String(value ?? "")
    .replace(/\s+/g, "")
    .trim()
    .toLowerCase();
}

function findBestMatch(
  items,
  target,
  nameFields = ["name", "nameFa", "code", "nameEn"],
) {
  if (!Array.isArray(items) || items.length === 0) return null;

  const targetNorm = normalizeForMatch(target);
  if (!targetNorm) return null;

  for (const it of items) {
    for (const field of nameFields) {
      if (normalizeForMatch(it[field]) === targetNorm) return it;
    }
  }

  const aliases = CONFIG.LOOKUP_ALIASES[targetNorm];

  if (Array.isArray(aliases) && aliases.length > 0) {
    const aliasSet = new Set(aliases.map(normalizeForMatch));

    for (const it of items) {
      for (const field of nameFields) {
        if (aliasSet.has(normalizeForMatch(it[field]))) return it;
      }
    }
  }

  return null;
}

function legacyIdAsNumber(value) {
  if (value == null || value === "") {
    return Number.POSITIVE_INFINITY;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : Number.POSITIVE_INFINITY;
}

function compareByLegacyIdAsc(a, b) {
  const na = legacyIdAsNumber(a?.legacyId ?? a?.tcId);
  const nb = legacyIdAsNumber(b?.legacyId ?? b?.tcId);

  if (na !== nb) return na - nb;

  return String(a?.legacyId ?? a?.tcId ?? "").localeCompare(
    String(b?.legacyId ?? b?.tcId ?? ""),
  );
}

// ---------------------------------------------------------------------------
// 7. SAFE JSON
// ---------------------------------------------------------------------------
function safeStringify(value) {
  const seen = new WeakSet();

  return JSON.stringify(
    value,
    (key, val) => {
      if (typeof val === "object" && val !== null) {
        if (seen.has(val)) return "[Circular]";
        seen.add(val);
      }

      if (typeof val === "function") return "[Function]";
      if (typeof val === "bigint") return val.toString();

      return val;
    },
    2,
  );
}

// ---------------------------------------------------------------------------
// 8. LOGGING
// ---------------------------------------------------------------------------
let debugStream = null;
let debugStreamBlocked = false;

function initializeDebugStream() {
  if (!CONFIG.DEBUG_ENABLED) return;

  debugStream = fs.createWriteStream(DEBUG_LOG_FILE, {
    flags: "a",
    encoding: "utf8",
  });

  debugStream.on("drain", () => {
    debugStreamBlocked = false;
  });

  debugStream.on("error", (error) => {
    console.error("Debug log stream error:", error.message);
  });
}

function debug(message, data = null) {
  if (!CONFIG.DEBUG_ENABLED) return;

  const line = data
    ? `[DEBUG ${new Date().toISOString()}] [run=${RUN_ID}] ${message} :: ${safeStringify(data)}`
    : `[DEBUG ${new Date().toISOString()}] [run=${RUN_ID}] ${message}`;

  console.log(line);

  // Do not accumulate unlimited pending writes when the disk is slower
  // than the migration process. Debug lines may be skipped under pressure.
  if (!debugStream || debugStreamBlocked) return;

  if (!debugStream.write(`${line}\n`)) {
    debugStreamBlocked = true;
  }
}

async function closeDebugStream() {
  if (!debugStream) return;

  const stream = debugStream;
  debugStream = null;

  await new Promise((resolve) => {
    stream.end(resolve);
  });
}

async function initializeLogFiles() {
  if (!CONFIG.RESET_LOG_FILES) {
    initializeDebugStream();
    return;
  }

  await Promise.all([
    fsp.writeFile(SUBMITTED_LOG_FILE, ""),
    fsp.writeFile(ERROR_LOG_FILE, ""),
    fsp.writeFile(DEBUG_LOG_FILE, ""),
    fsp.writeFile(DUPLICATE_REPORT_FILE, ""),
  ]);

  initializeDebugStream();
}

async function appendToFile(filePath, content) {
  try {
    await fsp.appendFile(filePath, `${content}\n`, "utf8");
  } catch (error) {
    console.error(`❌ Failed to write to ${filePath}:`, error.message);
  }
}

function formatLog(data) {
  return [
    "============================================================",
    `Timestamp: ${new Date().toISOString()}`,
    `Run: ${RUN_ID}`,
    `Chunk: ${data.chunkNumber}`,
    `Row: ${data.rowNumber}`,
    `Name: ${data.name || ""}`,
    `Legacy ID: ${data.legacyId || ""}`,
    `Status: ${data.status || ""}`,
    "",
    "Payload:",
    safeStringify(data.payload ?? {}),
    "",
    data.response ? `Response:\n${safeStringify(data.response)}` : "",
    data.error ? `Error:\n${safeStringify(data.error)}` : "",
    "============================================================",
    "",
  ].join("\n");
}

async function logSubmittedRequest({
  chunkNumber,
  rowNumber,
  name,
  legacyId,
  payload,
  response,
}) {
  await appendToFile(
    SUBMITTED_LOG_FILE,
    formatLog({
      chunkNumber,
      rowNumber,
      name,
      legacyId,
      status: "SUBMITTED",
      payload,
      response,
    }),
  );
}

async function logErroredRequest({
  chunkNumber,
  rowNumber,
  name,
  legacyId,
  payload,
  error,
}) {
  const errorData = {
    message: error?.message,
    stack: error?.stack,
    status: error?.response?.status,
    response: error?.response?.data,
    code: error?.code,
  };

  await appendToFile(
    ERROR_LOG_FILE,
    formatLog({
      chunkNumber,
      rowNumber,
      name,
      legacyId,
      status: "ERROR",
      payload,
      error: errorData,
    }),
  );
}

// ---------------------------------------------------------------------------
// 9. RETRY WRAPPER
// ---------------------------------------------------------------------------
function isRetriable(error) {
  const status = error?.response?.status;

  if (status === 429 || (status >= 500 && status < 600)) {
    return true;
  }

  return [
    "ECONNRESET",
    "ETIMEDOUT",
    "ECONNABORTED",
    "EAI_AGAIN",
    "ENOTFOUND",
  ].includes(error?.code);
}

async function withRetry(fn, label) {
  let attempt = 0;

  while (attempt <= CONFIG.MAX_RETRIES) {
    try {
      return await fn();
    } catch (error) {
      const canRetry = attempt < CONFIG.MAX_RETRIES && isRetriable(error);

      if (!canRetry) throw error;

      const jitter = Math.floor(Math.random() * 1000);
      const wait = CONFIG.RETRY_BASE_MS * 2 ** attempt + jitter;

      debug(`${label} failed, retrying in ${wait}ms`, {
        status: error?.response?.status,
        message: error?.message,
        attempt: attempt + 1,
        maxAttempts: CONFIG.MAX_RETRIES + 1,
      });

      await new Promise((resolve) => setTimeout(resolve, wait));

      attempt++;
    }
  }

  throw new Error(`Retry loop exhausted for ${label}`);
}

// ---------------------------------------------------------------------------
// 10. GENERAL HELPERS
// ---------------------------------------------------------------------------
function toBoolean(value) {
  if (typeof value === "boolean") return value;

  if (typeof value === "string") {
    return value.trim().toLowerCase() === "true";
  }

  return Boolean(value);
}

function normalizeHeader(value) {
  return String(value ?? "")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cellToString(value) {
  if (value === null || value === undefined) return "";

  if (typeof value === "string") return value;

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (value instanceof Date) return value.toISOString();

  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text ?? "").join("");
    }

    if ("result" in value) return cellToString(value.result);
    if ("text" in value) return cellToString(value.text);

    if ("hyperlink" in value) {
      return value.text ?? value.hyperlink ?? "";
    }
  }

  try {
    return String(value);
  } catch {
    return "";
  }
}

function canonicalFromAliases(aliases, lookup) {
  for (const alias of aliases) {
    const key = normalizeHeader(alias);

    if (lookup[key] !== undefined) return lookup[key];
  }

  return undefined;
}

function unwrapArrayResponse(response) {
  const data = response?.data;

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.data)) return data.data.data;
  if (Array.isArray(data?.data?.items)) return data.data.items;
  if (Array.isArray(data?.items)) return data.items;

  return [];
}

// ---------------------------------------------------------------------------
// 11. TESTCASE ITEM CACHE — LOAD ONCE
// ---------------------------------------------------------------------------
async function loadAllTestcaseItems() {
  if (nameFaIndex) return existingTestcaseCount;

  const pageSize = 500;
  let skip = 0;
  let total = Infinity;

  nameFaIndex = new Map();
  existingTestcaseCount = 0;

  while (skip < total) {
    const response = await withRetry(
      () =>
        axios.get(`${CONFIG.BASE_URL}${CONFIG.API.TESTCASE_ITEM_DM}`, {
          params: { skip, take: pageSize },
          headers: getAuthHeaders(),
          httpsAgent,
          timeout: CONFIG.HTTP_TIMEOUT,
        }),
      "GET admin/test-case/item/data-migration",
    );

    const payload = response.data?.data;
    const items = payload?.data;

    total = payload?.count ?? 0;

    if (!Array.isArray(items) || items.length === 0) break;

    for (const item of items) {
      existingTestcaseCount++;

      // Retain only the fields used by duplicate lookup.
      const cachedItem = {
        id: item.id,
        name: item.name,
        nameFa: item.nameFa,
        legacyId: item.legacyId,
      };

      const key = normalizeNameFa(cachedItem.nameFa);

      if (!key) continue;

      const existing = nameFaIndex.get(key);

      if (!existing || compareByLegacyIdAsc(cachedItem, existing) < 0) {
        nameFaIndex.set(key, cachedItem);
      }
    }

    skip += items.length;

    console.log(
      `   … loaded ${existingTestcaseCount}/${total} testcase items for duplicate lookup`,
    );
  }

  debug("loadAllTestcaseItems → done", {
    totalLoaded: existingTestcaseCount,
    indexedNames: nameFaIndex.size,
    reportedTotal: total,
  });

  logMemory("After existing testcase preload");

  return existingTestcaseCount;
}

function findExistingTestcaseByNameFa(nameFa) {
  if (!nameFaIndex) return null;

  return nameFaIndex.get(normalizeNameFa(nameFa)) || null;
}

function addTestcaseToCache({ id, name, nameFa, legacyId }) {
  if (!nameFaIndex) return;

  const item = { id, name, nameFa, legacyId };
  const key = normalizeNameFa(nameFa);

  existingTestcaseCount++;

  if (!key) return;

  const existing = nameFaIndex.get(key);

  if (!existing || compareByLegacyIdAsc(item, existing) < 0) {
    nameFaIndex.set(key, item);
  }
}

// ---------------------------------------------------------------------------
// 12. API LOOKUPS — CACHED
// ---------------------------------------------------------------------------

// Assessment type
async function getAssessmentType(name) {
  const target = String(name ?? "").trim();

  if (!target) return null;

  const cacheKey = normalizeForMatch(target);

  if (assessmentTypeCache.has(cacheKey)) {
    const cached = assessmentTypeCache.get(cacheKey);

    debug("getAssessmentType → cache hit", {
      requested: target,
      hit: cached ? "found" : "not-found",
    });

    return cached;
  }

  try {
    const response = await withRetry(
      () =>
        axios.get(`${CONFIG.BASE_URL}${CONFIG.API.ASSESSMENT_TYPE}`, {
          params: { skip: 0, take: 1000 },
          headers: getAuthHeaders(),
          httpsAgent,
          timeout: CONFIG.HTTP_TIMEOUT,
        }),
      "GET admin/assessment-type",
    );

    const items = unwrapArrayResponse(response);

    if (!Array.isArray(items) || items.length === 0) {
      debug("getAssessmentType → empty response (cached as null)", {
        requested: target,
      });

      assessmentTypeCache.set(cacheKey, null);
      return null;
    }

    const match = findBestMatch(items, target);

    if (!match) {
      debug("getAssessmentType → no match (cached as null)", {
        requested: target,
        totalReturned: items.length,
        availableNames: items
          .map((item) => item.name)
          .filter(Boolean)
          .slice(0, 50),
      });

      assessmentTypeCache.set(cacheKey, null);
      return null;
    }

    const cachedMatch = {
      id: match.id,
      name: match.name,
    };

    debug("getAssessmentType → resolved (cached for future rows)", {
      requested: target,
      resolved: cachedMatch,
    });

    assessmentTypeCache.set(cacheKey, cachedMatch);

    return cachedMatch;
  } catch (error) {
    debug("getAssessmentType → error (NOT cached — will retry on next row)", {
      requested: target,
      status: error.response?.status,
      message: error.message,
    });

    return null;
  }
}

// Testcase group
async function getTestcaseGroup(legacyId, assessmentTypeId) {
  const legacyIdStr = String(legacyId ?? "").trim();
  const assessmentTypeIdStr = String(assessmentTypeId ?? "").trim();

  if (!legacyIdStr) return null;

  const cacheKey = `${legacyIdStr}::${assessmentTypeIdStr}`;

  if (testcaseGroupCache.has(cacheKey)) {
    const cached = testcaseGroupCache.get(cacheKey);

    debug("getTestcaseGroup → cache hit", {
      legacyId: legacyIdStr,
      hit: cached ? "found" : "not-found",
    });

    return cached;
  }

  try {
    const response = await withRetry(
      () =>
        axios.get(`${CONFIG.BASE_URL}${CONFIG.API.TESTCASE_GROUP_DM}`, {
          params: {
            skip: 0,
            take: 1000,
            assessmentTypeId: assessmentTypeIdStr,
          },
          headers: getAuthHeaders(),
          httpsAgent,
          timeout: CONFIG.HTTP_TIMEOUT,
        }),
      "GET admin/test-case/group/data-migration",
    );

    const items = unwrapArrayResponse(response);

    if (!Array.isArray(items) || items.length === 0) {
      testcaseGroupCache.set(cacheKey, null);
      return null;
    }

    const match = items.find(
      (item) => String(item.legacyId ?? "").trim() === legacyIdStr,
    );

    if (!match) {
      debug("getTestcaseGroup → legacyId not found (cached as null)", {
        legacyId: legacyIdStr,
        assessmentTypeId: assessmentTypeIdStr,
        totalReturned: items.length,
        availableLegacyIds: items
          .map((item) => item.legacyId)
          .filter(Boolean)
          .slice(0, 100),
      });

      testcaseGroupCache.set(cacheKey, null);
      return null;
    }

    const cachedMatch = {
      id: match.id,
      name: match.name,
      legacyId: match.legacyId,
    };

    debug("getTestcaseGroup → resolved (cached for future rows)", {
      legacyId: legacyIdStr,
      resolved: { id: cachedMatch.id, name: cachedMatch.name },
    });

    testcaseGroupCache.set(cacheKey, cachedMatch);

    return cachedMatch;
  } catch (error) {
    debug("getTestcaseGroup → error (NOT cached)", {
      legacyId: legacyIdStr,
      status: error.response?.status,
      message: error.message,
    });

    return null;
  }
}

// Environment
async function getEnvironment(name) {
  const target = String(name ?? "").trim();

  if (!target) return null;

  const cacheKey = normalizeForMatch(target);

  if (environmentCache.has(cacheKey)) {
    const cached = environmentCache.get(cacheKey);

    debug("getEnvironment → cache hit", {
      requested: target,
      hit: cached ? "found" : "not-found",
    });

    return cached;
  }

  try {
    const response = await withRetry(
      () =>
        axios.get(`${CONFIG.BASE_URL}${CONFIG.API.ENVIRONMENT}`, {
          params: { skip: 0, take: 1000 },
          headers: getAuthHeaders(),
          httpsAgent,
          timeout: CONFIG.HTTP_TIMEOUT,
        }),
      "GET admin/environment",
    );

    const items = unwrapArrayResponse(response);

    if (!Array.isArray(items) || items.length === 0) {
      environmentCache.set(cacheKey, null);
      return null;
    }

    const match = findBestMatch(items, target);

    if (!match) {
      debug("getEnvironment → no match (cached as null)", {
        requested: target,
        totalReturned: items.length,
        availableNames: items
          .map((item) => item.name)
          .filter(Boolean)
          .slice(0, 50),
      });

      environmentCache.set(cacheKey, null);
      return null;
    }

    const cachedMatch = {
      id: match.id,
      name: match.name,
    };

    debug("getEnvironment → resolved (cached for future rows)", {
      requested: target,
      resolved: cachedMatch,
    });

    environmentCache.set(cacheKey, cachedMatch);

    return cachedMatch;
  } catch (error) {
    debug("getEnvironment → error (NOT cached)", {
      requested: target,
      status: error.response?.status,
      message: error.message,
    });

    return null;
  }
}

// Asset type
async function getAssetType(name) {
  const target = String(name ?? "").trim();

  if (!target) return null;

  const cacheKey = normalizeForMatch(target);

  if (assetTypeCache.has(cacheKey)) {
    const cached = assetTypeCache.get(cacheKey);

    debug("getAssetType → cache hit", {
      requested: target,
      hit: cached ? "found" : "not-found",
    });

    return cached;
  }

  try {
    const response = await withRetry(
      () =>
        axios.get(`${CONFIG.BASE_URL}${CONFIG.API.ASSET_TYPE}`, {
          params: { skip: 0, take: 1000 },
          headers: getAuthHeaders(),
          httpsAgent,
          timeout: CONFIG.HTTP_TIMEOUT,
        }),
      "GET admin/asset-type",
    );

    const items = unwrapArrayResponse(response);

    if (!Array.isArray(items) || items.length === 0) {
      assetTypeCache.set(cacheKey, null);
      return null;
    }

    const match = findBestMatch(items, target);

    if (!match) {
      debug("getAssetType → no match (cached as null)", {
        requested: target,
        requestedNormalized: normalizeForMatch(target),
        totalReturned: items.length,
        availableItems: items.map((item) => ({
          id: item.id,
          name: item.name,
          nameFa: item.nameFa,
          code: item.code,
        })),
      });

      assetTypeCache.set(cacheKey, null);
      return null;
    }

    const cachedMatch = {
      id: match.id,
      name: match.name,
      nameFa: match.nameFa,
      code: match.code,
    };

    debug("getAssetType → resolved (cached for future rows)", {
      requested: target,
      resolved: cachedMatch,
    });

    assetTypeCache.set(cacheKey, cachedMatch);

    return cachedMatch;
  } catch (error) {
    debug("getAssetType → error (NOT cached)", {
      requested: target,
      status: error.response?.status,
      message: error.message,
    });

    return null;
  }
}

async function getEnvironmentIds(value) {
  if (!value) return [];

  const names = String(value)
    .split(",")
    .map((name) => name.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);

  const ids = [];
  const missing = [];

  for (const name of names) {
    const environment = await getEnvironment(name);

    if (!environment) {
      missing.push(name);
      continue;
    }

    ids.push(environment.id);
  }

  if (missing.length > 0) {
    debug("getEnvironmentIds → some names missing", {
      requested: names,
      resolved: ids.length,
      missing,
    });
  }

  return ids;
}

async function getAssetTypeIds(value) {
  if (!value) return [];

  const names = String(value)
    .split(",")
    .map((name) => name.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);

  const ids = [];
  const missing = [];

  for (const name of names) {
    const assetType = await getAssetType(name);

    if (!assetType) {
      missing.push(name);
      continue;
    }

    ids.push(assetType.id);
  }

  if (missing.length > 0) {
    debug("getAssetTypeIds → some names missing", {
      requested: names,
      resolved: ids.length,
      missing,
    });
  } else {
    debug("getAssetTypeIds → all resolved", {
      requested: names,
      ids,
    });
  }

  return ids;
}

// ---------------------------------------------------------------------------
// 13. CREATE TESTCASE ITEM
// ---------------------------------------------------------------------------
async function createTestcase(payload) {
  return await withRetry(
    () =>
      axios.post(`${CONFIG.BASE_URL}${CONFIG.API.TESTCASE_ITEM}`, payload, {
        headers: getAuthHeaders(),
        httpsAgent,
        timeout: CONFIG.HTTP_TIMEOUT,
      }),
    `POST admin/test-case/item legacyId=${payload.legacyId}`,
  );
}

// ---------------------------------------------------------------------------
// 14. PROCESS ONE ROW
// ---------------------------------------------------------------------------
async function processRow({ testcase, rowNumber, chunkNumber }) {
  const rawName = testcase?.name;
  const tcId = testcase?.tcId;

  const name = buildTestcaseName(rawName, tcId);
  const legacyId = tcId;

  let payload = null;

  debug(`Row ${rowNumber} → starting`, {
    rawName,
    tcId,
    finalName: name,
    layer: testcase?.Layer,
    testcaseGroupId: testcase?.testcaseGroupId,
  });

  try {
    const nameFa = testcase.nameFa;
    const layer = testcase.Layer;
    const testcaseGroupLegacyId = testcase.testcaseGroupId;

    if (!nameFa || String(nameFa).trim() === "") {
      throw new Error(`Row ${rowNumber} has empty nameFa — cannot dedupe`);
    }

    const trimmedNameFa = String(nameFa).trim();

    const exactMatch = findExistingTestcaseByNameFa(trimmedNameFa);

    if (exactMatch) {
      const existingLegacyId = String(exactMatch.legacyId ?? "(unknown)");
      const incomingLegacyId = String(tcId ?? "");

      const incomingWins =
        compareByLegacyIdAsc(
          { legacyId: incomingLegacyId },
          { legacyId: existingLegacyId },
        ) < 0;

      debug(`Row ${rowNumber} → SKIPPING (nameFa exists in DB)`, {
        existingId: exactMatch.id,
        existingLegacyId,
        incomingLegacyId,
        incomingWouldWinIfNotForDb: incomingWins,
      });

      await appendToFile(
        SUBMITTED_LOG_FILE,
        formatLog({
          chunkNumber,
          rowNumber,
          name,
          legacyId,
          status: "SKIPPED_DUPLICATE_NAMEFA",
          payload: {
            existingId: exactMatch.id,
            existingNameFa: exactMatch.nameFa,
            existingLegacyId,
            incomingLegacyId,
            incomingWouldWinIfNotForDb: incomingWins,
            incomingNameFa: trimmedNameFa,
          },
        }),
      );

      if (!existingByLegacyId.has(existingLegacyId)) {
        existingByLegacyId.set(existingLegacyId, {
          existingName: exactMatch.name,
          existingNameFa: exactMatch.nameFa,
          duplicates: [],
        });
      }

      existingByLegacyId.get(existingLegacyId).duplicates.push({
        incomingLegacyId,
        incomingName: name,
        incomingNameFa: trimmedNameFa,
        rowNumber,
      });

      skippedDueToDuplicate.push({
        legacyId: incomingLegacyId,
        nameFa: trimmedNameFa,
        matchedExistingLegacyId: existingLegacyId,
        rowNumber,
      });

      return {
        status: "skipped",
        name,
        resolvedLegacyId: existingLegacyId,
        incomingLegacyId,
      };
    }

    const assessmentType = await getAssessmentType(layer);

    if (!assessmentType) {
      throw new Error(`Assessment type not found for layer "${layer}"`);
    }

    const testcaseGroup = await getTestcaseGroup(
      testcaseGroupLegacyId,
      assessmentType.id,
    );

    if (!testcaseGroup) {
      throw new Error(`Testcase group "${testcaseGroupLegacyId}" not found`);
    }

    const environmentIds = await getEnvironmentIds(
      testcase.testcaseEnvironment,
    );

    const assetTypeIds = await getAssetTypeIds(testcase.assetTestcase);

    const isEnabled = toBoolean(testcase.isEnabled);
    const isOptional = toBoolean(testcase.isOptional);
    const isMultiValue = toBoolean(testcase.isMultiValue);

    payload = {
      name,
      nameFa: trimmedNameFa,
      legacyId: String(legacyId),
      assessmentTypeId: assessmentType.id,
      testcaseGroupId: testcaseGroup.id,
      isEnabled,
      isOptional,
      isMultiValue,
      environmentIds,
      assetTypeIds,
    };

    const response = await createTestcase(payload);

    const createdId =
      response.data?.data?.id ??
      response.data?.id ??
      response.data?.data?.data?.id ??
      response.data?.data?.data?.[0]?.id ??
      null;

    addTestcaseToCache({
      id: createdId,
      name: payload.name,
      nameFa: payload.nameFa,
      legacyId: payload.legacyId,
    });

    await logSubmittedRequest({
      chunkNumber,
      rowNumber,
      name,
      legacyId,
      payload,
      response: response.data,
    });

    debug(`Row ${rowNumber} → SUBMITTED`, {
      createdId,
      assetTypeIds,
      environmentIds,
    });

    return {
      status: "submitted",
      name,
      resolvedLegacyId: String(legacyId),
      incomingLegacyId: String(legacyId),
      createdId,
    };
  } catch (error) {
    debug(`Row ${rowNumber} → ERROR`, {
      message: error.message,
      status: error.response?.status,
      data: error.response?.data,
    });

    await logErroredRequest({
      chunkNumber,
      rowNumber,
      name,
      legacyId,
      payload,
      error,
    });

    throw error;
  }
}

// ---------------------------------------------------------------------------
// 15. CHUNK PROCESSING
// ---------------------------------------------------------------------------
async function processChunk({
  rows,
  chunkNumber,
  totalChunks,
  originalTcIdByRow,
}) {
  let submitted = 0;
  let skipped = 0;
  let errors = 0;
  let empty = 0;

  const rowResolutions = new Map();

  for (const item of rows) {
    const { testcase, rowNumber } = item;

    const rawName = testcase?.name;
    const tcId = testcase?.tcId;

    if (!rawName && !tcId) {
      debug(`Row ${rowNumber} → EMPTY NAME AND TCID`);

      await logErroredRequest({
        chunkNumber,
        rowNumber,
        name: "(empty)",
        legacyId: tcId,
        payload: testcase,
        error: new Error("Row has empty name and tcId"),
      });

      empty++;
      continue;
    }

    try {
      const result = await processRow({
        testcase,
        rowNumber,
        chunkNumber,
      });

      if (result.status === "submitted") submitted++;
      else if (result.status === "skipped") skipped++;

      if (result.resolvedLegacyId !== undefined) {
        rowResolutions.set(rowNumber, result.resolvedLegacyId);
      }

      if (result.incomingLegacyId !== undefined) {
        originalTcIdByRow.set(rowNumber, result.incomingLegacyId);
      }
    } catch (error) {
      console.error(
        `❌ Row ${rowNumber} (chunk ${chunkNumber}) failed: ${error.message}`,
      );

      errors++;
    }
  }

  console.log(
    `📦 Chunk ${chunkNumber}/${totalChunks} processed | ` +
      `Rows: ${rows[0]?.rowNumber ?? "-"}-${
        rows[rows.length - 1]?.rowNumber ?? "-"
      } | Submitted: ${submitted} | Skipped: ${skipped} | Errors: ${errors} | Empty: ${empty}`,
  );

  return {
    submitted,
    skipped,
    errors,
    empty,
    rowResolutions,
  };
}

// ---------------------------------------------------------------------------
// 16. DUPLICATE REPORT
// ---------------------------------------------------------------------------
async function writeDuplicateReport() {
  const lines = [];

  lines.push("============================================================");
  lines.push(`Duplicate (nameFa) Report — ${new Date().toISOString()}`);
  lines.push(`Run: ${RUN_ID}`);
  lines.push("============================================================");
  lines.push("");

  lines.push(
    `Total existing legacyIds with duplicates: ${existingByLegacyId.size}`,
  );

  lines.push(
    `Total skipped (duplicate) incoming legacyIds: ${skippedDueToDuplicate.length}`,
  );

  lines.push("");
  lines.push("Rule: LOWER legacyId is kept; HIGHER legacyId is skipped.");
  lines.push("");
  lines.push("------------------------------------------------------------");
  lines.push("GROUPED BY EXISTING legacyId (the legacyId that was KEPT)");
  lines.push("------------------------------------------------------------");

  const sortedExisting = [...existingByLegacyId.entries()].sort((a, b) =>
    a[0].localeCompare(b[0], undefined, { numeric: true }),
  );

  for (const [existingLegacyId, info] of sortedExisting) {
    lines.push("");
    lines.push(`### Existing legacyId (KEPT): ${existingLegacyId}`);
    lines.push(`    Existing name:            ${info.existingName || ""}`);
    lines.push(`    Existing nameFa:          ${info.existingNameFa || ""}`);
    lines.push(`    Duplicated incoming count: ${info.duplicates.length}`);
    lines.push("    Incoming legacyIds that were skipped:");

    const sortedDupes = [...info.duplicates].sort((a, b) =>
      a.incomingLegacyId.localeCompare(b.incomingLegacyId, undefined, {
        numeric: true,
      }),
    );

    for (const duplicate of sortedDupes) {
      lines.push(
        `      - legacyId=${duplicate.incomingLegacyId} | name="${duplicate.incomingName || ""}" | nameFa="${duplicate.incomingNameFa}" | row=${duplicate.rowNumber}`,
      );
    }
  }

  lines.push("");
  lines.push("------------------------------------------------------------");
  lines.push("FLAT LIST — Incoming legacyIds SKIPPED (higher legacyId lost)");
  lines.push("------------------------------------------------------------");

  const sortedSkipped = [...skippedDueToDuplicate].sort((a, b) =>
    a.legacyId.localeCompare(b.legacyId, undefined, { numeric: true }),
  );

  for (const item of sortedSkipped) {
    lines.push(
      `legacyId=${item.legacyId} | keptExistingLegacyId=${item.matchedExistingLegacyId} | nameFa="${item.nameFa}" | row=${item.rowNumber}`,
    );
  }

  if (sortedSkipped.length === 0) lines.push("(none)");

  lines.push("");
  lines.push("============================================================");

  await appendToFile(DUPLICATE_REPORT_FILE, lines.join("\n"));

  console.log(`\n📄 Duplicate report written to ${DUPLICATE_REPORT_FILE}`);
}

// ---------------------------------------------------------------------------
// 17. WRITE ResolvedLegacyId BACK INTO EXCEL
// ---------------------------------------------------------------------------
async function writeResolvedLegacyIdColumn({ worksheet, rowResolutions }) {
  if (!worksheet) {
    debug("Cannot write ResolvedLegacyId — worksheet missing");
    return;
  }

  const headerRow = worksheet.getRow(1);

  let lastCol = 0;

  headerRow.eachCell((cell, colNumber) => {
    if (colNumber > lastCol) lastCol = colNumber;
  });

  const outCol = lastCol + 1;

  headerRow.getCell(outCol).value = CONFIG.OUTPUT_COLUMN;

  let updated = 0;

  for (const [rowNumber, resolvedLegacyId] of rowResolutions.entries()) {
    const cell = worksheet.getRow(rowNumber).getCell(outCol);

    cell.value = resolvedLegacyId ?? "";

    if (resolvedLegacyId) updated++;
  }

  console.log(
    `📝 Writing ${CONFIG.OUTPUT_COLUMN} column (${updated} rows) → ${CONFIG.EXCEL_FILE}`,
  );
}

// ---------------------------------------------------------------------------
// 18. REWRITE Testcase_Remediate.SubClassId
// ---------------------------------------------------------------------------
const REMEDIATE_SUBCLASSID_ALIASES = [
  "SubClassId",
  "subClassId",
  "SubClassID",
  "testCaseId",
  "TestCaseId",
];

async function rewriteRemediateSubClassIds({
  workbook,
  rowResolutions,
  originalTcIdByRow,
}) {
  const remWs = workbook.getWorksheet(CONFIG.SHEET_REMEDIATE);

  if (!remWs) {
    console.warn(
      `⚠ "${CONFIG.SHEET_REMEDIATE}" sheet not found in ${CONFIG.EXCEL_FILE} — skipping SubClassId rewrite.`,
    );

    return { rewritten: 0, sheetMissing: true };
  }

  const headerRow = remWs.getRow(1);

  let subClassIdCol = null;

  headerRow.eachCell((cell, colNumber) => {
    if (subClassIdCol !== null) return;

    const header = normalizeHeader(cell.value);

    if (REMEDIATE_SUBCLASSID_ALIASES.includes(header)) {
      subClassIdCol = colNumber;
    }
  });

  if (!subClassIdCol) {
    console.warn(
      `⚠ No SubClassId column found in "${CONFIG.SHEET_REMEDIATE}". ` +
        `Headers found: ${JSON.stringify(
          (headerRow.values ?? []).slice(1).filter(Boolean),
        )}`,
    );

    return { rewritten: 0, columnMissing: true };
  }

  const tcIdToResolved = new Map();

  for (const [itemSheetRow, resolvedLegacyId] of rowResolutions.entries()) {
    const originalTcId = originalTcIdByRow.get(itemSheetRow);

    if (
      originalTcId == null ||
      resolvedLegacyId == null ||
      String(originalTcId) === String(resolvedLegacyId)
    ) {
      continue;
    }

    tcIdToResolved.set(
      String(originalTcId).trim(),
      String(resolvedLegacyId).trim(),
    );
  }

  if (tcIdToResolved.size === 0) {
    console.log(
      `ℹ No skipped testcase items found — nothing to rewrite in "${CONFIG.SHEET_REMEDIATE}".`,
    );

    return { rewritten: 0 };
  }

  console.log(
    `🔁 Rewriting "${CONFIG.SHEET_REMEDIATE}".SubClassId — ` +
      `${tcIdToResolved.size} deduped item(s) to remap…`,
  );

  console.log(
    "   Sample remappings:",
    Object.fromEntries([...tcIdToResolved.entries()].slice(0, 5)),
  );

  let rewritten = 0;
  let scanned = 0;

  remWs.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;

    scanned++;

    const cell = row.getCell(subClassIdCol);
    const raw = cellToString(cell.value).trim();

    if (!raw) return;

    const mapped = tcIdToResolved.get(raw);

    if (!mapped || mapped === raw) return;

    cell.value = mapped;
    rewritten++;

    if (rewritten <= 20) {
      console.log(`   row ${rowNumber}: SubClassId ${raw} → ${mapped}`);
    }
  });

  console.log(
    `✅ Rewrote ${rewritten} SubClassId cell(s) in "${CONFIG.SHEET_REMEDIATE}" ` +
      `(scanned ${scanned} data rows).`,
  );

  return { rewritten, scanned };
}

// ---------------------------------------------------------------------------
// 19. MAPPING REPORT
// ---------------------------------------------------------------------------
async function writeMappingReport(rowResolutions) {
  const duplicates = [];

  for (const [existingLegacyId, info] of existingByLegacyId.entries()) {
    for (const duplicate of info.duplicates) {
      duplicates.push({
        existingLegacyId,
        existingNameFa: info.existingNameFa,
        incomingLegacyId: duplicate.incomingLegacyId,
        incomingNameFa: duplicate.incomingNameFa,
        rowNumber: duplicate.rowNumber,
      });
    }
  }

  const resolutions = [];

  for (const [rowNumber, resolvedLegacyId] of rowResolutions.entries()) {
    resolutions.push({ rowNumber, resolvedLegacyId });
  }

  const report = {
    runId: RUN_ID,
    timestamp: new Date().toISOString(),
    duplicates,
    resolutions,
    skippedDueToDuplicate,
  };

  try {
    await fsp.writeFile(
      MAPPING_REPORT_FILE,
      JSON.stringify(report, null, 2),
      "utf8",
    );

    console.log(`📄 Mapping report written to ${MAPPING_REPORT_FILE}`);
  } catch (error) {
    console.error("Failed to write mapping report:", error.message);
  }
}

// ---------------------------------------------------------------------------
// 20. MAIN
// ---------------------------------------------------------------------------
async function readExcelAndCallApi() {
  await initializeLogFiles();

  logMemory("Migration start");

  debug("API URL sanity check", {
    BASE_URL: CONFIG.BASE_URL,
    TESTCASE_ITEM: CONFIG.API.TESTCASE_ITEM,
    TESTCASE_ITEM_DM: CONFIG.API.TESTCASE_ITEM_DM,
    TESTCASE_GROUP_DM: CONFIG.API.TESTCASE_GROUP_DM,
    ASSESSMENT_TYPE: CONFIG.API.ASSESSMENT_TYPE,
    ENVIRONMENT: CONFIG.API.ENVIRONMENT,
    ASSET_TYPE: CONFIG.API.ASSET_TYPE,
    fullItemDMUrl: `${CONFIG.BASE_URL}${CONFIG.API.TESTCASE_ITEM_DM}`,
    fullGroupDMUrl: `${CONFIG.BASE_URL}${CONFIG.API.TESTCASE_GROUP_DM}`,
  });

  debug("Starting testcase-item migration", {
    EXCEL_FILE: CONFIG.EXCEL_FILE,
    SHEET_ITEM: CONFIG.SHEET_ITEM,
    SHEET_REMEDIATE: CONFIG.SHEET_REMEDIATE,
    OUTPUT_COLUMN: CONFIG.OUTPUT_COLUMN,
  });

  const workbook = new ExcelJS.Workbook();

  await workbook.xlsx.readFile(CONFIG.EXCEL_FILE);

  logMemory("After Excel workbook read");

  const worksheet = workbook.getWorksheet(CONFIG.SHEET_ITEM);

  if (!worksheet) {
    throw new Error(
      `Worksheet "${CONFIG.SHEET_ITEM}" not found. Available: ${workbook.worksheets
        .map((sheet) => sheet.name)
        .join(", ")}`,
    );
  }

  debug("Worksheet loaded", {
    sheetName: worksheet.name,
    rowCount: worksheet.rowCount,
    columnCount: worksheet.columnCount,
  });

  // ---- Header ----
  const headerRow = worksheet.getRow(1);
  const rawHeaders = {};

  headerRow.eachCell((cell, colNumber) => {
    const header = normalizeHeader(cell.value);

    if (header) rawHeaders[colNumber] = header;
  });

  const lookup = {};

  for (const [column, header] of Object.entries(rawHeaders)) {
    lookup[header] = Number(column);
  }

  const colMap = {};
  const missing = [];

  for (const [canonical, aliases] of Object.entries(CONFIG.COLUMNS)) {
    const column = canonicalFromAliases(aliases, lookup);

    if (column !== undefined) colMap[canonical] = column;
    else missing.push(canonical);
  }

  debug("Header resolved", {
    matched: Object.keys(colMap),
    missing,
    rawHeaders,
  });

  if (!colMap.tcId || !colMap.nameFa) {
    throw new Error(
      `Required columns missing from ${CONFIG.SHEET_ITEM}: tcId=${colMap.tcId}, nameFa=${colMap.nameFa}`,
    );
  }

  // ---- Data rows ----
  const rawRows = [];

  // Only inspect existing cells instead of calling getCell() for every
  // configured column on every worksheet row.
  const selectedColumns = new Map(
    Object.entries(colMap).map(([canonical, column]) => [column, canonical]),
  );

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;

    const testcase = {};

    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const canonical = selectedColumns.get(colNumber);

      if (canonical) {
        testcase[canonical] = cellToString(cell.value);
      }
    });

    // Preserve the original empty-cell behavior for configured columns.
    for (const canonical of Object.keys(colMap)) {
      if (testcase[canonical] === undefined) {
        testcase[canonical] = "";
      }
    }

    if (!testcase.tcId && !testcase.nameFa) return;

    rawRows.push({ rowNumber, testcase });
  });

  debug("Data rows collected", {
    totalRows: rawRows.length,
  });

  logMemory("After row collection");

  // ---- Sort ascending ----
  rawRows.sort((a, b) =>
    compareByLegacyIdAsc(
      { legacyId: a.testcase?.tcId },
      { legacyId: b.testcase?.tcId },
    ),
  );

  logMemory("After row sorting");

  // ---- Dedupe in Excel ----
  const rows = [];
  const seenNameFaInExcel = new Map();
  const rowResolutions = new Map();
  const originalTcIdByRow = new Map();

  for (const { rowNumber, testcase } of rawRows) {
    const key = normalizeNameFa(testcase?.nameFa);

    if (key && seenNameFaInExcel.has(key)) {
      const kept = seenNameFaInExcel.get(key);
      const currentLegacyId = String(testcase?.tcId ?? "");
      const keptLegacyId = kept.legacyId;

      const skipCurrent =
        compareByLegacyIdAsc(
          { legacyId: currentLegacyId },
          { legacyId: keptLegacyId },
        ) > 0;

      if (!skipCurrent) {
        debug(
          `Row ${rowNumber} → nameFa collision but incoming is LOWER; replacing`,
          { kept, currentLegacyId },
        );

        skippedDueToDuplicate.push({
          legacyId: keptLegacyId,
          nameFa: String(testcase?.nameFa ?? ""),
          matchedExistingLegacyId: currentLegacyId,
          rowNumber: kept.rowNumber,
        });

        rowResolutions.set(kept.rowNumber, currentLegacyId);

        seenNameFaInExcel.set(key, {
          legacyId: currentLegacyId,
          rowNumber,
        });

        rows.push({ rowNumber, testcase });

        rowResolutions.set(rowNumber, currentLegacyId);

        originalTcIdByRow.set(kept.rowNumber, keptLegacyId);
        originalTcIdByRow.set(rowNumber, currentLegacyId);

        continue;
      }

      debug(
        `Row ${rowNumber} → duplicate nameFa in Excel, HIGHER tcId, skipping`,
        {
          nameFa: testcase.nameFa,
          keptLegacyId,
          skippedLegacyId: currentLegacyId,
        },
      );

      await appendToFile(
        SUBMITTED_LOG_FILE,
        formatLog({
          chunkNumber: "-",
          rowNumber,
          name: buildTestcaseName(testcase?.name, testcase?.tcId),
          legacyId: testcase?.tcId,
          status: "SKIPPED_DUPLICATE_IN_EXCEL",
          payload: {
            nameFa: testcase.nameFa,
            keptLegacyId,
            skippedLegacyId: currentLegacyId,
            keptRow: kept.rowNumber,
          },
        }),
      );

      skippedDueToDuplicate.push({
        legacyId: currentLegacyId,
        nameFa: String(testcase?.nameFa ?? ""),
        matchedExistingLegacyId: keptLegacyId,
        rowNumber,
      });

      rowResolutions.set(rowNumber, keptLegacyId);

      originalTcIdByRow.set(rowNumber, currentLegacyId);

      continue;
    }

    if (key) {
      seenNameFaInExcel.set(key, {
        legacyId: String(testcase?.tcId ?? ""),
        rowNumber,
      });
    }

    rows.push({ rowNumber, testcase });

    rowResolutions.set(rowNumber, String(testcase?.tcId ?? ""));

    originalTcIdByRow.set(rowNumber, String(testcase?.tcId ?? ""));
  }

  debug("Excel dedupe done", {
    beforeDedupe: rawRows.length,
    afterDedupe: rows.length,
    skippedInExcel: rawRows.length - rows.length,
  });

  logMemory("After Excel deduplication");

  // ---- Preload existing ----
  console.log("📥 Pre-loading existing testcase items …");

  await loadAllTestcaseItems();

  console.log(
    `✅ Duplicate index ready (${existingTestcaseCount} existing items).`,
  );

  logMemory("After existing testcase preload");

  // ---- Chunks ----
  const totalChunks = Math.ceil(rows.length / CONFIG.CHUNK_SIZE);

  let totalSubmitted = 0;
  let totalSkipped = 0;
  let totalErrors = 0;
  let totalEmpty = 0;

  for (let start = 0; start < rows.length; start += CONFIG.CHUNK_SIZE) {
    const chunkNumber = Math.floor(start / CONFIG.CHUNK_SIZE) + 1;

    const chunk = rows.slice(start, start + CONFIG.CHUNK_SIZE);

    const result = await processChunk({
      rows: chunk,
      chunkNumber,
      totalChunks,
      originalTcIdByRow,
    });

    totalSubmitted += result.submitted;
    totalSkipped += result.skipped;
    totalErrors += result.errors;
    totalEmpty += result.empty;

    for (const [
      rowNumber,
      resolvedLegacyId,
    ] of result.rowResolutions.entries()) {
      rowResolutions.set(rowNumber, resolvedLegacyId);
    }

    // Periodic memory checkpoints.
    if (chunkNumber % 10 === 0 || chunkNumber === totalChunks) {
      logMemory(`After chunk ${chunkNumber}/${totalChunks}`);
    }
  }

  // ---- Update Testcase_Item sheet ----
  await writeResolvedLegacyIdColumn({
    worksheet,
    rowResolutions,
  });

  // ---- Rewrite Testcase_Remediate.SubClassId ----
  try {
    await rewriteRemediateSubClassIds({
      workbook,
      rowResolutions,
      originalTcIdByRow,
    });
  } catch (error) {
    console.error(
      "❌ Failed to rewrite Testcase_Remediate.SubClassId:",
      error.message,
    );
  }

  // ---- Save workbook ----
  try {
    await workbook.xlsx.writeFile(CONFIG.EXCEL_FILE);

    debug("xlsx updated", {
      file: path.resolve(CONFIG.EXCEL_FILE),
      rowsWithResolution: rowResolutions.size,
    });
  } catch (error) {
    console.error("❌ Failed to write xlsx:", error.message);
  }

  logMemory("After Excel workbook write");

  // ---- Reports ----
  await writeDuplicateReport();
  await writeMappingReport(rowResolutions);

  // ---- Cache summary ----
  console.log(
    `\n🧠 Cache summary | ` +
      `assessmentTypes: ${assessmentTypeCache.size} | ` +
      `groups: ${testcaseGroupCache.size} | ` +
      `environments: ${environmentCache.size} | ` +
      `assetTypes: ${assetTypeCache.size}`,
  );

  console.log(
    `\n✅ Testcase-item migration completed | ` +
      `Chunks: ${totalChunks} | ` +
      `Submitted: ${totalSubmitted} | ` +
      `Skipped: ${totalSkipped} | ` +
      `Errors: ${totalErrors} | ` +
      `Empty: ${totalEmpty} | ` +
      `Resolved: ${rowResolutions.size}`,
  );

  debug("Migration completed", {
    totalChunks,
    totalSubmitted,
    totalSkipped,
    totalErrors,
    totalEmpty,
    rowResolutionsSize: rowResolutions.size,
    duplicateGroups: existingByLegacyId.size,
    skippedDueToDuplicate: skippedDueToDuplicate.length,
    cacheSizes: {
      assessmentTypes: assessmentTypeCache.size,
      groups: testcaseGroupCache.size,
      environments: environmentCache.size,
      assetTypes: assetTypeCache.size,
    },
  });
}

// ---------------------------------------------------------------------------
// 21. ENTRYPOINT
// ---------------------------------------------------------------------------
async function main() {
  try {
    await readExcelAndCallApi();
  } catch (error) {
    console.error("❌ Migration failed:", error.message);

    debug("FATAL migration error", {
      message: error.message,
      stack: error.stack,
    });

    process.exitCode = 1;
  } finally {
    await closeDebugStream();
  }
}

main();

// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================

// // ============================================================================
// // SAMPA Testcase-Item Migration Script
// //
// // - Reads Testcase_Item sheet from test2.xlsx
// // - Loads existing testcase items from DB (builds nameFa duplicate index)
// // - Sorts rows by tcId ascending so the SMALLEST tcId wins on dupes
// // - Dedupes within Excel by normalized nameFa
// // - POST /admin/test-case/item to create each surviving row
// // - Writes ResolvedLegacyId column back into test2.xlsx
// // - Writes duplicate report
// //
// // ★ NEW: After the Testcase_Item sheet is updated, the script also rewrites
// //        the `SubClassId` column in the `Testcase_Remediate` sheet so that
// //        every content/remediate row that points to a SKIPPED testcase item
// //        (i.e. one that was deduped away and never saved) is redirected to
// //        the tcId of the item that WAS saved. This keeps downstream content
// //        and remediate migrations in sync.
// //
// // Reference-data caching:
// //   - Each unique layer / group / environment / asset type is fetched ONCE
// //   - Cuts API calls from ~48,000 to ~200 for a 12,000-row run
// //   - Eliminates 502 Bad Gateway caused by nginx rate limits
// // ============================================================================

// const ExcelJS = require("exceljs");
// const https = require("https");
// const fs = require("fs");
// const fsp = fs.promises;
// const path = require("path");
// const crypto = require("crypto");
// const axios = require("axios");

// // ---------------------------------------------------------------------------
// // 1. CONFIG
// // ---------------------------------------------------------------------------
// const CONFIG = {
//   BASE_URL: "https://sampa-api-development.secuscope.iranet.net",
//   EXCEL_FILE: process.env.EXCEL_FILE || "./test2.xlsx",
//   SHEET_ITEM: "Testcase_Item",

//   // 👈 NEW: the sheet whose SubClassId must be rewritten for skipped items
//   SHEET_REMEDIATE: "Testcase_Remediate",

//   OUTPUT_COLUMN: "ResolvedLegacyId",

//   COLUMNS: {
//     tcId: ["tcId", "TcId", "TCID", "LegacyId", "legacyId"],
//     testCaseId: [
//       "testCaseId",
//       "TestCaseId",
//       "TestCaseID",
//       "TestcaseId",
//       "SubClassId",
//       "subClassId",
//     ],
//     name: ["name", "Name"],
//     nameFa: ["nameFa", "NameFa", "name_fa"],
//     testcaseGroupId: ["testcaseGroupId"],
//     Layer: ["Layer", "layer"],
//     isEnabled: ["isEnabled"],
//     isOptional: ["isOptional"],
//     isMultiValue: ["isMultiValue"],
//     assetTestcase: ["assetTestcase"],
//     testcaseEnvironment: ["testcaseEnvironment"],
//   },

//   CHUNK_SIZE: 500,
//   RESET_LOG_FILES: true,

//   MAX_RETRIES: 5,
//   RETRY_BASE_MS: 2000,
//   HTTP_TIMEOUT: 90000,

//   API: {
//     TESTCASE_ITEM: "/sampa/api/v1/admin/test-case/item",
//     TESTCASE_ITEM_DM: "/sampa/api/v1/admin/test-case/item/data-migration",
//     TESTCASE_GROUP_DM: "/sampa/api/v1/admin/test-case/group/data-migration",
//     ASSESSMENT_TYPE: "/sampa/api/v1/admin/assessment-type",
//     ENVIRONMENT: "/sampa/api/v1/admin/environment",
//     ASSET_TYPE: "/sampa/api/v1/admin/asset-type",
//   },

//   LOOKUP_ALIASES: {
//     softwareproduct: ["softwareproduct", "softwareproduct", "spr"],
//     softwareservice: ["softwareservice", "softwareservice", "ssr"],
//   },
// };

// const RUN_ID = crypto.randomUUID();

// const LOG_DIR = process.cwd();
// const SUBMITTED_LOG_FILE = path.join(LOG_DIR, "submitted_requests.txt");
// const ERROR_LOG_FILE = path.join(LOG_DIR, "errored_requests.txt");
// const DEBUG_LOG_FILE = path.join(LOG_DIR, "debug_requests.txt");
// const DUPLICATE_REPORT_FILE = path.join(LOG_DIR, "duplicate_namefa_report.txt");
// const MAPPING_REPORT_FILE = path.join(
//   LOG_DIR,
//   `resolved-legacy-id-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
// );

// // ---------------------------------------------------------------------------
// // 2. AUTH
// // ---------------------------------------------------------------------------
// const ADMIN_TOKEN =
//   "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDQwNDg5Zi0yOTVhLTQzOWEtYjExNi0wZDY5NTY4NmE1NTAiLCJpYXQiOjE3OTY0NTYzMzUsImV4cCI6MTc5NjU0MjczNX0.pJqkSDwgU0mJFYq-hQlh6y-H7X5SwQPRIXIVC4VMr6c";
// function getAuthHeaders() {
//   return {
//     accept: "application/json",
//     "Content-Type": "application/json",
//     Cookie: `admin_access_token=${ADMIN_TOKEN}`,
//   };
// }

// // ---------------------------------------------------------------------------
// // 3. HTTP
// // ---------------------------------------------------------------------------
// const httpsAgent = new https.Agent({
//   rejectUnauthorized: false,
//   keepAlive: true,
// });

// // ---------------------------------------------------------------------------
// // 4. IN-MEMORY CACHE
// // ---------------------------------------------------------------------------
// let allTestcaseItems = null;
// let nameFaIndex = null;

// const existingByLegacyId = new Map();
// const skippedDueToDuplicate = [];

// // ★ Reference-data caches — cut API calls from ~48k to ~200
// const assessmentTypeCache = new Map(); // key: normalizeForMatch(layer)
// const testcaseGroupCache = new Map(); // key: `${legacyId}::${assessmentTypeId}`
// const environmentCache = new Map(); // key: normalizeForMatch(envName)
// const assetTypeCache = new Map(); // key: normalizeForMatch(assetName)

// // ---------------------------------------------------------------------------
// // 5. NAME HELPERS
// // ---------------------------------------------------------------------------
// function buildTestcaseName(name, tcId) {
//   const safeName = name == null ? "" : String(name).trim();
//   const safeTcId = tcId == null ? "" : String(tcId).trim();
//   if (safeName && safeTcId) return `${safeName}-${safeTcId}`;
//   return safeName || safeTcId || "";
// }

// function normalizeNameFa(value) {
//   return String(value ?? "")
//     .replace(/[\u200B-\u200D\uFEFF]/g, " ")
//     .replace(/\u064A/g, "\u06CC")
//     .replace(/\u0643/g, "\u06A9")
//     .replace(/[\u0660-\u0669]/g, (d) =>
//       String.fromCharCode(d.charCodeAt(0) - 0x0660 + 0x30),
//     )
//     .replace(/[\u06F0-\u06F9]/g, (d) =>
//       String.fromCharCode(d.charCodeAt(0) - 0x06f0 + 0x30),
//     )
//     .replace(/\s+/g, " ")
//     .trim()
//     .toLowerCase();
// }

// /**
//  * Aggressive normalizer for cross-table matching.
//  * Strips ALL whitespace and lowercases — so "Software Product" === "SoftwareProduct".
//  */
// function normalizeForMatch(value) {
//   return String(value ?? "")
//     .replace(/\s+/g, "")
//     .trim()
//     .toLowerCase();
// }

// /**
//  * Find best match from items array, comparing normalized names across
//  * several fields (name, nameFa, code, nameEn). Falls back to aliases.
//  */
// function findBestMatch(
//   items,
//   target,
//   nameFields = ["name", "nameFa", "code", "nameEn"],
// ) {
//   if (!Array.isArray(items) || items.length === 0) return null;
//   const targetNorm = normalizeForMatch(target);
//   if (!targetNorm) return null;

//   // Pass 1 — exact normalized match on any field
//   for (const it of items) {
//     for (const f of nameFields) {
//       if (normalizeForMatch(it[f]) === targetNorm) return it;
//     }
//   }

//   // Pass 2 — alias fallback
//   const aliases = CONFIG.LOOKUP_ALIASES[targetNorm];
//   if (Array.isArray(aliases) && aliases.length > 0) {
//     const aliasSet = new Set(aliases.map(normalizeForMatch));
//     for (const it of items) {
//       for (const f of nameFields) {
//         if (aliasSet.has(normalizeForMatch(it[f]))) return it;
//       }
//     }
//   }

//   return null;
// }

// function legacyIdAsNumber(value) {
//   if (value == null || value === "") return Number.POSITIVE_INFINITY;
//   const n = Number(value);
//   return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
// }

// function compareByLegacyIdAsc(a, b) {
//   const na = legacyIdAsNumber(a?.legacyId ?? a?.tcId);
//   const nb = legacyIdAsNumber(b?.legacyId ?? b?.tcId);
//   if (na !== nb) return na - nb;
//   return String(a?.legacyId ?? a?.tcId ?? "").localeCompare(
//     String(b?.legacyId ?? b?.tcId ?? ""),
//   );
// }

// // ---------------------------------------------------------------------------
// // 6. SAFE JSON
// // ---------------------------------------------------------------------------
// function safeStringify(value) {
//   const seen = new WeakSet();
//   return JSON.stringify(
//     value,
//     (key, val) => {
//       if (typeof val === "object" && val !== null) {
//         if (seen.has(val)) return "[Circular]";
//         seen.add(val);
//       }
//       if (typeof val === "function") return "[Function]";
//       if (typeof val === "bigint") return val.toString();
//       return val;
//     },
//     2,
//   );
// }

// // ---------------------------------------------------------------------------
// // 7. LOGGING
// // ---------------------------------------------------------------------------
// function debug(message, data = null) {
//   const line = data
//     ? `[DEBUG ${new Date().toISOString()}] [run=${RUN_ID}] ${message} :: ${safeStringify(data)}`
//     : `[DEBUG ${new Date().toISOString()}] [run=${RUN_ID}] ${message}`;

//   console.log(line);

//   fsp
//     .appendFile(DEBUG_LOG_FILE, `${line}\n`, "utf8")
//     .catch((err) => console.error("Failed to write debug log:", err.message));
// }

// async function initializeLogFiles() {
//   if (!CONFIG.RESET_LOG_FILES) return;
//   await fsp.writeFile(SUBMITTED_LOG_FILE, "");
//   await fsp.writeFile(ERROR_LOG_FILE, "");
//   await fsp.writeFile(DEBUG_LOG_FILE, "");
//   await fsp.writeFile(DUPLICATE_REPORT_FILE, "");
// }

// async function appendToFile(filePath, content) {
//   try {
//     await fsp.appendFile(filePath, `${content}\n`, "utf8");
//   } catch (err) {
//     console.error(`❌ Failed to write to ${filePath}:`, err.message);
//   }
// }

// function formatLog(data) {
//   return [
//     "============================================================",
//     `Timestamp: ${new Date().toISOString()}`,
//     `Run: ${RUN_ID}`,
//     `Chunk: ${data.chunkNumber}`,
//     `Row: ${data.rowNumber}`,
//     `Name: ${data.name || ""}`,
//     `Legacy ID: ${data.legacyId || ""}`,
//     `Status: ${data.status || ""}`,
//     "",
//     "Payload:",
//     safeStringify(data.payload ?? {}),
//     "",
//     data.response ? `Response:\n${safeStringify(data.response)}` : "",
//     data.error ? `Error:\n${safeStringify(data.error)}` : "",
//     "============================================================",
//     "",
//   ].join("\n");
// }

// async function logSubmittedRequest({
//   chunkNumber,
//   rowNumber,
//   name,
//   legacyId,
//   payload,
//   response,
// }) {
//   await appendToFile(
//     SUBMITTED_LOG_FILE,
//     formatLog({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       status: "SUBMITTED",
//       payload,
//       response,
//     }),
//   );
// }

// async function logErroredRequest({
//   chunkNumber,
//   rowNumber,
//   name,
//   legacyId,
//   payload,
//   error,
// }) {
//   const errorData = {
//     message: error?.message,
//     stack: error?.stack,
//     status: error?.response?.status,
//     response: error?.response?.data,
//     code: error?.code,
//   };
//   await appendToFile(
//     ERROR_LOG_FILE,
//     formatLog({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       status: "ERROR",
//       payload,
//       error: errorData,
//     }),
//   );
// }

// // ---------------------------------------------------------------------------
// // 8. RETRY WRAPPER (with jitter)
// // ---------------------------------------------------------------------------
// function isRetriable(err) {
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

// async function withRetry(fn, label) {
//   let attempt = 0;
//   while (attempt <= CONFIG.MAX_RETRIES) {
//     try {
//       return await fn();
//     } catch (err) {
//       const canRetry = attempt < CONFIG.MAX_RETRIES && isRetriable(err);
//       if (!canRetry) throw err;

//       const jitter = Math.floor(Math.random() * 1000);
//       const wait = CONFIG.RETRY_BASE_MS * 2 ** attempt + jitter;

//       debug(`${label} failed, retrying in ${wait}ms`, {
//         status: err?.response?.status,
//         message: err?.message,
//         attempt: attempt + 1,
//         maxAttempts: CONFIG.MAX_RETRIES + 1,
//       });
//       await new Promise((r) => setTimeout(r, wait));
//       attempt++;
//     }
//   }
//   throw new Error(`Retry loop exhausted for ${label}`);
// }

// // ---------------------------------------------------------------------------
// // 9. HELPERS
// // ---------------------------------------------------------------------------
// function toBoolean(value) {
//   if (typeof value === "boolean") return value;
//   if (typeof value === "string") {
//     return value.trim().toLowerCase() === "true";
//   }
//   return Boolean(value);
// }

// function normalizeHeader(value) {
//   return String(value ?? "")
//     .replace(/\u00A0/g, " ")
//     .replace(/\s+/g, " ")
//     .trim();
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

// function canonicalFromAliases(aliases, lookup) {
//   for (const alias of aliases) {
//     const key = normalizeHeader(alias);
//     if (lookup[key] !== undefined) return lookup[key];
//   }
//   return undefined;
// }

// /**
//  * Unwrap a paginated API response into a plain array.
//  * Handles: { data: { data: [] } }, { data: { items: [] } }, { data: [] }, []
//  */
// function unwrapArrayResponse(response) {
//   const d = response?.data;
//   if (Array.isArray(d)) return d;
//   if (Array.isArray(d?.data)) return d.data;
//   if (Array.isArray(d?.data?.data)) return d.data.data;
//   if (Array.isArray(d?.data?.items)) return d.data.items;
//   if (Array.isArray(d?.items)) return d.items;
//   return [];
// }

// // ---------------------------------------------------------------------------
// // 10. TESTCASE ITEM CACHE — LOAD ONCE
// // ---------------------------------------------------------------------------
// async function loadAllTestcaseItems() {
//   if (allTestcaseItems) return allTestcaseItems;

//   const pageSize = 500;
//   let skip = 0;
//   let total = Infinity;
//   const all = [];

//   while (skip < total) {
//     const res = await withRetry(
//       () =>
//         axios.get(`${CONFIG.BASE_URL}${CONFIG.API.TESTCASE_ITEM_DM}`, {
//           params: { skip, take: pageSize },
//           headers: getAuthHeaders(),
//           httpsAgent,
//           timeout: CONFIG.HTTP_TIMEOUT,
//         }),
//       "GET admin/test-case/item/data-migration",
//     );

//     const payload = res.data?.data;
//     const items = payload?.data;
//     total = payload?.count ?? 0;

//     if (!Array.isArray(items) || items.length === 0) break;

//     for (const it of items) {
//       all.push({
//         id: it.id,
//         name: it.name,
//         nameFa: it.nameFa,
//         legacyId: it.legacyId,
//       });
//     }

//     skip += items.length;
//     console.log(
//       `   … loaded ${all.length}/${total} testcase items for duplicate lookup`,
//     );
//   }

//   allTestcaseItems = all;
//   buildNameFaIndex();

//   debug("loadAllTestcaseItems → done", {
//     totalLoaded: all.length,
//     reportedTotal: total,
//   });

//   return allTestcaseItems;
// }

// function buildNameFaIndex() {
//   nameFaIndex = new Map();
//   for (const it of allTestcaseItems ?? []) {
//     const k = normalizeNameFa(it.nameFa);
//     if (!k) continue;
//     const existing = nameFaIndex.get(k);
//     if (!existing) {
//       nameFaIndex.set(k, it);
//       continue;
//     }
//     if (compareByLegacyIdAsc(it, existing) < 0) {
//       nameFaIndex.set(k, it);
//     }
//   }
// }

// function findExistingTestcaseByNameFa(nameFa) {
//   if (!nameFaIndex) return null;
//   return nameFaIndex.get(normalizeNameFa(nameFa)) || null;
// }

// function addTestcaseToCache({ id, name, nameFa, legacyId }) {
//   if (!allTestcaseItems) return;
//   const item = { id, name, nameFa, legacyId };
//   allTestcaseItems.push(item);

//   const k = normalizeNameFa(nameFa);
//   if (!k || !nameFaIndex) return;

//   const existing = nameFaIndex.get(k);
//   if (!existing || compareByLegacyIdAsc(item, existing) < 0) {
//     nameFaIndex.set(k, item);
//   }
// }

// // ---------------------------------------------------------------------------
// // 11. API LOOKUPS — cached, client-side filtering
// // ---------------------------------------------------------------------------

// // ─── assessment-type ───
// async function getAssessmentType(name) {
//   const target = String(name ?? "").trim();
//   if (!target) return null;

//   const cacheKey = normalizeForMatch(target);
//   if (assessmentTypeCache.has(cacheKey)) {
//     const cached = assessmentTypeCache.get(cacheKey);
//     debug("getAssessmentType → cache hit", {
//       requested: target,
//       hit: cached ? "found" : "not-found",
//     });
//     return cached;
//   }

//   try {
//     const response = await withRetry(
//       () =>
//         axios.get(`${CONFIG.BASE_URL}${CONFIG.API.ASSESSMENT_TYPE}`, {
//           params: { skip: 0, take: 1000 },
//           headers: getAuthHeaders(),
//           httpsAgent,
//           timeout: CONFIG.HTTP_TIMEOUT,
//         }),
//       "GET admin/assessment-type",
//     );

//     const items = unwrapArrayResponse(response);
//     if (!Array.isArray(items) || items.length === 0) {
//       debug("getAssessmentType → empty response (cached as null)", {
//         requested: target,
//       });
//       assessmentTypeCache.set(cacheKey, null);
//       return null;
//     }

//     const match = findBestMatch(items, target);
//     if (!match) {
//       debug("getAssessmentType → no match (cached as null)", {
//         requested: target,
//         totalReturned: items.length,
//         availableNames: items
//           .map((it) => it.name)
//           .filter(Boolean)
//           .slice(0, 50),
//       });
//       assessmentTypeCache.set(cacheKey, null);
//       return null;
//     }

//     debug("getAssessmentType → resolved (cached for future rows)", {
//       requested: target,
//       resolved: { id: match.id, name: match.name },
//     });
//     assessmentTypeCache.set(cacheKey, match);
//     return match;
//   } catch (error) {
//     debug("getAssessmentType → error (NOT cached — will retry on next row)", {
//       requested: target,
//       status: error.response?.status,
//       message: error.message,
//     });
//     return null;
//   }
// }

// // ─── testcase group ───
// async function getTestcaseGroup(legacyId, assessmentTypeId) {
//   const legacyIdStr = String(legacyId ?? "").trim();
//   const assessmentTypeIdStr = String(assessmentTypeId ?? "").trim();
//   if (!legacyIdStr) return null;

//   const cacheKey = `${legacyIdStr}::${assessmentTypeIdStr}`;
//   if (testcaseGroupCache.has(cacheKey)) {
//     const cached = testcaseGroupCache.get(cacheKey);
//     debug("getTestcaseGroup → cache hit", {
//       legacyId: legacyIdStr,
//       hit: cached ? "found" : "not-found",
//     });
//     return cached;
//   }

//   try {
//     const response = await withRetry(
//       () =>
//         axios.get(`${CONFIG.BASE_URL}${CONFIG.API.TESTCASE_GROUP_DM}`, {
//           params: {
//             skip: 0,
//             take: 1000,
//             assessmentTypeId: assessmentTypeIdStr,
//           },
//           headers: getAuthHeaders(),
//           httpsAgent,
//           timeout: CONFIG.HTTP_TIMEOUT,
//         }),
//       "GET admin/test-case/group/data-migration",
//     );

//     const items = unwrapArrayResponse(response);
//     if (!Array.isArray(items) || items.length === 0) {
//       testcaseGroupCache.set(cacheKey, null);
//       return null;
//     }

//     const match = items.find(
//       (it) => String(it.legacyId ?? "").trim() === legacyIdStr,
//     );

//     if (!match) {
//       debug("getTestcaseGroup → legacyId not found (cached as null)", {
//         legacyId: legacyIdStr,
//         assessmentTypeId: assessmentTypeIdStr,
//         totalReturned: items.length,
//         availableLegacyIds: items
//           .map((it) => it.legacyId)
//           .filter(Boolean)
//           .slice(0, 100),
//       });
//       testcaseGroupCache.set(cacheKey, null);
//       return null;
//     }

//     debug("getTestcaseGroup → resolved (cached for future rows)", {
//       legacyId: legacyIdStr,
//       resolved: { id: match.id, name: match.name },
//     });
//     testcaseGroupCache.set(cacheKey, match);
//     return match;
//   } catch (error) {
//     debug("getTestcaseGroup → error (NOT cached)", {
//       legacyId: legacyIdStr,
//       status: error.response?.status,
//       message: error.message,
//     });
//     return null;
//   }
// }

// // ─── environment ───
// async function getEnvironment(name) {
//   const target = String(name ?? "").trim();
//   if (!target) return null;

//   const cacheKey = normalizeForMatch(target);
//   if (environmentCache.has(cacheKey)) {
//     const cached = environmentCache.get(cacheKey);
//     debug("getEnvironment → cache hit", {
//       requested: target,
//       hit: cached ? "found" : "not-found",
//     });
//     return cached;
//   }

//   try {
//     const response = await withRetry(
//       () =>
//         axios.get(`${CONFIG.BASE_URL}${CONFIG.API.ENVIRONMENT}`, {
//           params: { skip: 0, take: 1000 },
//           headers: getAuthHeaders(),
//           httpsAgent,
//           timeout: CONFIG.HTTP_TIMEOUT,
//         }),
//       "GET admin/environment",
//     );

//     const items = unwrapArrayResponse(response);
//     if (!Array.isArray(items) || items.length === 0) {
//       environmentCache.set(cacheKey, null);
//       return null;
//     }

//     const match = findBestMatch(items, target);
//     if (!match) {
//       debug("getEnvironment → no match (cached as null)", {
//         requested: target,
//         totalReturned: items.length,
//         availableNames: items
//           .map((it) => it.name)
//           .filter(Boolean)
//           .slice(0, 50),
//       });
//       environmentCache.set(cacheKey, null);
//       return null;
//     }

//     debug("getEnvironment → resolved (cached for future rows)", {
//       requested: target,
//       resolved: { id: match.id, name: match.name },
//     });
//     environmentCache.set(cacheKey, match);
//     return match;
//   } catch (error) {
//     debug("getEnvironment → error (NOT cached)", {
//       requested: target,
//       status: error.response?.status,
//       message: error.message,
//     });
//     return null;
//   }
// }

// // ─── asset type ───
// async function getAssetType(name) {
//   const target = String(name ?? "").trim();
//   if (!target) return null;

//   const cacheKey = normalizeForMatch(target);
//   if (assetTypeCache.has(cacheKey)) {
//     const cached = assetTypeCache.get(cacheKey);
//     debug("getAssetType → cache hit", {
//       requested: target,
//       hit: cached ? "found" : "not-found",
//     });
//     return cached;
//   }

//   try {
//     const response = await withRetry(
//       () =>
//         axios.get(`${CONFIG.BASE_URL}${CONFIG.API.ASSET_TYPE}`, {
//           params: { skip: 0, take: 1000 },
//           headers: getAuthHeaders(),
//           httpsAgent,
//           timeout: CONFIG.HTTP_TIMEOUT,
//         }),
//       "GET admin/asset-type",
//     );

//     const items = unwrapArrayResponse(response);
//     if (!Array.isArray(items) || items.length === 0) {
//       assetTypeCache.set(cacheKey, null);
//       return null;
//     }

//     const match = findBestMatch(items, target);
//     if (!match) {
//       debug("getAssetType → no match (cached as null)", {
//         requested: target,
//         requestedNormalized: normalizeForMatch(target),
//         totalReturned: items.length,
//         availableItems: items.map((it) => ({
//           id: it.id,
//           name: it.name,
//           nameFa: it.nameFa,
//           code: it.code,
//         })),
//       });
//       assetTypeCache.set(cacheKey, null);
//       return null;
//     }

//     debug("getAssetType → resolved (cached for future rows)", {
//       requested: target,
//       resolved: {
//         id: match.id,
//         name: match.name,
//         nameFa: match.nameFa,
//         code: match.code,
//       },
//     });
//     assetTypeCache.set(cacheKey, match);
//     return match;
//   } catch (error) {
//     debug("getAssetType → error (NOT cached)", {
//       requested: target,
//       status: error.response?.status,
//       message: error.message,
//     });
//     return null;
//   }
// }

// async function getEnvironmentIds(value) {
//   if (!value) return [];
//   const names = String(value)
//     .split(",")
//     .map((n) => n.trim().replace(/^["']|["']$/g, ""))
//     .filter(Boolean);

//   const ids = [];
//   const missing = [];
//   for (const n of names) {
//     const env = await getEnvironment(n);
//     if (!env) {
//       missing.push(n);
//       continue;
//     }
//     ids.push(env.id);
//   }
//   if (missing.length > 0) {
//     debug("getEnvironmentIds → some names missing", {
//       requested: names,
//       resolved: ids.length,
//       missing,
//     });
//   }
//   return ids;
// }

// async function getAssetTypeIds(value) {
//   if (!value) return [];
//   const names = String(value)
//     .split(",")
//     .map((n) => n.trim().replace(/^["']|["']$/g, ""))
//     .filter(Boolean);

//   const ids = [];
//   const missing = [];
//   for (const n of names) {
//     const at = await getAssetType(n);
//     if (!at) {
//       missing.push(n);
//       continue;
//     }
//     ids.push(at.id);
//   }
//   if (missing.length > 0) {
//     debug("getAssetTypeIds → some names missing", {
//       requested: names,
//       resolved: ids.length,
//       missing,
//     });
//   } else {
//     debug("getAssetTypeIds → all resolved", {
//       requested: names,
//       ids,
//     });
//   }
//   return ids;
// }

// // ---------------------------------------------------------------------------
// // 12. CREATE TESTCASE ITEM (POST)
// // ---------------------------------------------------------------------------
// async function createTestcase(payload) {
//   return await withRetry(
//     () =>
//       axios.post(`${CONFIG.BASE_URL}${CONFIG.API.TESTCASE_ITEM}`, payload, {
//         headers: getAuthHeaders(),
//         httpsAgent,
//         timeout: CONFIG.HTTP_TIMEOUT,
//       }),
//     `POST admin/test-case/item legacyId=${payload.legacyId}`,
//   );
// }

// // ---------------------------------------------------------------------------
// // 13. PROCESS ONE ROW
// // ---------------------------------------------------------------------------
// async function processRow({ testcase, rowNumber, chunkNumber }) {
//   const rawName = testcase?.name;
//   const tcId = testcase?.tcId;

//   const name = buildTestcaseName(rawName, tcId);
//   const legacyId = tcId;

//   let payload = null;

//   debug(`Row ${rowNumber} → starting`, {
//     rawName,
//     tcId,
//     finalName: name,
//     layer: testcase?.Layer,
//     testcaseGroupId: testcase?.testcaseGroupId,
//   });

//   try {
//     const nameFa = testcase.nameFa;
//     const layer = testcase.Layer;
//     const testcaseGroupLegacyId = testcase.testcaseGroupId;

//     if (!nameFa || String(nameFa).trim() === "") {
//       throw new Error(`Row ${rowNumber} has empty nameFa — cannot dedupe`);
//     }

//     const trimmedNameFa = String(nameFa).trim();

//     const exactMatch = findExistingTestcaseByNameFa(trimmedNameFa);
//     if (exactMatch) {
//       const existingLegacyId = String(exactMatch.legacyId ?? "(unknown)");
//       const incomingLegacyId = String(tcId ?? "");
//       const incomingWins =
//         compareByLegacyIdAsc(
//           { legacyId: incomingLegacyId },
//           { legacyId: existingLegacyId },
//         ) < 0;

//       debug(`Row ${rowNumber} → SKIPPING (nameFa exists in DB)`, {
//         existingId: exactMatch.id,
//         existingLegacyId,
//         incomingLegacyId,
//         incomingWouldWinIfNotForDb: incomingWins,
//       });

//       await appendToFile(
//         SUBMITTED_LOG_FILE,
//         formatLog({
//           chunkNumber,
//           rowNumber,
//           name,
//           legacyId,
//           status: "SKIPPED_DUPLICATE_NAMEFA",
//           payload: {
//             existingId: exactMatch.id,
//             existingNameFa: exactMatch.nameFa,
//             existingLegacyId,
//             incomingLegacyId,
//             incomingWouldWinIfNotForDb: incomingWins,
//             incomingNameFa: trimmedNameFa,
//           },
//         }),
//       );

//       if (!existingByLegacyId.has(existingLegacyId)) {
//         existingByLegacyId.set(existingLegacyId, {
//           existingName: exactMatch.name,
//           existingNameFa: exactMatch.nameFa,
//           duplicates: [],
//         });
//       }
//       existingByLegacyId.get(existingLegacyId).duplicates.push({
//         incomingLegacyId,
//         incomingName: name,
//         incomingNameFa: trimmedNameFa,
//         rowNumber,
//       });
//       skippedDueToDuplicate.push({
//         legacyId: incomingLegacyId,
//         nameFa: trimmedNameFa,
//         matchedExistingLegacyId: existingLegacyId,
//         rowNumber,
//       });

//       return {
//         status: "skipped",
//         name,
//         resolvedLegacyId: existingLegacyId,
//         incomingLegacyId, // 👈 NEW — used by rewriteRemediateSubClassIds
//       };
//     }

//     const assessmentType = await getAssessmentType(layer);
//     if (!assessmentType) {
//       throw new Error(`Assessment type not found for layer "${layer}"`);
//     }

//     const testcaseGroup = await getTestcaseGroup(
//       testcaseGroupLegacyId,
//       assessmentType.id,
//     );
//     if (!testcaseGroup) {
//       throw new Error(`Testcase group "${testcaseGroupLegacyId}" not found`);
//     }

//     const environmentIds = await getEnvironmentIds(
//       testcase.testcaseEnvironment,
//     );
//     const assetTypeIds = await getAssetTypeIds(testcase.assetTestcase);

//     const isEnabled = toBoolean(testcase.isEnabled);
//     const isOptional = toBoolean(testcase.isOptional);
//     const isMultiValue = toBoolean(testcase.isMultiValue);

//     payload = {
//       name,
//       nameFa: trimmedNameFa,
//       legacyId: String(legacyId),
//       assessmentTypeId: assessmentType.id,
//       testcaseGroupId: testcaseGroup.id,
//       isEnabled,
//       isOptional,
//       isMultiValue,
//       environmentIds,
//       assetTypeIds,
//     };

//     const response = await createTestcase(payload);

//     const createdId =
//       response.data?.data?.id ??
//       response.data?.id ??
//       response.data?.data?.data?.id ??
//       response.data?.data?.data?.[0]?.id ??
//       null;

//     addTestcaseToCache({
//       id: createdId,
//       name: payload.name,
//       nameFa: payload.nameFa,
//       legacyId: payload.legacyId,
//     });

//     await logSubmittedRequest({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       payload,
//       response: response.data,
//     });

//     debug(`Row ${rowNumber} → SUBMITTED`, {
//       createdId,
//       assetTypeIds,
//       environmentIds,
//     });

//     return {
//       status: "submitted",
//       name,
//       resolvedLegacyId: String(legacyId),
//       incomingLegacyId: String(legacyId),
//       createdId,
//     };
//   } catch (error) {
//     debug(`Row ${rowNumber} → ERROR`, {
//       message: error.message,
//       status: error.response?.status,
//       data: error.response?.data,
//     });

//     await logErroredRequest({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       payload,
//       error,
//     });

//     throw error;
//   }
// }

// // ---------------------------------------------------------------------------
// // 14. CHUNK PROCESSING
// // ---------------------------------------------------------------------------
// async function processChunk({
//   rows,
//   chunkNumber,
//   totalChunks,
//   originalTcIdByRow, // 👈 NEW — shared with caller
// }) {
//   let submitted = 0;
//   let skipped = 0;
//   let errors = 0;
//   let empty = 0;

//   const rowResolutions = new Map();

//   for (const item of rows) {
//     const { testcase, rowNumber } = item;

//     const rawName = testcase?.name;
//     const tcId = testcase?.tcId;

//     if (!rawName && !tcId) {
//       debug(`Row ${rowNumber} → EMPTY NAME AND TCID`);
//       await logErroredRequest({
//         chunkNumber,
//         rowNumber,
//         name: "(empty)",
//         legacyId: tcId,
//         payload: testcase,
//         error: new Error("Row has empty name and tcId"),
//       });
//       empty++;
//       continue;
//     }

//     try {
//       const result = await processRow({ testcase, rowNumber, chunkNumber });
//       if (result.status === "submitted") submitted++;
//       else if (result.status === "skipped") skipped++;

//       if (result.resolvedLegacyId !== undefined) {
//         rowResolutions.set(rowNumber, result.resolvedLegacyId);
//       }

//       // 👈 NEW — track the original tcId for the rewrite pass
//       if (result.incomingLegacyId !== undefined) {
//         originalTcIdByRow.set(rowNumber, result.incomingLegacyId);
//       }
//     } catch (error) {
//       console.error(
//         `❌ Row ${rowNumber} (chunk ${chunkNumber}) failed: ${error.message}`,
//       );
//       errors++;
//     }
//   }

//   console.log(
//     `📦 Chunk ${chunkNumber}/${totalChunks} processed | ` +
//       `Rows: ${rows[0]?.rowNumber ?? "-"}-${
//         rows[rows.length - 1]?.rowNumber ?? "-"
//       } | Submitted: ${submitted} | Skipped: ${skipped} | Errors: ${errors} | Empty: ${empty}`,
//   );

//   return { submitted, skipped, errors, empty, rowResolutions };
// }

// // ---------------------------------------------------------------------------
// // 15. DUPLICATE REPORT
// // ---------------------------------------------------------------------------
// async function writeDuplicateReport() {
//   const lines = [];
//   lines.push("============================================================");
//   lines.push(`Duplicate (nameFa) Report — ${new Date().toISOString()}`);
//   lines.push(`Run: ${RUN_ID}`);
//   lines.push("============================================================");
//   lines.push("");
//   lines.push(
//     `Total existing legacyIds with duplicates: ${existingByLegacyId.size}`,
//   );
//   lines.push(
//     `Total skipped (duplicate) incoming legacyIds: ${skippedDueToDuplicate.length}`,
//   );
//   lines.push("");
//   lines.push("Rule: LOWER legacyId is kept; HIGHER legacyId is skipped.");
//   lines.push("");

//   lines.push("------------------------------------------------------------");
//   lines.push("GROUPED BY EXISTING legacyId (the legacyId that was KEPT)");
//   lines.push("------------------------------------------------------------");

//   const sortedExisting = [...existingByLegacyId.entries()].sort((a, b) =>
//     a[0].localeCompare(b[0], undefined, { numeric: true }),
//   );

//   for (const [existingLegacyId, info] of sortedExisting) {
//     lines.push("");
//     lines.push(`### Existing legacyId (KEPT): ${existingLegacyId}`);
//     lines.push(`    Existing name:            ${info.existingName || ""}`);
//     lines.push(`    Existing nameFa:          ${info.existingNameFa || ""}`);
//     lines.push(`    Duplicated incoming count: ${info.duplicates.length}`);
//     lines.push(`    Incoming legacyIds that were skipped:`);

//     const sortedDupes = [...info.duplicates].sort((a, b) =>
//       a.incomingLegacyId.localeCompare(b.incomingLegacyId, undefined, {
//         numeric: true,
//       }),
//     );

//     for (const d of sortedDupes) {
//       lines.push(
//         `      - legacyId=${d.incomingLegacyId} | name="${d.incomingName || ""}" | nameFa="${d.incomingNameFa}" | row=${d.rowNumber}`,
//       );
//     }
//   }

//   lines.push("");
//   lines.push("------------------------------------------------------------");
//   lines.push("FLAT LIST — Incoming legacyIds SKIPPED (higher legacyId lost)");
//   lines.push("------------------------------------------------------------");

//   const sortedSkipped = [...skippedDueToDuplicate].sort((a, b) =>
//     a.legacyId.localeCompare(b.legacyId, undefined, { numeric: true }),
//   );

//   for (const s of sortedSkipped) {
//     lines.push(
//       `legacyId=${s.legacyId} | keptExistingLegacyId=${s.matchedExistingLegacyId} | nameFa="${s.nameFa}" | row=${s.rowNumber}`,
//     );
//   }
//   if (sortedSkipped.length === 0) lines.push("(none)");

//   lines.push("");
//   lines.push("============================================================");

//   await appendToFile(DUPLICATE_REPORT_FILE, lines.join("\n"));
//   console.log(`\n📄 Duplicate report written to ${DUPLICATE_REPORT_FILE}`);
// }

// // ---------------------------------------------------------------------------
// // 16. WRITE ResolvedLegacyId BACK INTO test2.xlsx (Testcase_Item sheet)
// // ---------------------------------------------------------------------------
// async function writeResolvedLegacyIdColumn({ worksheet, rowResolutions }) {
//   if (!worksheet) {
//     debug("Cannot write ResolvedLegacyId — worksheet missing");
//     return;
//   }

//   const headerRow = worksheet.getRow(1);
//   let lastCol = 0;
//   headerRow.eachCell((cell, colNumber) => {
//     if (colNumber > lastCol) lastCol = colNumber;
//   });
//   const outCol = lastCol + 1;

//   headerRow.getCell(outCol).value = CONFIG.OUTPUT_COLUMN;

//   let updated = 0;
//   for (const [rowNumber, resolvedLegacyId] of rowResolutions.entries()) {
//     const cell = worksheet.getRow(rowNumber).getCell(outCol);
//     cell.value = resolvedLegacyId ?? "";
//     if (resolvedLegacyId) updated++;
//   }

//   console.log(
//     `📝 Writing ${CONFIG.OUTPUT_COLUMN} column (${updated} rows) → ${CONFIG.EXCEL_FILE}`,
//   );
// }

// // ---------------------------------------------------------------------------
// // 16b. 👈 NEW — REWRITE Testcase_Remediate.SubClassId FOR SKIPPED ITEMS
// //
// // For every testcase item that was SKIPPED due to nameFa duplication:
// //   original tcId   = X  (never saved)
// //   resolvedLegacyId= Y  (the item that WAS saved)
// //
// // Every row in Testcase_Remediate whose SubClassId == X is rewritten to Y.
// // ---------------------------------------------------------------------------
// const REMEDIATE_SUBCLASSID_ALIASES = [
//   "SubClassId",
//   "subClassId",
//   "SubClassID",
//   "testCaseId",
//   "TestCaseId",
// ];

// async function rewriteRemediateSubClassIds({
//   workbook,
//   rowResolutions,
//   originalTcIdByRow,
// }) {
//   const remWs = workbook.getWorksheet(CONFIG.SHEET_REMEDIATE);
//   if (!remWs) {
//     console.warn(
//       `⚠ "${CONFIG.SHEET_REMEDIATE}" sheet not found in ${CONFIG.EXCEL_FILE} — skipping SubClassId rewrite.`,
//     );
//     return { rewritten: 0, sheetMissing: true };
//   }

//   // 1. Locate SubClassId column in Testcase_Remediate
//   const headerRow = remWs.getRow(1);
//   let subClassIdCol = null;
//   headerRow.eachCell((cell, colNumber) => {
//     if (subClassIdCol !== null) return;
//     const h = normalizeHeader(cell.value);
//     if (REMEDIATE_SUBCLASSID_ALIASES.includes(h)) {
//       subClassIdCol = colNumber;
//     }
//   });

//   if (!subClassIdCol) {
//     console.warn(
//       `⚠ No SubClassId column found in "${CONFIG.SHEET_REMEDIATE}". ` +
//         `Headers found: ${JSON.stringify(
//           (headerRow.values ?? []).slice(1).filter(Boolean),
//         )}`,
//     );
//     return { rewritten: 0, columnMissing: true };
//   }

//   // 2. Build skipped-tcId -> winner-tcId map (only where X !== Y)
//   const tcIdToResolved = new Map();
//   for (const [itemSheetRow, resolvedLegacyId] of rowResolutions.entries()) {
//     const originalTcId = originalTcIdByRow.get(itemSheetRow);
//     if (
//       originalTcId == null ||
//       resolvedLegacyId == null ||
//       String(originalTcId) === String(resolvedLegacyId)
//     ) {
//       continue;
//     }
//     tcIdToResolved.set(
//       String(originalTcId).trim(),
//       String(resolvedLegacyId).trim(),
//     );
//   }

//   if (tcIdToResolved.size === 0) {
//     console.log(
//       `ℹ No skipped testcase items found — nothing to rewrite in "${CONFIG.SHEET_REMEDIATE}".`,
//     );
//     return { rewritten: 0 };
//   }

//   console.log(
//     `🔁 Rewriting "${CONFIG.SHEET_REMEDIATE}".SubClassId — ` +
//       `${tcIdToResolved.size} deduped item(s) to remap…`,
//   );
//   console.log(
//     "   Sample remappings:",
//     Object.fromEntries([...tcIdToResolved.entries()].slice(0, 5)),
//   );

//   // 3. Walk all rows and rewrite
//   let rewritten = 0;
//   let scanned = 0;

//   remWs.eachRow((row, rowNumber) => {
//     if (rowNumber === 1) return;
//     scanned++;

//     const cell = row.getCell(subClassIdCol);
//     const raw = cellToString(cell.value).trim();
//     if (!raw) return;

//     const mapped = tcIdToResolved.get(raw);
//     if (!mapped || mapped === raw) return;

//     cell.value = mapped;
//     rewritten++;

//     if (rewritten <= 20) {
//       console.log(`   row ${rowNumber}: SubClassId ${raw} → ${mapped}`);
//     }
//   });

//   console.log(
//     `✅ Rewrote ${rewritten} SubClassId cell(s) in "${CONFIG.SHEET_REMEDIATE}" ` +
//       `(scanned ${scanned} data rows).`,
//   );
//   return { rewritten, scanned };
// }

// // ---------------------------------------------------------------------------
// // 17. MAPPING REPORT (JSON)
// // ---------------------------------------------------------------------------
// async function writeMappingReport(rowResolutions) {
//   const duplicates = [];
//   for (const [existingLegacyId, info] of existingByLegacyId.entries()) {
//     for (const d of info.duplicates) {
//       duplicates.push({
//         existingLegacyId,
//         existingNameFa: info.existingNameFa,
//         incomingLegacyId: d.incomingLegacyId,
//         incomingNameFa: d.incomingNameFa,
//         rowNumber: d.rowNumber,
//       });
//     }
//   }

//   const resolutions = [];
//   for (const [rowNumber, resolvedLegacyId] of rowResolutions.entries()) {
//     resolutions.push({ rowNumber, resolvedLegacyId });
//   }

//   const report = {
//     runId: RUN_ID,
//     timestamp: new Date().toISOString(),
//     duplicates,
//     resolutions,
//     skippedDueToDuplicate,
//   };

//   try {
//     await fsp.writeFile(
//       MAPPING_REPORT_FILE,
//       JSON.stringify(report, null, 2),
//       "utf8",
//     );
//     console.log(`📄 Mapping report written to ${MAPPING_REPORT_FILE}`);
//   } catch (err) {
//     console.error("Failed to write mapping report:", err.message);
//   }
// }

// // ---------------------------------------------------------------------------
// // 18. MAIN
// // ---------------------------------------------------------------------------
// async function readExcelAndCallApi() {
//   await initializeLogFiles();

//   // ── URL sanity check ──
//   debug("API URL sanity check", {
//     BASE_URL: CONFIG.BASE_URL,
//     TESTCASE_ITEM: CONFIG.API.TESTCASE_ITEM,
//     TESTCASE_ITEM_DM: CONFIG.API.TESTCASE_ITEM_DM,
//     TESTCASE_GROUP_DM: CONFIG.API.TESTCASE_GROUP_DM,
//     ASSESSMENT_TYPE: CONFIG.API.ASSESSMENT_TYPE,
//     ENVIRONMENT: CONFIG.API.ENVIRONMENT,
//     ASSET_TYPE: CONFIG.API.ASSET_TYPE,
//     fullItemDMUrl: `${CONFIG.BASE_URL}${CONFIG.API.TESTCASE_ITEM_DM}`,
//     fullGroupDMUrl: `${CONFIG.BASE_URL}${CONFIG.API.TESTCASE_GROUP_DM}`,
//   });

//   debug("Starting testcase-item migration", {
//     EXCEL_FILE: CONFIG.EXCEL_FILE,
//     SHEET_ITEM: CONFIG.SHEET_ITEM,
//     SHEET_REMEDIATE: CONFIG.SHEET_REMEDIATE,
//     OUTPUT_COLUMN: CONFIG.OUTPUT_COLUMN,
//   });

//   const workbook = new ExcelJS.Workbook();
//   await workbook.xlsx.readFile(CONFIG.EXCEL_FILE);

//   const worksheet = workbook.getWorksheet(CONFIG.SHEET_ITEM);
//   if (!worksheet) {
//     throw new Error(
//       `Worksheet "${CONFIG.SHEET_ITEM}" not found. Available: ${workbook.worksheets
//         .map((w) => w.name)
//         .join(", ")}`,
//     );
//   }

//   debug("Worksheet loaded", {
//     sheetName: worksheet.name,
//     rowCount: worksheet.rowCount,
//     columnCount: worksheet.columnCount,
//   });

//   // ---- Header ----
//   const headerRow = worksheet.getRow(1);
//   const rawHeaders = {};
//   headerRow.eachCell((cell, colNumber) => {
//     const h = normalizeHeader(cell.value);
//     if (h) rawHeaders[colNumber] = h;
//   });

//   const lookup = {};
//   for (const [c, h] of Object.entries(rawHeaders)) {
//     lookup[h] = Number(c);
//   }

//   const colMap = {};
//   const missing = [];
//   for (const [canonical, aliases] of Object.entries(CONFIG.COLUMNS)) {
//     const col = canonicalFromAliases(aliases, lookup);
//     if (col !== undefined) colMap[canonical] = col;
//     else missing.push(canonical);
//   }

//   debug("Header resolved", {
//     matched: Object.keys(colMap),
//     missing,
//     rawHeaders,
//   });

//   if (!colMap.tcId || !colMap.nameFa) {
//     throw new Error(
//       `Required columns missing from ${CONFIG.SHEET_ITEM}: tcId=${colMap.tcId}, nameFa=${colMap.nameFa}`,
//     );
//   }

//   // ---- Data rows ----
//   const rawRows = [];
//   for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
//     const row = worksheet.getRow(rowNumber);

//     const testcase = {};
//     for (const [canonical, col] of Object.entries(colMap)) {
//       testcase[canonical] = cellToString(row.getCell(col).value);
//     }

//     if (!testcase.tcId && !testcase.nameFa) continue;
//     rawRows.push({ rowNumber, testcase });
//   }

//   debug("Data rows collected", { totalRows: rawRows.length });

//   // ---- Sort ascending ----
//   rawRows.sort((a, b) =>
//     compareByLegacyIdAsc(
//       { legacyId: a.testcase?.tcId },
//       { legacyId: b.testcase?.tcId },
//     ),
//   );

//   // ---- Dedupe in Excel ----
//   const rows = [];
//   const seenNameFaInExcel = new Map();
//   const rowResolutions = new Map();
//   const originalTcIdByRow = new Map(); // 👈 NEW: rowNumber -> original tcId

//   for (const { rowNumber, testcase } of rawRows) {
//     const key = normalizeNameFa(testcase?.nameFa);

//     if (key && seenNameFaInExcel.has(key)) {
//       const kept = seenNameFaInExcel.get(key);
//       const currentLegacyId = String(testcase?.tcId ?? "");
//       const keptLegacyId = kept.legacyId;

//       const skipCurrent =
//         compareByLegacyIdAsc(
//           { legacyId: currentLegacyId },
//           { legacyId: keptLegacyId },
//         ) > 0;

//       if (!skipCurrent) {
//         debug(
//           `Row ${rowNumber} → nameFa collision but incoming is LOWER; replacing`,
//           { kept, currentLegacyId },
//         );
//         skippedDueToDuplicate.push({
//           legacyId: keptLegacyId,
//           nameFa: String(testcase?.nameFa ?? ""),
//           matchedExistingLegacyId: currentLegacyId,
//           rowNumber: kept.rowNumber,
//         });
//         rowResolutions.set(kept.rowNumber, currentLegacyId);
//         seenNameFaInExcel.set(key, { legacyId: currentLegacyId, rowNumber });
//         rows.push({ rowNumber, testcase });
//         rowResolutions.set(rowNumber, currentLegacyId);

//         // 👈 NEW — remember the original tcId of each row
//         originalTcIdByRow.set(kept.rowNumber, keptLegacyId);
//         originalTcIdByRow.set(rowNumber, currentLegacyId);
//         continue;
//       }

//       debug(
//         `Row ${rowNumber} → duplicate nameFa in Excel, HIGHER tcId, skipping`,
//         {
//           nameFa: testcase.nameFa,
//           keptLegacyId,
//           skippedLegacyId: currentLegacyId,
//         },
//       );

//       await appendToFile(
//         SUBMITTED_LOG_FILE,
//         formatLog({
//           chunkNumber: "-",
//           rowNumber,
//           name: buildTestcaseName(testcase?.name, testcase?.tcId),
//           legacyId: testcase?.tcId,
//           status: "SKIPPED_DUPLICATE_IN_EXCEL",
//           payload: {
//             nameFa: testcase.nameFa,
//             keptLegacyId,
//             skippedLegacyId: currentLegacyId,
//             keptRow: kept.rowNumber,
//           },
//         }),
//       );

//       skippedDueToDuplicate.push({
//         legacyId: currentLegacyId,
//         nameFa: String(testcase?.nameFa ?? ""),
//         matchedExistingLegacyId: keptLegacyId,
//         rowNumber,
//       });

//       rowResolutions.set(rowNumber, keptLegacyId);
//       // 👈 NEW
//       originalTcIdByRow.set(rowNumber, currentLegacyId);
//       continue;
//     }

//     if (key) {
//       seenNameFaInExcel.set(key, {
//         legacyId: String(testcase?.tcId ?? ""),
//         rowNumber,
//       });
//     }
//     rows.push({ rowNumber, testcase });
//     rowResolutions.set(rowNumber, String(testcase?.tcId ?? ""));
//     // 👈 NEW
//     originalTcIdByRow.set(rowNumber, String(testcase?.tcId ?? ""));
//   }

//   debug("Excel dedupe done", {
//     beforeDedupe: rawRows.length,
//     afterDedupe: rows.length,
//     skippedInExcel: rawRows.length - rows.length,
//   });

//   // ---- Preload existing ----
//   console.log("📥 Pre-loading existing testcase items …");
//   await loadAllTestcaseItems();
//   console.log(
//     `✅ Duplicate index ready (${allTestcaseItems.length} existing items).`,
//   );

//   // ---- Chunks ----
//   const totalChunks = Math.ceil(rows.length / CONFIG.CHUNK_SIZE);

//   let totalSubmitted = 0;
//   let totalSkipped = 0;
//   let totalErrors = 0;
//   let totalEmpty = 0;

//   for (let start = 0; start < rows.length; start += CONFIG.CHUNK_SIZE) {
//     const chunkNumber = Math.floor(start / CONFIG.CHUNK_SIZE) + 1;
//     const chunk = rows.slice(start, start + CONFIG.CHUNK_SIZE);

//     const result = await processChunk({
//       rows: chunk,
//       chunkNumber,
//       totalChunks,
//       originalTcIdByRow, // 👈 NEW
//     });

//     totalSubmitted += result.submitted;
//     totalSkipped += result.skipped;
//     totalErrors += result.errors;
//     totalEmpty += result.empty;

//     for (const [
//       rowNumber,
//       resolvedLegacyId,
//     ] of result.rowResolutions.entries()) {
//       rowResolutions.set(rowNumber, resolvedLegacyId);
//     }
//   }

//   // ---- Update Testcase_Item sheet (existing) ----
//   await writeResolvedLegacyIdColumn({ worksheet, rowResolutions });

//   // 👈 NEW — Rewrite Testcase_Remediate.SubClassId for skipped items
//   try {
//     await rewriteRemediateSubClassIds({
//       workbook,
//       rowResolutions,
//       originalTcIdByRow,
//     });
//   } catch (err) {
//     console.error(
//       "❌ Failed to rewrite Testcase_Remediate.SubClassId:",
//       err.message,
//     );
//   }

//   // ---- Save workbook (existing) ----
//   try {
//     await workbook.xlsx.writeFile(CONFIG.EXCEL_FILE);
//     debug("xlsx updated", {
//       file: path.resolve(CONFIG.EXCEL_FILE),
//       rowsWithResolution: rowResolutions.size,
//     });
//   } catch (err) {
//     console.error("❌ Failed to write xlsx:", err.message);
//   }

//   // ---- Reports ----
//   await writeDuplicateReport();
//   await writeMappingReport(rowResolutions);

//   // ---- Cache summary ----
//   console.log(
//     `\n🧠 Cache summary | ` +
//       `assessmentTypes: ${assessmentTypeCache.size} | ` +
//       `groups: ${testcaseGroupCache.size} | ` +
//       `environments: ${environmentCache.size} | ` +
//       `assetTypes: ${assetTypeCache.size}`,
//   );

//   console.log(
//     `\n✅ Testcase-item migration completed | ` +
//       `Chunks: ${totalChunks} | ` +
//       `Submitted: ${totalSubmitted} | ` +
//       `Skipped: ${totalSkipped} | ` +
//       `Errors: ${totalErrors} | ` +
//       `Empty: ${totalEmpty} | ` +
//       `Resolved: ${rowResolutions.size}`,
//   );

//   debug("Migration completed", {
//     totalChunks,
//     totalSubmitted,
//     totalSkipped,
//     totalErrors,
//     totalEmpty,
//     rowResolutionsSize: rowResolutions.size,
//     duplicateGroups: existingByLegacyId.size,
//     skippedDueToDuplicate: skippedDueToDuplicate.length,
//     cacheSizes: {
//       assessmentTypes: assessmentTypeCache.size,
//       groups: testcaseGroupCache.size,
//       environments: environmentCache.size,
//       assetTypes: assetTypeCache.size,
//     },
//   });
// }

// // ---------------------------------------------------------------------------
// // 19. ENTRYPOINT
// // ---------------------------------------------------------------------------
// readExcelAndCallApi().catch((error) => {
//   console.error("❌ Migration failed:", error.message);
//   debug("FATAL migration error", {
//     message: error.message,
//     stack: error.stack,
//   });
//   process.exitCode = 1;
// });

// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================

// const ExcelJS = require("exceljs");
// const axios = require("axios");
// const fs = require("node:fs/promises");

// const EXCEL_FILE = "./testcase-item.xlsx";
// const BASE_URL =
//   "https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/admin";
// ADMIN_TOKEN =
//   "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIyYTQwNTAwOS1kMWFhLTQyYTctYmVhYy0wMDY4MmQwNDczN2MiLCJpYXQiOjE3OTIyMjAzNjAsImV4cCI6MTc5NDgxMjM2MH0.YHvDpUK_y6v3IcktN2jVN7T9D9_DysFxq5tFdmMdDOU";

// const ASSESSMENT_TYPE_URL = `${BASE_URL}/assessment-type`;
// const TESTCASE_GROUP_URL = `${BASE_URL}/test-case/group`;
// const TESTCASE_ITEM_URL = `${BASE_URL}/test-case/item`;
// const ENVIRONMENT_URL = `${BASE_URL}/environment`;
// const ASSET_TYPE_URL = `${BASE_URL}/asset-type`;

// // ============================================================
// // CONFIG
// // ============================================================

// const https = require("https");

// const httpsAgent = new https.Agent({
//   rejectUnauthorized: false,
// });

// const CHUNK_SIZE = 50;

// const SUBMITTED_LOG_FILE = "./submitted_requests.txt";
// const ERROR_LOG_FILE = "./errored_requests.txt";
// const DEBUG_LOG_FILE = "./debug_requests.txt";
// const DUPLICATE_REPORT_FILE = "./duplicate_namefa_report.txt";

// const RESET_LOG_FILES = true;

// // ============================================================
// // IN-MEMORY CACHE + TRACKING
// // ============================================================

// // Full list of existing testcase items, loaded once before processing.
// // Kept in sync as new items are created during the run.
// // Array<{ id, name, nameFa, legacyId }>
// let allTestcaseItems = null;

// // Fast lookup index: Map<normalized nameFa, item>
// // If multiple items share the same normalized nameFa (existing DB dups),
// // we keep the one with the LOWEST legacyId (numeric) — see buildNameFaIndex.
// let nameFaIndex = null;

// // existingLegacyId -> { existingName, existingNameFa, duplicates: [...] }
// const existingByLegacyId = new Map();

// // [ { legacyId, nameFa, matchedExistingLegacyId, rowNumber } ]
// const skippedDueToDuplicate = [];

// // ============================================================
// // NAME BUILDER
// // ============================================================

// function buildTestcaseName(name, tcId) {
//   const safeName = name == null ? "" : String(name).trim();
//   const safeTcId = tcId == null ? "" : String(tcId).trim();

//   if (safeName && safeTcId) {
//     return `${safeName}-${safeTcId}`;
//   }

//   return safeName || safeTcId || "";
// }

// // ============================================================
// // nameFa NORMALIZER
// // ============================================================

// function normalizeNameFa(value) {
//   return String(value ?? "")
//     .replace(/[\u200B-\u200D\uFEFF]/g, " ")
//     .replace(/\u064A/g, "\u06CC")
//     .replace(/\u0643/g, "\u06A9")
//     .replace(/[\u0660-\u0669]/g, (d) =>
//       String.fromCharCode(d.charCodeAt(0) - 0x0660 + 0x30),
//     )
//     .replace(/[\u06F0-\u06F9]/g, (d) =>
//       String.fromCharCode(d.charCodeAt(0) - 0x06f0 + 0x30),
//     )
//     .replace(/\s+/g, " ")
//     .trim()
//     .toLowerCase();
// }

// // ============================================================
// // legacyId COMPARATOR
// // ▼ REFACTOR: all "which legacyId wins" decisions go through this.
// //   Lower numeric legacyId wins. Non-numeric / missing sort last.
// // ============================================================

// function legacyIdAsNumber(value) {
//   if (value == null || value === "") return Number.POSITIVE_INFINITY;
//   const n = Number(value);
//   return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
// }

// function compareByLegacyIdAsc(a, b) {
//   const na = legacyIdAsNumber(a?.legacyId ?? a?.tcId);
//   const nb = legacyIdAsNumber(b?.legacyId ?? b?.tcId);
//   if (na !== nb) return na - nb;
//   // Tie-break on raw string so ordering is stable
//   return String(a?.legacyId ?? a?.tcId ?? "").localeCompare(
//     String(b?.legacyId ?? b?.tcId ?? ""),
//   );
// }

// // ============================================================
// // DEBUG LOGGING
// // ============================================================

// function debug(message, data = null) {
//   const line = data
//     ? `[DEBUG ${new Date().toISOString()}] ${message} :: ${safeStringify(data)}`
//     : `[DEBUG ${new Date().toISOString()}] ${message}`;

//   console.log(line);
//   fs.appendFile(DEBUG_LOG_FILE, `${line}\n`, "utf8").catch((err) => {
//     console.error("Failed to write debug log:", err.message);
//   });
// }

// // ============================================================
// // SAFE JSON SERIALIZER
// // ============================================================

// function safeStringify(value) {
//   const seen = new WeakSet();

//   return JSON.stringify(
//     value,
//     (key, val) => {
//       if (typeof val === "object" && val !== null) {
//         if (seen.has(val)) return "[Circular]";
//         seen.add(val);
//       }
//       if (typeof val === "function") return "[Function]";
//       if (typeof val === "bigint") return val.toString();
//       return val;
//     },
//     2,
//   );
// }

// // ============================================================
// // FILE LOGGING
// // ============================================================

// async function initializeLogFiles() {
//   if (!RESET_LOG_FILES) return;

//   await fs.writeFile(SUBMITTED_LOG_FILE, "");
//   await fs.writeFile(ERROR_LOG_FILE, "");
//   await fs.writeFile(DEBUG_LOG_FILE, "");
//   await fs.writeFile(DUPLICATE_REPORT_FILE, "");
// }

// async function appendToFile(filePath, content) {
//   try {
//     await fs.appendFile(filePath, `${content}\n`, "utf8");
//   } catch (err) {
//     console.error(`❌ Failed to write to ${filePath}:`, err.message);
//     console.error("Content that failed to write:\n", content);
//   }
// }

// function formatLog(data) {
//   return [
//     "============================================================",
//     `Timestamp: ${new Date().toISOString()}`,
//     `Chunk: ${data.chunkNumber}`,
//     `Row: ${data.rowNumber}`,
//     `Name: ${data.name || ""}`,
//     `Legacy ID: ${data.legacyId || ""}`,
//     `Status: ${data.status || ""}`,
//     "",
//     "Payload:",
//     safeStringify(data.payload ?? {}),
//     "",
//     data.response ? `Response:\n${safeStringify(data.response)}` : "",
//     data.error ? `Error:\n${safeStringify(data.error)}` : "",
//     "============================================================",
//     "",
//   ].join("\n");
// }

// async function logSubmittedRequest({
//   chunkNumber,
//   rowNumber,
//   name,
//   legacyId,
//   payload,
//   response,
// }) {
//   await appendToFile(
//     SUBMITTED_LOG_FILE,
//     formatLog({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       status: "SUBMITTED",
//       payload,
//       response,
//     }),
//   );
// }

// async function logErroredRequest({
//   chunkNumber,
//   rowNumber,
//   name,
//   legacyId,
//   payload,
//   error,
// }) {
//   const errorData = {
//     message: error?.message,
//     stack: error?.stack,
//     status: error?.response?.status,
//     response: error?.response?.data,
//     code: error?.code,
//   };

//   await appendToFile(
//     ERROR_LOG_FILE,
//     formatLog({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       status: "ERROR",
//       payload,
//       error: errorData,
//     }),
//   );
// }

// // ============================================================
// // DUPLICATE REPORT WRITER
// // ============================================================

// async function writeDuplicateReport() {
//   const lines = [];

//   lines.push("============================================================");
//   lines.push(`Duplicate (nameFa) Report — ${new Date().toISOString()}`);
//   lines.push("============================================================");
//   lines.push("");
//   lines.push(
//     `Total existing legacyIds with duplicates: ${existingByLegacyId.size}`,
//   );
//   lines.push(
//     `Total skipped (duplicate) incoming legacyIds: ${skippedDueToDuplicate.length}`,
//   );
//   lines.push("");
//   lines.push("Rule: LOWER legacyId is kept; HIGHER legacyId is skipped.");
//   lines.push("");

//   // ---------------- Grouped by existing legacyId ----------------
//   lines.push("------------------------------------------------------------");
//   lines.push("GROUPED BY EXISTING legacyId (the legacyId that was KEPT)");
//   lines.push("------------------------------------------------------------");

//   const sortedExisting = [...existingByLegacyId.entries()].sort((a, b) =>
//     a[0].localeCompare(b[0], undefined, { numeric: true }),
//   );

//   for (const [existingLegacyId, info] of sortedExisting) {
//     lines.push("");
//     lines.push(`### Existing legacyId (KEPT): ${existingLegacyId}`);
//     lines.push(`    Existing name:            ${info.existingName || ""}`);
//     lines.push(`    Existing nameFa:          ${info.existingNameFa || ""}`);
//     lines.push(`    Duplicated incoming count: ${info.duplicates.length}`);
//     lines.push(`    Incoming legacyIds that were skipped:`);

//     // Show skipped in numeric ascending order so the "lower wins" rule is obvious
//     const sortedDupes = [...info.duplicates].sort((a, b) =>
//       a.incomingLegacyId.localeCompare(b.incomingLegacyId, undefined, {
//         numeric: true,
//       }),
//     );

//     for (const d of sortedDupes) {
//       lines.push(
//         `      - legacyId=${d.incomingLegacyId} | name="${d.incomingName || ""}" | nameFa="${d.incomingNameFa}" | row=${d.rowNumber}`,
//       );
//     }
//   }

//   // ---------------- Flat list of skipped incoming legacyIds ----------------
//   lines.push("");
//   lines.push("------------------------------------------------------------");
//   lines.push("FLAT LIST — Incoming legacyIds SKIPPED (higher legacyId lost)");
//   lines.push("------------------------------------------------------------");

//   const sortedSkipped = [...skippedDueToDuplicate].sort((a, b) =>
//     a.legacyId.localeCompare(b.legacyId, undefined, { numeric: true }),
//   );

//   for (const s of sortedSkipped) {
//     lines.push(
//       `legacyId=${s.legacyId} | keptExistingLegacyId=${s.matchedExistingLegacyId} | nameFa="${s.nameFa}" | row=${s.rowNumber}`,
//     );
//   }

//   if (sortedSkipped.length === 0) {
//     lines.push("(none)");
//   }

//   lines.push("");
//   lines.push("============================================================");

//   await appendToFile(DUPLICATE_REPORT_FILE, lines.join("\n"));
//   console.log(`\n📄 Duplicate report written to ${DUPLICATE_REPORT_FILE}`);
// }

// // ============================================================
// // AUTH
// // ============================================================

// function getAuthHeaders() {
//   return {
//     accept: "application/json",
//     "Content-Type": "application/json",
//     Cookie: `admin_access_token=${ADMIN_TOKEN}`,
//   };
// }

// // ============================================================
// // HELPERS
// // ============================================================

// function toBoolean(value) {
//   if (typeof value === "boolean") return value;
//   if (typeof value === "string") {
//     return value.trim().toLowerCase() === "true";
//   }
//   return Boolean(value);
// }

// // ============================================================
// // TESTCASE ITEM CACHE (LOAD ONCE + LOOKUP)
// // ============================================================

// async function loadAllTestcaseItems() {
//   if (allTestcaseItems) return allTestcaseItems;

//   const pageSize = 500;
//   let skip = 0;
//   let total = Infinity;
//   const all = [];

//   while (skip < total) {
//     const res = await axios.get(`${TESTCASE_ITEM_URL}/data-migration`, {
//       // NOTE: do NOT pass nameFa here — backend returns 500 for it
//       params: { skip, take: pageSize },
//       headers: getAuthHeaders(),
//       httpsAgent,
//     });

//     const payload = res.data?.data;
//     const items = payload?.data;
//     total = payload?.count ?? 0;

//     if (!Array.isArray(items) || items.length === 0) break;

//     for (const it of items) {
//       all.push({
//         id: it.id,
//         name: it.name,
//         nameFa: it.nameFa,
//         legacyId: it.legacyId,
//       });
//     }

//     skip += items.length;
//     console.log(
//       `   … loaded ${all.length}/${total} testcase items for duplicate lookup`,
//     );
//   }

//   allTestcaseItems = all;
//   buildNameFaIndex();

//   debug("loadAllTestcaseItems → done", {
//     totalLoaded: all.length,
//     reportedTotal: total,
//   });

//   return allTestcaseItems;
// }

// // ▼ REFACTOR: index keeps the LOWEST legacyId when multiple DB items
// //   share the same normalized nameFa.
// function buildNameFaIndex() {
//   nameFaIndex = new Map();
//   for (const it of allTestcaseItems ?? []) {
//     const k = normalizeNameFa(it.nameFa);
//     if (!k) continue;

//     const existing = nameFaIndex.get(k);
//     if (!existing) {
//       nameFaIndex.set(k, it);
//       continue;
//     }

//     // Lower legacyId wins
//     if (compareByLegacyIdAsc(it, existing) < 0) {
//       nameFaIndex.set(k, it);
//     }
//   }
// }

// function findExistingTestcaseByNameFa(nameFa) {
//   if (!nameFaIndex) return null;
//   return nameFaIndex.get(normalizeNameFa(nameFa)) || null;
// }

// // ▼ REFACTOR: keep the lowest legacyId in cache when nameFa collides.
// function addTestcaseToCache({ id, name, nameFa, legacyId }) {
//   if (!allTestcaseItems) return;
//   const item = { id, name, nameFa, legacyId };
//   allTestcaseItems.push(item);

//   const k = normalizeNameFa(nameFa);
//   if (!k || !nameFaIndex) return;

//   const existing = nameFaIndex.get(k);
//   if (!existing || compareByLegacyIdAsc(item, existing) < 0) {
//     nameFaIndex.set(k, item);
//   }
// }

// // ============================================================
// // API LOOKUPS
// // ============================================================

// async function getTestcaseGroup(legacyId, assessmentTypeId) {
//   debug("getTestcaseGroup → request", { legacyId, assessmentTypeId });

//   try {
//     const response = await axios.get(`${TESTCASE_GROUP_URL}/data-migration`, {
//       params: { skip: 0, take: 100, legacyId, assessmentTypeId },
//       headers: getAuthHeaders(),
//       httpsAgent,
//     });

//     debug("getTestcaseGroup → response", {
//       status: response.status,
//       data: response.data,
//     });

//     const groups = response.data?.data?.data;
//     if (!Array.isArray(groups)) {
//       debug("getTestcaseGroup → groups is not an array", {
//         groups,
//         raw: response.data,
//       });
//       return null;
//     }
//     if (groups.length === 0) {
//       debug("getTestcaseGroup → no groups found");
//       return null;
//     }

//     debug("getTestcaseGroup → returning first group", { group: groups[0] });
//     return groups[0];
//   } catch (error) {
//     debug("getTestcaseGroup → axios error", {
//       message: error.message,
//       status: error.response?.status,
//       data: error.response?.data,
//       stack: error.stack,
//     });
//     return null;
//   }
// }

// async function getAssessmentType(name) {
//   debug("getAssessmentType → request", { name });

//   try {
//     const response = await axios.get(ASSESSMENT_TYPE_URL, {
//       params: { skip: 0, take: 100, name: name?.toLowerCase() },
//       headers: getAuthHeaders(),
//       httpsAgent,
//     });

//     debug("getAssessmentType → response", {
//       status: response.status,
//       data: response.data,
//     });

//     const assessmentTypes = response.data?.data?.data;
//     if (!Array.isArray(assessmentTypes)) {
//       debug("getAssessmentType → not an array", {
//         assessmentTypes,
//         raw: response.data,
//       });
//       return null;
//     }
//     if (assessmentTypes.length === 0) {
//       debug("getAssessmentType → no types found");
//       return null;
//     }

//     debug("getAssessmentType → returning first", {
//       assessmentType: assessmentTypes[0],
//     });
//     return assessmentTypes[0];
//   } catch (error) {
//     debug("getAssessmentType → axios error", {
//       message: error.message,
//       status: error.response?.status,
//       data: error.response?.data,
//       stack: error.stack,
//     });
//     return null;
//   }
// }

// async function getEnvironment(name) {
//   debug("getEnvironment → request", { name });

//   try {
//     const response = await axios.get(ENVIRONMENT_URL, {
//       params: { skip: 0, take: 100, name: name.trim() },
//       headers: getAuthHeaders(),
//       httpsAgent,
//     });

//     debug("getEnvironment → response", {
//       status: response.status,
//       data: response.data,
//     });

//     const environments = response.data?.data?.data;
//     if (!Array.isArray(environments)) {
//       debug("getEnvironment → not an array", {
//         environments,
//         raw: response.data,
//       });
//       return null;
//     }
//     if (environments.length === 0) {
//       debug("getEnvironment → no environments found");
//       return null;
//     }

//     debug("getEnvironment → returning first", {
//       environment: environments[0],
//     });
//     return environments[0];
//   } catch (error) {
//     debug("getEnvironment → axios error", {
//       message: error.message,
//       status: error.response?.status,
//       data: error.response?.data,
//       stack: error.stack,
//     });
//     return null;
//   }
// }

// async function getEnvironmentIds(value) {
//   debug("getEnvironmentIds → raw value", { value });

//   if (!value) {
//     debug("getEnvironmentIds → empty value, returning []");
//     return [];
//   }

//   const environmentNames = value
//     .toString()
//     .split(",")
//     .map((name) => name.trim().replace(/^["']|["']$/g, ""))
//     .filter(Boolean);

//   debug("getEnvironmentIds → parsed names", { environmentNames });

//   const environmentIds = [];
//   for (const environmentName of environmentNames) {
//     const environment = await getEnvironment(environmentName);
//     if (!environment) {
//       debug("getEnvironmentIds → environment not found, skipping", {
//         environmentName,
//       });
//       continue;
//     }
//     environmentIds.push(environment.id);
//   }

//   debug("getEnvironmentIds → final ids", { environmentIds });
//   return environmentIds;
// }

// async function getAssetType(name) {
//   debug("getAssetType → request", { name });

//   try {
//     const response = await axios.get(ASSET_TYPE_URL, {
//       params: { skip: 0, take: 100, name: name.trim() },
//       headers: getAuthHeaders(),
//       httpsAgent,
//     });

//     debug("getAssetType → response", {
//       status: response.status,
//       data: response.data,
//     });

//     const assetTypes = response.data?.data?.data;
//     if (!Array.isArray(assetTypes)) {
//       debug("getAssetType → not an array", { assetTypes, raw: response.data });
//       return null;
//     }
//     if (assetTypes.length === 0) {
//       debug("getAssetType → no asset types found");
//       return null;
//     }

//     debug("getAssetType → returning first", { assetType: assetTypes[0] });
//     return assetTypes[0];
//   } catch (error) {
//     debug("getAssetType → axios error", {
//       message: error.message,
//       status: error.response?.status,
//       data: error.response?.data,
//       stack: error.stack,
//     });
//     return null;
//   }
// }

// async function getAssetTypeIds(value) {
//   debug("getAssetTypeIds → raw value", { value });

//   if (!value) {
//     debug("getAssetTypeIds → empty value, returning []");
//     return [];
//   }

//   const assetTypeNames = value
//     .toString()
//     .split(",")
//     .map((name) => name.trim().replace(/^["']|["']$/g, ""))
//     .filter(Boolean);

//   debug("getAssetTypeIds → parsed names", { assetTypeNames });

//   const assetTypeIds = [];
//   for (const assetTypeName of assetTypeNames) {
//     const assetType = await getAssetType(assetTypeName);
//     if (!assetType) {
//       debug("getAssetTypeIds → asset type not found, skipping", {
//         assetTypeName,
//       });
//       continue;
//     }
//     assetTypeIds.push(assetType.id);
//   }

//   debug("getAssetTypeIds → final ids", { assetTypeIds });
//   return assetTypeIds;
// }

// // ============================================================
// // CREATE TESTCASE
// // ============================================================

// async function createTestcase({
//   name,
//   nameFa,
//   legacyId,
//   assessmentTypeId,
//   isMultiValue,
//   isOptional,
//   isEnabled,
//   environmentIds,
//   testcaseGroupId,
//   assetTypeIds,
// }) {
//   const payload = {
//     name,
//     nameFa,
//     legacyId,
//     assessmentTypeId,
//     isMultiValue,
//     isOptional,
//     isEnabled,
//     environmentIds,
//     testcaseGroupId,
//     assetTypeIds,
//   };

//   debug("createTestcase → sending payload", { payload });

//   const response = await axios.post(TESTCASE_ITEM_URL, payload, {
//     headers: getAuthHeaders(),
//     httpsAgent,
//   });

//   debug("createTestcase → response", {
//     status: response.status,
//     data: response.data,
//   });

//   return { payload, response: response.data };
// }

// // ============================================================
// // PROCESS ONE ROW
// // ============================================================

// async function processRow({ testcase, rowNumber, chunkNumber }) {
//   const rawName = testcase?.name;
//   const tcId = testcase?.tcId;

//   const name = buildTestcaseName(rawName, tcId);
//   const legacyId = tcId;

//   let payload = null;

//   debug(`Row ${rowNumber} → starting`, {
//     rawName,
//     tcId,
//     finalName: name,
//     layer: testcase?.Layer,
//     testcaseGroupId: testcase?.testcaseGroupId,
//   });

//   try {
//     const nameFa = testcase.nameFa;
//     const layer = testcase.Layer;
//     const testcaseGroupLegacyId = testcase.testcaseGroupId;

//     if (!nameFa || String(nameFa).trim() === "") {
//       throw new Error(
//         `Row ${rowNumber} has empty nameFa — cannot check duplication`,
//       );
//     }

//     const trimmedNameFa = String(nameFa).trim();

//     // --------------------------------------------------------
//     // CHECK EXISTING TESTCASE — BY nameFa (IN-MEMORY CACHE)
//     // ▼ REFACTOR: cache lookup returns the LOWEST legacyId among
//     //   DB items with that nameFa. If our incoming legacyId is
//     //   lower, we still skip (DB already exists — we can't
//     //   retroactively delete here) but the report records the
//     //   comparison so you can decide to replace manually.
//     // --------------------------------------------------------

//     debug(`Row ${rowNumber} → checking existing testcase by nameFa`, {
//       nameFa: trimmedNameFa,
//       cacheSize: allTestcaseItems?.length ?? 0,
//     });

//     const exactMatch = findExistingTestcaseByNameFa(trimmedNameFa);

//     if (exactMatch) {
//       const existingLegacyId = String(exactMatch.legacyId ?? "(unknown)");
//       const incomingLegacyId = String(tcId ?? "");
//       const incomingWins =
//         compareByLegacyIdAsc(
//           { legacyId: incomingLegacyId },
//           { legacyId: existingLegacyId },
//         ) < 0;

//       debug(`Row ${rowNumber} → SKIPPING because nameFa already exists`, {
//         existingId: exactMatch.id,
//         existingNameFa: exactMatch.nameFa,
//         existingLegacyId,
//         incomingLegacyId,
//         incomingWouldWinIfNotForDb: incomingWins, // informational
//       });

//       await appendToFile(
//         SUBMITTED_LOG_FILE,
//         formatLog({
//           chunkNumber,
//           rowNumber,
//           name,
//           legacyId,
//           status: "SKIPPED_DUPLICATE_NAMEFA",
//           payload: {
//             existingId: exactMatch.id,
//             existingNameFa: exactMatch.nameFa,
//             existingLegacyId,
//             incomingLegacyId,
//             incomingWouldWinIfNotForDb: incomingWins,
//             incomingNameFa: trimmedNameFa,
//           },
//         }),
//       );

//       if (!existingByLegacyId.has(existingLegacyId)) {
//         existingByLegacyId.set(existingLegacyId, {
//           existingName: exactMatch.name,
//           existingNameFa: exactMatch.nameFa,
//           duplicates: [],
//         });
//       }
//       existingByLegacyId.get(existingLegacyId).duplicates.push({
//         incomingLegacyId,
//         incomingName: name,
//         incomingNameFa: trimmedNameFa,
//         rowNumber,
//       });
//       skippedDueToDuplicate.push({
//         legacyId: incomingLegacyId,
//         nameFa: trimmedNameFa,
//         matchedExistingLegacyId: existingLegacyId,
//         rowNumber,
//       });

//       return { status: "skipped", name };
//     }

//     debug(`Row ${rowNumber} → no existing testcase by nameFa, continuing`);

//     // --------------------------------------------------------
//     // RESOLVE IDS
//     // --------------------------------------------------------

//     const assessmentType = await getAssessmentType(layer);
//     if (!assessmentType) {
//       throw new Error(`Assessment type not found for layer "${layer}"`);
//     }
//     debug(`Row ${rowNumber} → assessment type found`, {
//       id: assessmentType.id,
//       name: assessmentType.name,
//     });

//     const testcaseGroup = await getTestcaseGroup(
//       testcaseGroupLegacyId,
//       assessmentType.id,
//     );
//     if (!testcaseGroup) {
//       throw new Error(`Testcase group "${testcaseGroupLegacyId}" not found`);
//     }
//     debug(`Row ${rowNumber} → testcase group found`, {
//       id: testcaseGroup.id,
//     });

//     const environmentIds = await getEnvironmentIds(
//       testcase.testcaseEnvironment,
//     );
//     debug(`Row ${rowNumber} → environment ids`, { environmentIds });

//     const assetTypeIds = await getAssetTypeIds(testcase.assetTestcase);
//     debug(`Row ${rowNumber} → asset type ids`, { assetTypeIds });

//     const isEnabled = toBoolean(testcase.isEnabled);
//     const isOptional = toBoolean(testcase.isOptional);
//     const isMultiValue = toBoolean(testcase.isMultiValue);

//     // --------------------------------------------------------
//     // BUILD PAYLOAD + CREATE
//     // --------------------------------------------------------

//     payload = {
//       name,
//       nameFa: trimmedNameFa,
//       legacyId: String(legacyId),
//       assessmentTypeId: assessmentType.id,
//       testcaseGroupId: testcaseGroup.id,
//       isEnabled,
//       isOptional,
//       isMultiValue,
//       environmentIds,
//       assetTypeIds,
//     };

//     debug(`Row ${rowNumber} → final payload`, { payload });

//     const result = await createTestcase(payload);

//     const createdId =
//       result.response?.data?.id ??
//       result.response?.id ??
//       result.response?.data?.data?.id ??
//       result.response?.data?.data?.[0]?.id ??
//       null;

//     addTestcaseToCache({
//       id: createdId,
//       name: payload.name,
//       nameFa: payload.nameFa,
//       legacyId: payload.legacyId,
//     });

//     debug(`Row ${rowNumber} → cache updated with new item`, {
//       createdId,
//       newCacheSize: allTestcaseItems?.length ?? 0,
//     });

//     await logSubmittedRequest({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       payload: result.payload,
//       response: result.response,
//     });

//     debug(`Row ${rowNumber} → SUBMITTED successfully`);

//     return { status: "submitted", name };
//   } catch (error) {
//     debug(`Row ${rowNumber} → ERROR`, {
//       message: error.message,
//       stack: error.stack,
//       status: error.response?.status,
//       data: error.response?.data,
//     });

//     await logErroredRequest({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       payload,
//       error,
//     });

//     throw error;
//   }
// }

// // ============================================================
// // CHUNK PROCESSING
// // ============================================================

// async function processChunk({ rows, chunkNumber, totalChunks }) {
//   let submitted = 0;
//   let skipped = 0;
//   let errors = 0;
//   let empty = 0;

//   for (const item of rows) {
//     const { testcase, rowNumber } = item;

//     const rawName = testcase?.name;
//     const tcId = testcase?.tcId;

//     if (!rawName && !tcId) {
//       debug(`Row ${rowNumber} → EMPTY NAME AND TCID`, { testcase });
//       await logErroredRequest({
//         chunkNumber,
//         rowNumber,
//         name: "(empty)",
//         legacyId: tcId,
//         payload: testcase,
//         error: new Error("Row has empty name and tcId"),
//       });
//       empty++;
//       continue;
//     }

//     try {
//       const result = await processRow({ testcase, rowNumber, chunkNumber });
//       if (result.status === "submitted") submitted++;
//       else if (result.status === "skipped") skipped++;
//     } catch (error) {
//       console.error(
//         `❌ Row ${rowNumber} (chunk ${chunkNumber}) failed: ${error.message}`,
//       );
//       errors++;
//     }
//   }

//   console.log(
//     `📦 Chunk ${chunkNumber}/${totalChunks} processed | ` +
//       `Rows: ${rows[0]?.rowNumber ?? "-"}-${rows[rows.length - 1]?.rowNumber ?? "-"} | ` +
//       `Submitted: ${submitted} | ` +
//       `Skipped: ${skipped} | ` +
//       `Errors: ${errors} | ` +
//       `Empty: ${empty}`,
//   );

//   return { submitted, skipped, errors, empty };
// }

// // ============================================================
// // MAIN
// // ============================================================

// async function readExcelAndCallApi() {
//   await initializeLogFiles();

//   debug("Starting migration", { EXCEL_FILE });

//   const workbook = new ExcelJS.Workbook();
//   await workbook.xlsx.readFile(EXCEL_FILE);
//   const worksheet = workbook.worksheets[0];
//   const headers = worksheet.getRow(1).values;

//   debug("Excel loaded", {
//     worksheetName: worksheet.name,
//     rowCount: worksheet.rowCount,
//     headers: headers.filter(Boolean),
//   });

//   // --------------------------------------------------------
//   // COLLECT ROWS
//   // --------------------------------------------------------

//   const rawRows = [];

//   for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
//     const row = worksheet.getRow(rowNumber);
//     const testcase = {};

//     headers.forEach((header, columnIndex) => {
//       if (header) {
//         testcase[header] = row.getCell(columnIndex).value;
//       }
//     });

//     rawRows.push({ rowNumber, testcase });
//   }

//   // ▼ REFACTOR: sort rows by legacyId ascending BEFORE dedupe.
//   //   This guarantees the LOWEST legacyId is the one kept whenever
//   //   two rows share the same nameFa (Excel-internal duplicates),
//   //   regardless of their physical order in the file.
//   rawRows.sort((a, b) =>
//     compareByLegacyIdAsc(
//       { legacyId: a.testcase?.tcId },
//       { legacyId: b.testcase?.tcId },
//     ),
//   );

//   debug("Excel rows sorted by legacyId ascending", {
//     totalRows: rawRows.length,
//     first: rawRows[0]?.testcase?.tcId,
//     last: rawRows[rawRows.length - 1]?.testcase?.tcId,
//   });

//   // --------------------------------------------------------
//   // DEDUPE WITHIN EXCEL — LOWER legacyId WINS
//   // --------------------------------------------------------

//   const rows = [];
//   const seenNameFaInExcel = new Map(); // normalized nameFa -> { legacyId, rowNumber }

//   for (const { rowNumber, testcase } of rawRows) {
//     const key = normalizeNameFa(testcase?.nameFa);

//     if (key && seenNameFaInExcel.has(key)) {
//       const kept = seenNameFaInExcel.get(key);

//       // Safety: because we sorted ascending, `kept.legacyId` should
//       // be <= current. If somehow not, still skip the bigger one.
//       const currentLegacyId = String(testcase?.tcId ?? "");
//       const keptLegacyId = kept.legacyId;

//       const skipCurrent =
//         compareByLegacyIdAsc(
//           { legacyId: currentLegacyId },
//           { legacyId: keptLegacyId },
//         ) > 0;

//       if (!skipCurrent) {
//         // Current is actually lower — replace kept with current.
//         // (Shouldn't happen after sort, but keeps the invariant.)
//         debug(
//           `Row ${rowNumber} → nameFa collision but incoming legacyId is LOWER; replacing kept`,
//           { kept, currentLegacyId },
//         );
//         // Mark previous kept as skipped
//         skippedDueToDuplicate.push({
//           legacyId: keptLegacyId,
//           nameFa: String(testcase?.nameFa ?? ""),
//           matchedExistingLegacyId: currentLegacyId,
//           rowNumber: kept.rowNumber,
//         });
//         seenNameFaInExcel.set(key, {
//           legacyId: currentLegacyId,
//           rowNumber,
//         });
//         rows.push({ rowNumber, testcase });
//         continue;
//       }

//       debug(
//         `Row ${rowNumber} → duplicate nameFa inside Excel, HIGHER legacyId, skipping create`,
//         {
//           nameFa: testcase.nameFa,
//           keptLegacyId,
//           skippedLegacyId: currentLegacyId,
//         },
//       );

//       await appendToFile(
//         SUBMITTED_LOG_FILE,
//         formatLog({
//           chunkNumber: "-",
//           rowNumber,
//           name: buildTestcaseName(testcase?.name, testcase?.tcId),
//           legacyId: testcase?.tcId,
//           status: "SKIPPED_DUPLICATE_IN_EXCEL",
//           payload: {
//             nameFa: testcase.nameFa,
//             keptLegacyId,
//             skippedLegacyId: currentLegacyId,
//             keptRow: kept.rowNumber,
//           },
//         }),
//       );

//       skippedDueToDuplicate.push({
//         legacyId: currentLegacyId,
//         nameFa: String(testcase?.nameFa ?? ""),
//         matchedExistingLegacyId: keptLegacyId,
//         rowNumber,
//       });

//       continue;
//     }

//     if (key) {
//       seenNameFaInExcel.set(key, {
//         legacyId: String(testcase?.tcId ?? ""),
//         rowNumber,
//       });
//     }
//     rows.push({ rowNumber, testcase });
//   }

//   debug("Excel rows after dedupe", {
//     beforeDedupe: rawRows.length,
//     afterDedupe: rows.length,
//     skippedInExcel: rawRows.length - rows.length,
//   });

//   // --------------------------------------------------------
//   // PRE-LOAD EXISTING TESTCASE ITEMS (BUILD DUP INDEX)
//   // --------------------------------------------------------

//   console.log(
//     `📥 Pre-loading existing testcase items to build duplicate index…`,
//   );
//   await loadAllTestcaseItems();
//   console.log(
//     `✅ Duplicate index ready (${allTestcaseItems.length} existing items).`,
//   );

//   // --------------------------------------------------------
//   // PROCESS CHUNKS
//   // --------------------------------------------------------

//   const totalChunks = Math.ceil(rows.length / CHUNK_SIZE);

//   let totalSubmitted = 0;
//   let totalSkipped = 0;
//   let totalErrors = 0;
//   let totalEmpty = 0;

//   for (let start = 0; start < rows.length; start += CHUNK_SIZE) {
//     const chunkNumber = Math.floor(start / CHUNK_SIZE) + 1;
//     const chunk = rows.slice(start, start + CHUNK_SIZE);

//     const result = await processChunk({
//       rows: chunk,
//       chunkNumber,
//       totalChunks,
//     });

//     totalSubmitted += result.submitted;
//     totalSkipped += result.skipped;
//     totalErrors += result.errors;
//     totalEmpty += result.empty;
//   }

//   await writeDuplicateReport();

//   console.log(
//     `\n✅ Migration completed | ` +
//       `Chunks: ${totalChunks} | ` +
//       `Submitted: ${totalSubmitted} | ` +
//       `Skipped: ${totalSkipped} | ` +
//       `Errors: ${totalErrors} | ` +
//       `Empty: ${totalEmpty}`,
//   );

//   debug("Migration completed", {
//     totalChunks,
//     totalSubmitted,
//     totalSkipped,
//     totalErrors,
//     totalEmpty,
//     existingLegacyIdGroups: existingByLegacyId.size,
//     skippedDueToDuplicate: skippedDueToDuplicate.length,
//   });
// }

// ============================================================
// ============================================================
// ============================================================
// ============================================================
// ============================================================
// START
// ============================================================

readExcelAndCallApi().catch((error) => {
  console.error("❌ Migration failed:", error.message);
  debug("FATAL migration error", {
    message: error.message,
    stack: error.stack,
  });
});

// const ASSESSMENT_TYPE_URL = `${BASE_URL}/assessment-type`;
// const TESTCASE_GROUP_URL = `${BASE_URL}/test-case/group`;
// const TESTCASE_ITEM_URL = `${BASE_URL}/test-case/item`;
// const ENVIRONMENT_URL = `${BASE_URL}/environment`;
// const ASSET_TYPE_URL = `${BASE_URL}/asset-type`;

// // ============================================================
// // CONFIG
// // ============================================================

// const https = require("https");

// const httpsAgent = new https.Agent({
//   rejectUnauthorized: false,
// });

// const CHUNK_SIZE = 50;

// const SUBMITTED_LOG_FILE = "./submitted_requests.txt";
// const ERROR_LOG_FILE = "./errored_requests.txt";
// const DEBUG_LOG_FILE = "./debug_requests.txt";

// const RESET_LOG_FILES = true;

// // ============================================================
// // NAME BUILDER
// // ============================================================

// function buildTestcaseName(name, tcId) {
//   const safeName = name == null ? "" : String(name).trim();
//   const safeTcId = tcId == null ? "" : String(tcId).trim();

//   if (safeName && safeTcId) {
//     return `${safeName}-${safeTcId}`;
//   }

//   return safeName || safeTcId || "";
// }

// // ============================================================
// // DEBUG LOGGING
// // ============================================================

// function debug(message, data = null) {
//   const line = data
//     ? `[DEBUG ${new Date().toISOString()}] ${message} :: ${safeStringify(data)}`
//     : `[DEBUG ${new Date().toISOString()}] ${message}`;

//   console.log(line);
//   fs.appendFile(DEBUG_LOG_FILE, `${line}\n`, "utf8").catch((err) => {
//     console.error("Failed to write debug log:", err.message);
//   });
// }

// // ============================================================
// // SAFE JSON SERIALIZER
// // ============================================================

// function safeStringify(value) {
//   const seen = new WeakSet();

//   return JSON.stringify(
//     value,
//     (key, val) => {
//       if (typeof val === "object" && val !== null) {
//         if (seen.has(val)) {
//           return "[Circular]";
//         }
//         seen.add(val);
//       }
//       if (typeof val === "function") {
//         return "[Function]";
//       }
//       if (typeof val === "bigint") {
//         return val.toString();
//       }
//       return val;
//     },
//     2,
//   );
// }

// // ============================================================
// // FILE LOGGING
// // ============================================================

// async function initializeLogFiles() {
//   if (!RESET_LOG_FILES) {
//     return;
//   }

//   await fs.writeFile(SUBMITTED_LOG_FILE, "");
//   await fs.writeFile(ERROR_LOG_FILE, "");
//   await fs.writeFile(DEBUG_LOG_FILE, "");
// }

// async function appendToFile(filePath, content) {
//   try {
//     await fs.appendFile(filePath, `${content}\n`, "utf8");
//   } catch (err) {
//     console.error(`❌ Failed to write to ${filePath}:`, err.message);
//     console.error("Content that failed to write:\n", content);
//   }
// }

// function formatLog(data) {
//   return [
//     "============================================================",
//     `Timestamp: ${new Date().toISOString()}`,
//     `Chunk: ${data.chunkNumber}`,
//     `Row: ${data.rowNumber}`,
//     `Name: ${data.name || ""}`,
//     `Legacy ID: ${data.legacyId || ""}`,
//     `Status: ${data.status || ""}`,
//     "",
//     "Payload:",
//     safeStringify(data.payload ?? {}),
//     "",
//     data.response ? `Response:\n${safeStringify(data.response)}` : "",
//     data.error ? `Error:\n${safeStringify(data.error)}` : "",
//     "============================================================",
//     "",
//   ].join("\n");
// }

// async function logSubmittedRequest({
//   chunkNumber,
//   rowNumber,
//   name,
//   legacyId,
//   payload,
//   response,
// }) {
//   await appendToFile(
//     SUBMITTED_LOG_FILE,
//     formatLog({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       status: "SUBMITTED",
//       payload,
//       response,
//     }),
//   );
// }

// async function logErroredRequest({
//   chunkNumber,
//   rowNumber,
//   name,
//   legacyId,
//   payload,
//   error,
// }) {
//   const errorData = {
//     message: error?.message,
//     stack: error?.stack,
//     status: error?.response?.status,
//     response: error?.response?.data,
//     code: error?.code,
//   };

//   await appendToFile(
//     ERROR_LOG_FILE,
//     formatLog({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       status: "ERROR",
//       payload,
//       error: errorData,
//     }),
//   );
// }

// // ============================================================
// // AUTH
// // ============================================================

// function getAuthHeaders() {
//   return {
//     accept: "application/json",
//     "Content-Type": "application/json",
//     Cookie: `admin_access_token=${ADMIN_TOKEN}`,
//   };
// }

// // ============================================================
// // HELPERS
// // ============================================================

// function toBoolean(value) {
//   if (typeof value === "boolean") {
//     return value;
//   }

//   if (typeof value === "string") {
//     return value.trim().toLowerCase() === "true";
//   }

//   return Boolean(value);
// }

// // ============================================================
// // API LOOKUPS
// // ============================================================

// async function getTestcaseGroup(legacyId, assessmentTypeId) {
//   debug("getTestcaseGroup → request", { legacyId, assessmentTypeId });

//   try {
//     const response = await axios.get(`${TESTCASE_GROUP_URL}/data-migration`, {
//       params: {
//         skip: 0,
//         take: 100,
//         legacyId,
//         assessmentTypeId,
//       },
//       headers: getAuthHeaders(),
//       httpsAgent,
//     });

//     debug("getTestcaseGroup → response", {
//       status: response.status,
//       data: response.data,
//     });

//     const groups = response.data?.data?.data;

//     if (!Array.isArray(groups)) {
//       debug("getTestcaseGroup → groups is not an array", {
//         groups,
//         raw: response.data,
//       });
//       return null;
//     }

//     if (groups.length === 0) {
//       debug("getTestcaseGroup → no groups found");
//       return null;
//     }

//     debug("getTestcaseGroup → returning first group", { group: groups[0] });
//     return groups[0];
//   } catch (error) {
//     debug("getTestcaseGroup → axios error", {
//       message: error.message,
//       status: error.response?.status,
//       data: error.response?.data,
//       stack: error.stack,
//     });
//     return null;
//   }
// }

// async function getAssessmentType(name) {
//   debug("getAssessmentType → request", { name });

//   try {
//     const response = await axios.get(ASSESSMENT_TYPE_URL, {
//       params: {
//         skip: 0,
//         take: 100,
//         name: name?.toLowerCase(),
//       },
//       headers: getAuthHeaders(),
//       httpsAgent,
//     });

//     debug("getAssessmentType → response", {
//       status: response.status,
//       data: response.data,
//     });

//     const assessmentTypes = response.data?.data?.data;

//     if (!Array.isArray(assessmentTypes)) {
//       debug("getAssessmentType → not an array", {
//         assessmentTypes,
//         raw: response.data,
//       });
//       return null;
//     }

//     if (assessmentTypes.length === 0) {
//       debug("getAssessmentType → no types found");
//       return null;
//     }

//     debug("getAssessmentType → returning first", {
//       assessmentType: assessmentTypes[0],
//     });
//     return assessmentTypes[0];
//   } catch (error) {
//     debug("getAssessmentType → axios error", {
//       message: error.message,
//       status: error.response?.status,
//       data: error.response?.data,
//       stack: error.stack,
//     });
//     return null;
//   }
// }

// async function getEnvironment(name) {
//   debug("getEnvironment → request", { name });

//   try {
//     const response = await axios.get(ENVIRONMENT_URL, {
//       params: {
//         skip: 0,
//         take: 100,
//         name: name.trim(),
//       },
//       headers: getAuthHeaders(),
//       httpsAgent,
//     });

//     debug("getEnvironment → response", {
//       status: response.status,
//       data: response.data,
//     });

//     const environments = response.data?.data?.data;

//     if (!Array.isArray(environments)) {
//       debug("getEnvironment → not an array", {
//         environments,
//         raw: response.data,
//       });
//       return null;
//     }

//     if (environments.length === 0) {
//       debug("getEnvironment → no environments found");
//       return null;
//     }

//     debug("getEnvironment → returning first", {
//       environment: environments[0],
//     });
//     return environments[0];
//   } catch (error) {
//     debug("getEnvironment → axios error", {
//       message: error.message,
//       status: error.response?.status,
//       data: error.response?.data,
//       stack: error.stack,
//     });
//     return null;
//   }
// }

// async function getEnvironmentIds(value) {
//   debug("getEnvironmentIds → raw value", { value });

//   if (!value) {
//     debug("getEnvironmentIds → empty value, returning []");
//     return [];
//   }

//   const environmentNames = value
//     .toString()
//     .split(",")
//     .map((name) => name.trim().replace(/^["']|["']$/g, ""))
//     .filter(Boolean);

//   debug("getEnvironmentIds → parsed names", { environmentNames });

//   const environmentIds = [];

//   for (const environmentName of environmentNames) {
//     const environment = await getEnvironment(environmentName);

//     if (!environment) {
//       debug("getEnvironmentIds → environment not found, skipping", {
//         environmentName,
//       });
//       continue;
//     }

//     environmentIds.push(environment.id);
//   }

//   debug("getEnvironmentIds → final ids", { environmentIds });
//   return environmentIds;
// }

// async function getAssetType(name) {
//   debug("getAssetType → request", { name });

//   try {
//     const response = await axios.get(ASSET_TYPE_URL, {
//       params: {
//         skip: 0,
//         take: 100,
//         name: name.trim(),
//       },
//       headers: getAuthHeaders(),
//       httpsAgent,
//     });

//     debug("getAssetType → response", {
//       status: response.status,
//       data: response.data,
//     });

//     const assetTypes = response.data?.data?.data;

//     if (!Array.isArray(assetTypes)) {
//       debug("getAssetType → not an array", { assetTypes, raw: response.data });
//       return null;
//     }

//     if (assetTypes.length === 0) {
//       debug("getAssetType → no asset types found");
//       return null;
//     }

//     debug("getAssetType → returning first", { assetType: assetTypes[0] });
//     return assetTypes[0];
//   } catch (error) {
//     debug("getAssetType → axios error", {
//       message: error.message,
//       status: error.response?.status,
//       data: error.response?.data,
//       stack: error.stack,
//     });
//     return null;
//   }
// }

// async function getAssetTypeIds(value) {
//   debug("getAssetTypeIds → raw value", { value });

//   if (!value) {
//     debug("getAssetTypeIds → empty value, returning []");
//     return [];
//   }

//   const assetTypeNames = value
//     .toString()
//     .split(",")
//     .map((name) => name.trim().replace(/^["']|["']$/g, ""))
//     .filter(Boolean);

//   debug("getAssetTypeIds → parsed names", { assetTypeNames });

//   const assetTypeIds = [];

//   for (const assetTypeName of assetTypeNames) {
//     const assetType = await getAssetType(assetTypeName);

//     if (!assetType) {
//       debug("getAssetTypeIds → asset type not found, skipping", {
//         assetTypeName,
//       });
//       continue;
//     }

//     assetTypeIds.push(assetType.id);
//   }

//   debug("getAssetTypeIds → final ids", { assetTypeIds });
//   return assetTypeIds;
// }

// // ============================================================
// // CREATE TESTCASE
// // ============================================================

// async function createTestcase({
//   name,
//   nameFa,
//   legacyId,
//   assessmentTypeId,
//   isMultiValue,
//   isOptional,
//   isEnabled,
//   environmentIds,
//   testcaseGroupId,
//   assetTypeIds,
// }) {
//   const payload = {
//     name,
//     nameFa,
//     legacyId,
//     assessmentTypeId,
//     isMultiValue,
//     isOptional,
//     isEnabled,
//     environmentIds,
//     testcaseGroupId,
//     assetTypeIds,
//   };

//   debug("createTestcase → sending payload", { payload });

//   const response = await axios.post(TESTCASE_ITEM_URL, payload, {
//     headers: getAuthHeaders(),
//     httpsAgent,
//   });

//   debug("createTestcase → response", {
//     status: response.status,
//     data: response.data,
//   });

//   return {
//     payload,
//     response: response.data,
//   };
// }

// // ============================================================
// // PROCESS ONE ROW
// // ============================================================

// async function processRow({ testcase, rowNumber, chunkNumber }) {
//   // Raw values from Excel
//   const rawName = testcase?.name;
//   const tcId = testcase?.tcId;

//   // Final name = "name-tcId" (e.g. "NA-354")
//   const name = buildTestcaseName(rawName, tcId);
//   const legacyId = tcId;

//   let payload = null;

//   debug(`Row ${rowNumber} → starting`, {
//     rawName,
//     tcId,
//     finalName: name,
//     layer: testcase?.Layer,
//     testcaseGroupId: testcase?.testcaseGroupId,
//   });

//   try {
//     const nameFa = testcase.nameFa;
//     const layer = testcase.Layer;
//     const testcaseGroupLegacyId = testcase.testcaseGroupId;

//     // --------------------------------------------------------
//     // CHECK EXISTING TESTCASE (by new name "name-tcId")
//     // --------------------------------------------------------

//     debug(`Row ${rowNumber} → checking existing testcase`, { name });

//     const existingResponse = await axios.get(`${TESTCASE_ITEM_URL}/filtered`, {
//       params: {
//         skip: 0,
//         take: 10,
//         name,
//       },
//       headers: getAuthHeaders(),
//       httpsAgent,
//     });

//     debug(`Row ${rowNumber} → existing check response`, {
//       status: existingResponse.status,
//       count: existingResponse.data?.data?.count,
//       returnedNames: Array.isArray(existingResponse.data?.data?.data)
//         ? existingResponse.data.data.data.map((t) => ({
//             name: t.name,
//             legacyId: t.legacyId,
//           }))
//         : existingResponse.data?.data?.data,
//     });

//     const testcaseItems = existingResponse.data?.data?.data;

//     // Client-side exact match by name (defensive — in case the API
//     // returns unrelated records like before)
//     const exactMatch = Array.isArray(testcaseItems)
//       ? testcaseItems.find((item) => item.name === name)
//       : null;

//     if (exactMatch) {
//       debug(`Row ${rowNumber} → SKIPPING because testcase already exists`, {
//         existingId: exactMatch.id,
//         existingName: exactMatch.name,
//       });

//       await appendToFile(
//         SUBMITTED_LOG_FILE,
//         formatLog({
//           chunkNumber,
//           rowNumber,
//           name,
//           legacyId,
//           status: "SKIPPED_ALREADY_EXISTS",
//           payload: { existingId: exactMatch.id },
//         }),
//       );

//       return {
//         status: "skipped",
//         name,
//       };
//     }

//     debug(`Row ${rowNumber} → no existing testcase, continuing`);

//     // --------------------------------------------------------
//     // GET ASSESSMENT TYPE
//     // --------------------------------------------------------

//     const assessmentType = await getAssessmentType(layer);

//     if (!assessmentType) {
//       throw new Error(`Assessment type not found for layer "${layer}"`);
//     }

//     debug(`Row ${rowNumber} → assessment type found`, {
//       id: assessmentType.id,
//       name: assessmentType.name,
//     });

//     // --------------------------------------------------------
//     // GET TESTCASE GROUP
//     // --------------------------------------------------------

//     const testcaseGroup = await getTestcaseGroup(
//       testcaseGroupLegacyId,
//       assessmentType.id,
//     );

//     if (!testcaseGroup) {
//       throw new Error(`Testcase group "${testcaseGroupLegacyId}" not found`);
//     }

//     debug(`Row ${rowNumber} → testcase group found`, {
//       id: testcaseGroup.id,
//     });

//     // --------------------------------------------------------
//     // GET ENVIRONMENT IDS
//     // --------------------------------------------------------

//     const testcaseEnvironment = testcase.testcaseEnvironment;

//     const environmentIds = await getEnvironmentIds(testcaseEnvironment);

//     debug(`Row ${rowNumber} → environment ids`, { environmentIds });

//     // --------------------------------------------------------
//     // GET ASSET TYPE IDS
//     // --------------------------------------------------------

//     const testcaseAssetTypes = testcase.assetTestcase;

//     const assetTypeIds = await getAssetTypeIds(testcaseAssetTypes);

//     debug(`Row ${rowNumber} → asset type ids`, { assetTypeIds });

//     // --------------------------------------------------------
//     // BOOLEAN VALUES
//     // --------------------------------------------------------

//     const isEnabled = toBoolean(testcase.isEnabled);
//     const isOptional = toBoolean(testcase.isOptional);
//     const isMultiValue = toBoolean(testcase.isMultiValue);

//     // --------------------------------------------------------
//     // BUILD PAYLOAD
//     // --------------------------------------------------------

//     payload = {
//       name, // ← "name-tcId"
//       nameFa,
//       legacyId: String(legacyId),
//       assessmentTypeId: assessmentType.id,
//       testcaseGroupId: testcaseGroup.id,
//       isEnabled,
//       isOptional,
//       isMultiValue,
//       environmentIds,
//       assetTypeIds,
//     };

//     debug(`Row ${rowNumber} → final payload`, { payload });

//     // --------------------------------------------------------
//     // CREATE
//     // --------------------------------------------------------

//     const result = await createTestcase(payload);

//     await logSubmittedRequest({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       payload: result.payload,
//       response: result.response,
//     });

//     debug(`Row ${rowNumber} → SUBMITTED successfully`);

//     return {
//       status: "submitted",
//       name,
//     };
//   } catch (error) {
//     debug(`Row ${rowNumber} → ERROR`, {
//       message: error.message,
//       stack: error.stack,
//       status: error.response?.status,
//       data: error.response?.data,
//     });

//     await logErroredRequest({
//       chunkNumber,
//       rowNumber,
//       name,
//       legacyId,
//       payload,
//       error,
//     });

//     throw error;
//   }
// }

// // ============================================================
// // CHUNK PROCESSING
// // ============================================================

// async function processChunk({ rows, chunkNumber, totalChunks }) {
//   let submitted = 0;
//   let skipped = 0;
//   let errors = 0;
//   let empty = 0;

//   for (const item of rows) {
//     const { testcase, rowNumber } = item;

//     const rawName = testcase?.name;
//     const tcId = testcase?.tcId;

//     if (!rawName && !tcId) {
//       debug(`Row ${rowNumber} → EMPTY NAME AND TCID`, { testcase });

//       await logErroredRequest({
//         chunkNumber,
//         rowNumber,
//         name: "(empty)",
//         legacyId: tcId,
//         payload: testcase,
//         error: new Error("Row has empty name and tcId"),
//       });

//       empty++;
//       continue;
//     }

//     try {
//       const result = await processRow({
//         testcase,
//         rowNumber,
//         chunkNumber,
//       });

//       if (result.status === "submitted") {
//         submitted++;
//       } else if (result.status === "skipped") {
//         skipped++;
//       }
//     } catch (error) {
//       console.error(
//         `❌ Row ${rowNumber} (chunk ${chunkNumber}) failed: ${error.message}`,
//       );
//       errors++;
//     }
//   }

//   console.log(
//     `📦 Chunk ${chunkNumber}/${totalChunks} processed | ` +
//       `Rows: ${rows[0]?.rowNumber ?? "-"}-${rows[rows.length - 1]?.rowNumber ?? "-"} | ` +
//       `Submitted: ${submitted} | ` +
//       `Skipped: ${skipped} | ` +
//       `Errors: ${errors} | ` +
//       `Empty: ${empty}`,
//   );

//   return {
//     submitted,
//     skipped,
//     errors,
//     empty,
//   };
// }

// // ============================================================
// // MAIN
// // ============================================================

// async function readExcelAndCallApi() {
//   await initializeLogFiles();

//   debug("Starting migration", { EXCEL_FILE });

//   const workbook = new ExcelJS.Workbook();
//   await workbook.xlsx.readFile(EXCEL_FILE);
//   const worksheet = workbook.worksheets[0];
//   const headers = worksheet.getRow(1).values;

//   debug("Excel loaded", {
//     worksheetName: worksheet.name,
//     rowCount: worksheet.rowCount,
//     headers: headers.filter(Boolean),
//   });

//   const rows = [];

//   for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
//     const row = worksheet.getRow(rowNumber);
//     const testcase = {};

//     headers.forEach((header, columnIndex) => {
//       if (header) {
//         testcase[header] = row.getCell(columnIndex).value;
//       }
//     });

//     rows.push({
//       rowNumber,
//       testcase,
//     });
//   }

//   debug("Excel rows collected", {
//     totalRows: rows.length,
//     firstRow: rows[0]?.testcase,
//     firstRowNumber: rows[0]?.rowNumber,
//   });

//   const totalChunks = Math.ceil(rows.length / CHUNK_SIZE);

//   let totalSubmitted = 0;
//   let totalSkipped = 0;
//   let totalErrors = 0;
//   let totalEmpty = 0;

//   for (let start = 0; start < rows.length; start += CHUNK_SIZE) {
//     const chunkNumber = Math.floor(start / CHUNK_SIZE) + 1;
//     const chunk = rows.slice(start, start + CHUNK_SIZE);

//     const result = await processChunk({
//       rows: chunk,
//       chunkNumber,
//       totalChunks,
//     });

//     totalSubmitted += result.submitted;
//     totalSkipped += result.skipped;
//     totalErrors += result.errors;
//     totalEmpty += result.empty;
//   }

//   console.log(
//     `\n✅ Migration completed | ` +
//       `Chunks: ${totalChunks} | ` +
//       `Submitted: ${totalSubmitted} | ` +
//       `Skipped: ${totalSkipped} | ` +
//       `Errors: ${totalErrors} | ` +
//       `Empty: ${totalEmpty}`,
//   );

//   debug("Migration completed", {
//     totalChunks,
//     totalSubmitted,
//     totalSkipped,
//     totalErrors,
//     totalEmpty,
//   });
// }

// // ============================================================
// // START
// // ============================================================

// readExcelAndCallApi().catch((error) => {
//   console.error("❌ Migration failed:", error.message);
//   debug("FATAL migration error", {
//     message: error.message,
//     stack: error.stack,
//   });
// });
