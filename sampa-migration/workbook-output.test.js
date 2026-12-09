const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const ExcelJS = require("exceljs");
const { withWorkbookOutput, writeReport } = require("./workbook-output");
const { openWorkbook } = require("./workbook-rows");

test("replacing a report preserves source values, literal strings, and empty strings", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "migration-output-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "test.xlsx");
  const original = new ExcelJS.Workbook();
  original.properties.date1904 = true;
  const date = new Date("2025-03-20T12:00:00Z");
  const data = original.addWorksheet("Data");
  data.getCell("A1").value = { formula: "2+2", result: 4 };
  data.getCell("A3").value = "نمونه";
  await original.xlsx.writeFile(file);

  for (const run of [1, 2]) {
    await withWorkbookOutput(file, file, async (output) => {
      output.setCell("Data", 3, 2, "");
      await writeReport(output, "Summary", ["Run", "Value", "Empty", "Date"], [16, 20, 16, 16], [
        [run, "&lt;p&gt;", "", date],
      ]);
      await output.save();
    });
    const check = new ExcelJS.Workbook();
    await check.xlsx.readFile(file);
    assert.deepEqual(check.worksheets.map((sheet) => sheet.name), ["Data", "Summary"]);
    assert.deepEqual(check.getWorksheet("Data").getCell("A1").value, { formula: "2+2", result: 4 });
    assert.equal(check.getWorksheet("Data").getCell("A3").value, "نمونه");
    assert.equal(check.getWorksheet("Data").getCell("B3").value, "");
    const report = check.getWorksheet("Summary");
    assert.equal(report.getCell("A1").font.bold, true);
    assert.equal(report.views[0].ySplit, 1);
    const streamed = await openWorkbook(file);
    for await (const row of streamed.rows(streamed.getWorksheet("Summary"))) {
      assert.deepEqual(row.values, report.getRow(row.number).values);
    }
    assert.deepEqual(report.getRow(2).values.slice(1), [run, "&lt;p&gt;", "", date]);
  }
});
