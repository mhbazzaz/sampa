// inspect-log.js
const fs = require("fs");
const path = require("path");

// Find the newest migration-*.jsonl file in current dir
const files = fs
  .readdirSync(process.cwd())
  .filter((f) => f.startsWith("migration-") && f.endsWith(".jsonl"))
  .map((f) => ({ name: f, mtime: fs.statSync(f).mtimeMs }))
  .sort((a, b) => b.mtime - a.mtime);

if (files.length === 0) {
  console.error("No migration-*.jsonl file found in current directory.");
  process.exit(1);
}

const target = files[0].name;
console.log(`Reading: ${target}\n`);

const lines = fs
  .readFileSync(target, "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((l) => {
    try {
      return JSON.parse(l);
    } catch {
      return null;
    }
  })
  .filter(Boolean);

// ---- 1. Header detection for RequestPentestInfo ----
const headerEvt = lines.find(
  (e) =>
    e.message === "Worksheet header detected" &&
    e.sheetName === "RequestPentestInfo",
);

console.log("=== 1. REQUEST SHEET HEADER ===");
if (headerEvt) {
  console.log(
    JSON.stringify(
      {
        matched: headerEvt.matched,
        missing: headerEvt.missing,
        rawHeaders: headerEvt.rawHeaders,
      },
      null,
      2,
    ),
  );
} else {
  console.log("(no header detection event found)");
}

// ---- 2. Chain for 14040229164152 ----
const rowEvt = lines.find(
  (e) =>
    e.message === "Processing request row" && e.number === "14040229164152",
);

console.log("\n=== 2. CHAIN FOR 14040229164152 ===");
if (rowEvt) {
  console.log(
    JSON.stringify(
      {
        number: rowEvt.number,
        rootNumber: rowEvt.rootNumber,
        lineage: rowEvt.lineage,
        rowKind: rowEvt.rowKind,
        assessmentRequestId: rowEvt.assessmentRequestId,
      },
      null,
      2,
    ),
  );
} else {
  console.log("(no Processing request row event for this Number)");
}

// ---- 3. Phase A result for the root Number ----
const rootEvt = lines.find(
  (e) =>
    (e.message === "Assessment ID resolved" ||
      e.message === "Phase A | assessment not found") &&
    e.number === "14020507095944",
);

console.log("\n=== 3. PHASE A FOR ROOT 14020507095944 ===");
if (rootEvt) {
  console.log(JSON.stringify(rootEvt, null, 2));
} else {
  console.log("(no Phase A event for this Number)");
}

// ---- 4. Any abort of 14040229164152 ----
const abortEvt = lines.find(
  (e) =>
    e.message &&
    e.message.startsWith("Row/testcase flow aborted") &&
    e.number === "14040229164152",
);

console.log("\n=== 4. ANY ABORT FOR 14040229164152 ===");
if (abortEvt) {
  console.log(JSON.stringify(abortEvt, null, 2));
} else {
  console.log("(no abort event for this Number)");
}
