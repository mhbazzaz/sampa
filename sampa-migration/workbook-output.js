const ExcelJS = require("exceljs");
const { encodeAddress } = require("exceljs/lib/utils/col-cache");
const fs = require("node:fs/promises");
const path = require("node:path");
const { patchWorkbook } = require("./workbook-patch");

// Build outputs alongside the destination so the final rename is atomic.
async function withWorkbookOutput(source, destination, work) {
  const directory = await fs.mkdtemp(path.join(path.dirname(path.resolve(destination)), ".migration-"));
  const editedFile = path.join(directory, "edited.xlsx");
  const reportsFile = path.join(directory, "reports.xlsx");
  let reports;
  const changes = Object.create(null);
  try {
    await work({
      addReport(name, widths) {
        reports ??= new ExcelJS.stream.xlsx.WorkbookWriter({ filename: reportsFile, useStyles: true });
        const sheet = reports.addWorksheet(name.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
        sheet.columns = widths.map((width) => ({ width }));
        return sheet;
      },
      setCell(sheet, rowNumber, column, value) {
        const rows = changes[sheet] ??= Object.create(null);
        const row = rows[rowNumber] ??= Object.create(null);
        row[encodeAddress(rowNumber, column)] = value;
      },
      async save() {
        if (reports) await reports.commit();
        await patchWorkbook(source, editedFile, changes, reports ? reportsFile : null);
        await fs.rename(editedFile, destination);
      },
    });
  } finally {
    if (reports && !reports.stream.closed) reports.stream.destroy();
    await fs.rm(directory, { recursive: true, force: true });
  }
}

async function writeReport(output, name, headers, widths, rows) {
  const sheet = output.addReport(name, widths);
  const header = sheet.addRow(headers);
  header.font = { bold: true };
  header.commit();
  for await (const values of rows) {
    const row = sheet.addRow(values.map((value) => value ?? ""));
    row.commit();
    if (row.number % 128 === 0) await new Promise((resolve) => setImmediate(resolve));
  }
  sheet.commit();
}

module.exports = { withWorkbookOutput, writeReport };
