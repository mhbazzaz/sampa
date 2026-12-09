// inspect-log.js
const fs = require("fs");
const { createInterface } = require("node:readline");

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

async function inspect() {
  const events = createInterface({ input: fs.createReadStream(target), crlfDelay: Infinity });
  let headerEvt;
  let rowEvt;
  let rootEvt;
  let abortEvt;
  for await (const line of events) {
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (!e) continue;
    if (!headerEvt && (e.message === "Worksheet header detected" && e.sheetName === "RequestPentestInfo")) headerEvt = e;
    if (!rowEvt && (e.message === "Processing request row" && e.number === "14040229164152")) rowEvt = e;
    if (!rootEvt && ((e.message === "Assessment ID resolved" || e.message === "Phase A | assessment not found") && e.number === "14020507095944")) rootEvt = e;
    if (!abortEvt && (e.message && e.message.startsWith("Row/testcase flow aborted") && e.number === "14040229164152")) abortEvt = e;
  }

  // ---- 1. Header detection for RequestPentestInfo ----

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

  console.log("\n=== 3. PHASE A FOR ROOT 14020507095944 ===");
  if (rootEvt) {
    console.log(JSON.stringify(rootEvt, null, 2));
  } else {
    console.log("(no Phase A event for this Number)");
  }

  // ---- 4. Any abort of 14040229164152 ----

  console.log("\n=== 4. ANY ABORT FOR 14040229164152 ===");
  if (abortEvt) {
    console.log(JSON.stringify(abortEvt, null, 2));
  } else {
    console.log("(no abort event for this Number)");
  }
}

inspect().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
