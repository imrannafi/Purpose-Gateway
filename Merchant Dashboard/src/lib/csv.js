/** Build a CSV string. `cell` lets a caller customise escaping (e.g. formula-injection guard). */
const defaultCell = (value) => `"${String(value).replace(/"/g, '""')}"`;

export function toCsv(rows, cell = defaultCell) {
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

/** Cell escaper that also neutralises spreadsheet formulas (=, +, -, @). */
export const safeCsvCell = (value) => {
  let text = String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
};

/** Trigger a browser download of a UTF-8 (BOM-prefixed) CSV file. */
export function downloadCsv(csv, filename) {
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

export const today = () => new Date().toISOString().slice(0, 10);

/** Minimal RFC-4180 CSV parser (quoted fields, escaped quotes, CRLF/LF). */
export function parseCSV(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"') {
      if (value.length) throw new Error("CSV contains an unexpected quote.");
      quoted = true;
    } else if (char === ",") {
      row.push(value); value = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(value); value = "";
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
    } else value += char;
  }
  if (quoted) throw new Error("CSV has an unclosed quoted field.");
  row.push(value);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}
