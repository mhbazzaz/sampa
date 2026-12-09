const fs = require("node:fs");
const path = require("node:path").posix;
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const archiver = require("archiver");
const unzipper = require("unzipper");
const { SaxesParser } = require("saxes");
const { DOMParser, XMLSerializer } = require("@xmldom/xmldom");
const colCache = require("exceljs/lib/utils/col-cache");

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const workbook = "xl/workbook.xml";
const relationships = "xl/_rels/workbook.xml.rels";
const contentTypes = "[Content_Types].xml";
const stylesPart = "xl/styles.xml";
const stringsPart = "xl/sharedStrings.xml";
const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
const serialize = (node) => new XMLSerializer().serializeToString(node);
const children = (node) => Array.from(node.childNodes).filter((n) => n.nodeType === 1);
const child = (node, name) => children(node).find((n) => n.localName === name);
const escapeText = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (s) => escapeText(s).replace(/"/g, "&quot;").replace(/\r/g, "&#13;").replace(/\n/g, "&#10;").replace(/\t/g, "&#9;");

async function parts(file) {
  const zip = await unzipper.Open.file(file);
  return new Map(zip.files.map((entry) => [entry.path, entry]));
}
async function document(parts, name) {
  return xml((await parts.get(name).buffer()).toString("utf8"));
}
function element(parent, name, attrs = {}) {
  const e = parent.ownerDocument.createElementNS(parent.namespaceURI, name);
  for (const [k,v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent.appendChild(e);
  return e;
}
function sheetIndex(book, rels) {
  const targets = new Map(children(rels.documentElement).map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]));
  const sheets = child(book.documentElement, "sheets");
  return new Map(children(sheets).map((s) => {
    const target = targets.get(s.getAttributeNS(rel, "id"));
    return [s.getAttribute("name"), path.resolve("/xl", target).slice(1)];
  }));
}

// Parse a ZIP entry incrementally. Only rows with edits are buffered as XML.
async function* transform(entry, handlers) {
  const parser = new SaxesParser();
  let namespaces = {};
  let output = "", row = "", capturing = false;
  function emit(text) { if (capturing) row += text; else output += text; }
  parser.on("opentag", ({name, attributes}) => {
    if (name === "worksheet") namespaces = Object.fromEntries(Object.entries(attributes).filter(([k]) => k === "xmlns" || k.startsWith("xmlns:")));
    if (name === "row" && handlers.select?.(attributes.r)) {
      capturing = true;
      attributes = { ...namespaces, ...attributes };
    }
    handlers.open?.(name, attributes);
    emit("<" + name + Object.entries(attributes).map(([k,v]) => ' ' + k + '="' + escapeAttr(v) + '"').join("") + ">");
  });
  parser.on("text", (v) => emit(escapeText(v)));
  parser.on("cdata", (v) => emit("<![CDATA[" + v + "]]>"));
  parser.on("comment", (v) => emit("<!--" + v + "-->"));
  parser.on("processinginstruction", ({target,body}) => emit("<?" + target + " " + body + "?>"));
  parser.on("closetag", ({name}) => {
    emit(handlers.beforeClose?.(name) || "");
    emit("</" + name + ">");
    if (name === "row" && capturing) {
      output += handlers.row(row);
      capturing = false;
      row = "";
    }
  });
  for await (const chunk of entry.stream().setEncoding("utf8")) {
    parser.write(chunk);
    if (output) { yield output; output = ""; }
  }
  parser.close();
  if (output) yield output;
}

function mergeStyles(base, report) {
  const maps = {};
  for (const group of ["numFmts","fonts","fills","borders","cellXfs"]) {
    const incoming = child(report.documentElement, group);
    if (!incoming) continue;
    let dest = child(base.documentElement, group);
    if (!dest) {
      dest = element(base.documentElement, group);
      base.documentElement.insertBefore(dest, base.documentElement.firstChild);
    }
    const map = maps[group] = new Map();
    const existing = children(dest);
    const signatures = new Map(existing.map((n,i) => [serialize(n), i]));
    for (const [i, node] of children(incoming).entries()) {
      const copy = base.importNode(node, true);
      if (group === "numFmts") {
        const match = existing.find((e) => e.getAttribute("formatCode") === copy.getAttribute("formatCode"));
        const id = match ? Number(match.getAttribute("numFmtId")) : 1 + Math.max(163,...existing.map((e) => Number(e.getAttribute("numFmtId"))));
        map.set(Number(copy.getAttribute("numFmtId")), id);
        if (match) continue;
        copy.setAttribute("numFmtId", String(id));
      } else {
        if (group === "cellXfs") {
          for (const [attr, table] of Object.entries({fontId:"fonts",fillId:"fills",borderId:"borders",numFmtId:"numFmts"})) {
            const id = maps[table]?.get(Number(copy.getAttribute(attr)));
            if (id !== undefined) copy.setAttribute(attr, String(id));
          }
        }
        const key = serialize(copy);
        const id = signatures.get(key);
        map.set(i, id ?? existing.length);
        if (id !== undefined) continue;
        signatures.set(key, existing.length);
      }
      dest.appendChild(copy);
      existing.push(copy);
    }
    dest.setAttribute("count", String(existing.length));
  }
  return maps.cellXfs;
}

async function patchWorkbook(sourceFile, outputFile, changes, reportsFile) {
  const source = await parts(sourceFile);
  const book = await document(source, workbook);
  const rels = await document(source, relationships);
  const types = await document(source, contentTypes);
  const sheets = child(book.documentElement, "sheets");
  const paths = sheetIndex(book, rels);
  const replacements = new Map();
  let metadataChanged = false;
  function register(part, kind) {
    const ids = new Set(children(rels.documentElement).map((e) => e.getAttribute("Id")));
    let n = ids.size + 1;
    while (ids.has("rId" + n)) n++;
    const Id = "rId" + n;
    element(rels.documentElement, "Relationship", {Id, Target:part.slice(3), Type:rel + "/" + kind});
    element(types.documentElement, "Override", {PartName:"/" + part, ContentType:"application/vnd.openxmlformats-officedocument.spreadsheetml." + kind + "+xml"});
    metadataChanged = true;
    return Id;
  }

  // Reserve one shared string for literal empty values. ExcelJS treats an
  // empty inline text node as a blank cell. Count real entries in source order.
  let emptyIndex = 0, usedEmpty = false;
  const originalStrings = source.get(stringsPart);
  if (originalStrings) {
    for await (const ignored of transform(originalStrings, {open(name) { if (name === "si") emptyIndex++; }})) {}
  }
  function setValue(cell, value) {
    for (const node of children(cell)) if (["v","is","f"].includes(node.localName)) cell.removeChild(node);
    if (value === "") {
      usedEmpty = true;
      cell.setAttribute("t","s");
      element(cell,"v").textContent = String(emptyIndex);
    } else if (typeof value === "string") {
      cell.setAttribute("t","inlineStr");
      const t = element(element(cell,"is"),"t");
      t.setAttribute("xml:space","preserve");
      t.textContent = value;
    } else {
      cell.setAttribute("t","n");
      element(cell,"v").textContent = String(value);
    }
  }

  for (const [name, edits] of Object.entries(changes)) {
    const part = paths.get(name);
    let maxRow = 0, maxCol = 0;
    for (const cells of Object.values(edits)) for (const address of Object.keys(cells)) {
      const {row,col} = colCache.decodeAddress(address);
      maxRow = Math.max(maxRow,row); maxCol = Math.max(maxCol,col);
    }
    replacements.set(part, () => Readable.from(transform(source.get(part), {
      open(tag, attrs) {
        if (tag !== "dimension" || !attrs.ref) return;
        const [start,end = start] = attrs.ref.split(":");
        const {row,col} = colCache.decodeAddress(end);
        attrs.ref = start + ":" + colCache.encodeAddress(Math.max(row,maxRow), Math.max(col,maxCol));
      },
      select: (r) => !!edits[r],
      row(raw) {
        const row = xml(raw).documentElement;
        for (const [address,value] of Object.entries(edits[row.getAttribute("r")])) {
          const cells = children(row).filter((n) => n.localName === "c");
          let cell = cells.find((n) => n.getAttribute("r") === address);
          if (!cell) {
            cell = element(row,"c",{r:address});
            const next = cells.find((n) => colCache.decodeAddress(n.getAttribute("r")).col > colCache.decodeAddress(address).col);
            if (next) row.insertBefore(cell,next);
          }
          setValue(cell,value);
        }
        delete edits[row.getAttribute("r")];
        return serialize(row);
      }
    })));
  }

  if (reportsFile) {
    const reports = await parts(reportsFile);
    const reportStyles = await document(reports, stylesPart);
    const baseStyles = source.has(stylesPart) ? await document(source,stylesPart) : reportStyles;
    if (!source.has(stylesPart)) register(stylesPart,"styles");
    const styleMap = baseStyles === reportStyles ? new Map(children(child(reportStyles.documentElement,"cellXfs")).map((_,i)=>[i,i])) : mergeStyles(baseStyles,reportStyles);
    const dates = children(child(reportStyles.documentElement,"cellXfs")).map((xf) => xf.getAttribute("numFmtId") === "14");
    const date1904 = ["true","1"].includes(child(book.documentElement,"workbookPr")?.getAttribute("date1904"));
    replacements.set(stylesPart, () => serialize(baseStyles));
    for (const [name,part] of sheetIndex(await document(reports,workbook),await document(reports,relationships))) {
      let target = paths.get(name);
      if (!target) {
        let n = Math.max(...children(sheets).map((s) => Number(s.getAttribute("sheetId")))) + 1;
        while (source.has("xl/worksheets/sheet" + n + ".xml")) n++;
        target = "xl/worksheets/sheet" + n + ".xml";
        element(sheets,"sheet",{name,sheetId:n}).setAttributeNS(rel,"r:id",register(target,"worksheet"));
      }
      replacements.set(target, () => Readable.from(transform(reports.get(part), {
        select: () => true,
        row(raw) {
          const row = xml(raw).documentElement;
          for (const e of [row,...children(row)]) {
            const s = e.getAttribute("s");
            const v = child(e,"v");
            if (e.getAttribute("t") === "str" && !child(e,"f") && v) setValue(e,v.textContent);
            if (date1904 && dates[s] && v && (!e.hasAttribute("t") || e.getAttribute("t") === "n")) v.textContent = String(Number(v.textContent)-1462);
            if (s !== null && s !== "") e.setAttribute("s",String(styleMap.get(Number(s))));
          }
          return serialize(row);
        }
      })));
      const relpath = (p) => path.join(path.dirname(p),"_rels",path.basename(p)+".rels");
      replacements.set(relpath(target),reports.has(relpath(part)) ? () => reports.get(relpath(part)).stream() : null);
    }
  }

  // Queue one part at a time so ZIP compression provides backpressure.
  const archive = archiver("zip");
  const completion = pipeline(archive, fs.createWriteStream(outputFile));
  completion.catch(() => {});
  async function append(name, data) {
    const written = require("node:events").once(archive,"entry");
    if (typeof data !== "string") data.once("error",(error) => archive.destroy(error));
    archive.append(data,{name});
    await Promise.race([written, completion]);
  }
  try {
    for (const [name,get] of replacements) if (get) await append(name,get());
    if (Object.values(changes).some((rows) => Object.keys(rows).length)) throw Error("Workbook is missing an edited row");
    if (usedEmpty) {
      const empty = "<si><t></t></si>";
      if (originalStrings) {
        await append(stringsPart,Readable.from(transform(originalStrings,{
          open(name,a) { if (name === "sst") { delete a.count; delete a.uniqueCount; } },
          beforeClose: (name) => name === "sst" ? empty : ""
        })));
      } else {
        register(stringsPart,"sharedStrings");
        await append(stringsPart,'<sst xmlns="'+main+'">'+empty+'</sst>');
      }
      replacements.set(stringsPart,null);
    }
    if (metadataChanged) for (const [name,doc] of [[workbook,book],[relationships,rels],[contentTypes,types]]) {
      await append(name,serialize(doc)); replacements.set(name,null);
    }
    for (const [name,entry] of source) if (!replacements.has(name) && entry.type !== "Directory") await append(name,entry.stream());
    await archive.finalize();
    await completion;
  } catch (error) {
    archive.destroy(error);
    await completion.catch(() => {});
    throw error;
  }
}
module.exports = { patchWorkbook };
