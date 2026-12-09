// Read worksheet rows with the same cell decoding used by the ExcelJS document
// reader. ZIP directory access lets us read metadata before rows regardless of
// the order of the parts in the archive.
const ExcelJS = require("exceljs");
const { createRequire } = require("node:module");
const { finished } = require("node:stream/promises");
const { posix } = require("node:path");
const excelRequire = createRequire(require.resolve("exceljs/package.json"));
const unzipper = excelRequire("unzipper");
const parseSax = excelRequire("./lib/utils/parse-sax");
const Row = excelRequire("./lib/doc/row");
const RowXform = excelRequire("./lib/xlsx/xform/sheet/row-xform");
const Strings = excelRequire("./lib/xlsx/xform/strings/shared-strings-xform");
const Styles = excelRequire("./lib/xlsx/xform/style/styles-xform");
const Book = excelRequire("./lib/xlsx/xform/book/workbook-xform");
const Rels = excelRequire("./lib/xlsx/xform/core/relationships-xform");

async function openWorkbook(file) {
  const zip = await unzipper.Open.file(file);
  const parts = new Map(zip.files.map((entry) => [entry.path, entry]));
  async function* stream(path) {
    // Decode UTF-8 across ZIP chunk boundaries (including Persian text).
    const input = parts.get(path).stream().setEncoding("utf8");
    try {
      yield* input.iterator({ destroyOnReturn: false });
    } finally {
      // unzipper closes its source descriptor when the entry finishes, even
      // when the consumer only asked for the header or hit a scan limit.
      if (!input.readableEnded && !input.destroyed) await finished(input.resume());
    }
  }
  async function parse(path, transform) {
    if (parts.has(path)) await transform.parseStream(stream(path));
    return transform;
  }
  const book = (await parse("xl/workbook.xml", new Book())).model;
  const rels = (await parse("xl/_rels/workbook.xml.rels", new Rels())).model;
  const strings = await parse("xl/sharedStrings.xml", new Strings());
  const styles = await parse("xl/styles.xml", new Styles());
  const worksheets = book.sheets.map(({ name, id, rId }) => {
    const target = rels.find((rel) => rel.Id === rId).Target;
    const path = target.startsWith("/") ? target.slice(1) : posix.join("xl", target);
    return { name, id, path };
  });
  // Merged cells, table-derived headers and hyperlinks require the sheet-wide
  // reconciliation in the document reader. Preserve that behavior when present.
  let document;
  const requiresDocument = new Map();
  async function* rows(sheet) {
    if (!sheet) return;
    if (!requiresDocument.has(sheet.path)) {
      let complex = false;
      let tail = "";
      for await (const chunk of stream(sheet.path)) {
        const xml = tail + chunk;
        if (/<(?:\w+:)?(?:mergeCells|hyperlinks|tableParts)\b/.test(xml)) {
          complex = true;
          break;
        }
        tail = xml.slice(-64);
      }
      requiresDocument.set(sheet.path, complex);
    }
    if (requiresDocument.get(sheet.path)) {
      if (!document) {
        document = new ExcelJS.Workbook();
        await document.xlsx.readFile(file);
      }
      const ws = document.getWorksheet(sheet.name);
      for (let n = 1; n <= ws.rowCount; n++) {
        const row = ws.findRow(n);
        if (row) yield row;
      }
      return;
    }
    const owner = new ExcelJS.Workbook().addWorksheet(sheet.name);
    const transform = new RowXform();
    const options = { styles, sharedStrings: strings, date1904: book.properties?.date1904, formulae: {}, hyperlinkMap: {} };
    let inRow = false;
    for await (const batch of parseSax(stream(sheet.path))) {
      for (const { eventType, value } of batch) {
        if (eventType === "opentag" && value.name === "row") inRow = true;
        if (!inRow) continue;
        if (eventType === "opentag") transform.parseOpen(value);
        else if (eventType === "text") transform.parseText(value);
        else if (!transform.parseClose(value.name)) {
          inRow = false;
          transform.reconcile(transform.model, options);
          const row = new Row(owner, transform.model.number);
          row.model = transform.model;
          yield row;
        }
      }
    }
  }
  async function firstRow(sheet) {
    for await (const row of rows(sheet)) {
      if (row.number === 1) return row;
      break;
    }
    return new ExcelJS.Workbook().addWorksheet("empty").getRow(1);
  }
  return { worksheets, rows, firstRow, getWorksheet: (name) => worksheets.find((s) => s.name === name) };
}

module.exports = { openWorkbook };
