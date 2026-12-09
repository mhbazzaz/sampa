const fs = require("fs");
const path = require("path");
const { openWorkbook } = require("./workbook-rows");
const { withWorkbookOutput } = require("./workbook-output");

async function processFiles(output, tmp) {
  // ====== CONFIG ======
  const txtFilePath = "duplicate_namefa_report.txt";
  const excelFilePath = "test2.xlsx";
  const outputFilePath = "test2_updated.xlsx"; // separate output — safer
  const SHEET_NAME = "Testcase_Remediate";
  // ====================

  try {
    // ---------------------------------------------------------------
    // 1. Read and parse the text file
    // ---------------------------------------------------------------
    const txtContent = fs.readFileSync(txtFilePath, "utf8");
    const lines = txtContent.split("\n").filter((l) => l.trim() !== "");
    console.log(`Found ${lines.length} lines in text file`);

    const entries = [];
    for (const line of lines) {
      const l = line.match(/legacyId=(\d+)/);
      const r = line.match(/row=(\d+)/);
      if (l && r) {
        entries.push({
          legacyId: +l[1],
          row: +r[1],
          originalLine: line.trim(),
        });
      } else {
        console.warn(`Skipping line (missing legacyId or row): ${line.trim()}`);
      }
    }
    console.log(`Parsed ${entries.length} valid entries from text file`);

    // ---------------------------------------------------------------
    // 2. Load the Excel file
    // ---------------------------------------------------------------
    const wb = await openWorkbook(excelFilePath);

    console.log(
      "Available sheets:",
      wb.worksheets.map((w) => `"${w.name}" (id=${w.id})`),
    );

    // ---------------------------------------------------------------
    // 3. Get the Testcase_Remediate sheet (case / spacing tolerant)
    // ---------------------------------------------------------------
    const ws = wb.worksheets.find(
      (w) => w.name.trim().toLowerCase() === SHEET_NAME.toLowerCase(),
    );
    if (!ws) {
      throw new Error(
        `Sheet "${SHEET_NAME}" not found. Available sheets: ` +
          wb.worksheets.map((w) => `"${w.name}"`).join(", "),
      );
    }
    console.log(`Using sheet: "${ws.name}"`);

    // ---------------------------------------------------------------
    // 4. Find the SubClassId column index (header row = 1)
    // ---------------------------------------------------------------
    const header = await wb.firstRow(ws);
    let col = -1;
    header.eachCell((c, n) => {
      if (c.value && c.value.toString().trim().toLowerCase() === "subclassid") {
        col = n;
      }
    });
    if (col === -1) {
      const headers = [];
      header.eachCell((c, n) => headers.push(`${n}: "${c.value}"`));
      throw new Error(
        `SubClassId column not found. Headers:\n  ${headers.join("\n  ")}`,
      );
    }
    console.log(`SubClassId column found at index: ${col}`);

    // ---------------------------------------------------------------
    // 5. Helper: normalise any ExcelJS cell value to a plain string.
    //    Handles: number, string, rich text, formula result, null.
    // ---------------------------------------------------------------
    function cellToString(v) {
      if (v === null || v === undefined) return "";
      if (typeof v === "number") return String(v);
      if (typeof v === "string") return v.trim();
      // rich text
      if (typeof v === "object" && Array.isArray(v.richText)) {
        return v.richText
          .map((t) => t.text)
          .join("")
          .trim();
      }
      // formula
      if (typeof v === "object" && "result" in v) {
        return cellToString(v.result);
      }
      // fallback
      return String(v).trim();
    }

    // ---------------------------------------------------------------
    // 6. Build a SNAPSHOT map from the ORIGINAL Excel state:
    //       SubClassId (string) -> [excelRowNumbers]
    //
    //    This map is NEVER mutated during the run. Each text entry
    //    searches the original state — so entries don't interfere
    //    with each other, and rows are never double-flipped.
    // ---------------------------------------------------------------
    const originalMap = new Map();
    for await (const row of wb.rows(ws)) {
      const rn = row.number;
      if (rn === 1) continue; // header
      const s = cellToString(row.getCell(col).value);
      if (s === "") continue;
      if (!originalMap.has(s)) originalMap.set(s, []);
      originalMap.get(s).push(rn);
    }
    console.log(
      `Snapshot built: ${originalMap.size} distinct SubClassId values`,
    );

    // ---------------------------------------------------------------
    // 7. Process each entry
    //
    //    CASE-A: row <  legacyId  ->  find SubClassId == legacyId, set to row
    //    CASE-B: row >= legacyId  ->  find SubClassId == row,      set to legacyId
    //
    //    A row already written by an earlier entry is skipped, so
    //    the result is deterministic regardless of text-file order.
    // ---------------------------------------------------------------
    let aEntriesUpdated = 0,
      aRowsUpdated = 0,
      aNotFound = 0;
    let bEntriesUpdated = 0,
      bRowsUpdated = 0,
      bNotFound = 0;

    const touchedRows = new Set();

    for (const e of entries) {
      const caseA = e.row < e.legacyId;
      const searchValue = caseA ? e.legacyId : e.row;
      const newValue = caseA ? e.row : e.legacyId;
      const label = caseA ? "CASE-A" : "CASE-B";

      const rowNumbers = originalMap.get(String(searchValue));

      if (!rowNumbers || rowNumbers.length === 0) {
        console.warn(
          `NOT FOUND [${label}]: no Excel row with SubClassId=${searchValue} ` +
            `(legacyId=${e.legacyId}, row=${e.row})`,
        );
        if (caseA) aNotFound++;
        else bNotFound++;
        continue;
      }

      let wroteThisEntry = false;
      for (const rn of rowNumbers) {
        if (touchedRows.has(rn)) continue; // already rewritten by an earlier entry
        const oldVal = String(searchValue);
        output.setCell(ws.name, rn, col, newValue);
        touchedRows.add(rn);
        wroteThisEntry = true;

        if (caseA) aRowsUpdated++;
        else bRowsUpdated++;
        console.log(
          `UPDATED [${label}]: Excel row ${rn} - SubClassId: ${oldVal} -> ${newValue}`,
        );
      }

      if (wroteThisEntry) {
        if (caseA) aEntriesUpdated++;
        else bEntriesUpdated++;
      } else {
        // all candidate rows already touched by an earlier entry
        console.warn(
          `SKIPPED [${label}]: all rows for SubClassId=${searchValue} ` +
            `already updated by an earlier entry`,
        );
      }
    }

    // ---------------------------------------------------------------
    // 8. Save safely: write to a temp file first, then rename.
    //    If Excel has the destination open, we keep the temp file.
    // ---------------------------------------------------------------
    console.log(`\nWriting to temp file: ${tmp}`);
    await output.save();

    try {
      fs.renameSync(tmp, outputFilePath);
      console.log(`Excel saved to: ${outputFilePath}`);
    } catch (err) {
      console.warn(
        `\nCould not replace "${outputFilePath}" (file may be open in Excel).`,
      );
      console.warn(`Changes have been saved to: "${tmp}"`);
      console.warn(
        `Close Excel and rename it manually to "${outputFilePath}".`,
      );
    }

    // ---------------------------------------------------------------
    // 9. Summary
    // ---------------------------------------------------------------
    console.log("\n=== SUMMARY ===");
    console.log(`Total entries in text file : ${entries.length}`);
    console.log(`CASE-A (row < legacyId):`);
    console.log(`    entries applied        : ${aEntriesUpdated}`);
    console.log(`    Excel rows updated     : ${aRowsUpdated}`);
    console.log(`    entries not found      : ${aNotFound}`);
    console.log(`CASE-B (row >= legacyId):`);
    console.log(`    entries applied        : ${bEntriesUpdated}`);
    console.log(`    Excel rows updated     : ${bRowsUpdated}`);
    console.log(`    entries not found      : ${bNotFound}`);
    console.log(`Total Excel rows updated   : ${aRowsUpdated + bRowsUpdated}`);
    console.log(`Total distinct rows touched: ${touchedRows.size}`);
    console.log(`Total entries not found    : ${aNotFound + bNotFound}`);
  } catch (error) {
    console.error("Error processing files:", error);
  }
}

const tmp = path.resolve(`_tmp_${Date.now()}.xlsx`);
withWorkbookOutput("test2.xlsx", tmp, (output) => processFiles(output, tmp))
  .catch((error) => console.error("Error processing files:", error));
