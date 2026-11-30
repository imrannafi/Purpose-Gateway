/* CSV export / import helpers. */

export function csvCell(value) {
  let text = String(value == null ? '' : value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export const toCsv = (rows) => rows.map((row) => row.map(csvCell).join(',')).join('\r\n');

/** Triggers a browser download of CSV text (prefixed with a UTF-8 BOM for Excel). */
export function downloadCsv(filename, csvText, { attach = true } = {}) {
  const url = URL.createObjectURL(new Blob(['﻿', csvText], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  if (attach) document.body.appendChild(link);
  link.click();
  if (attach) link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseReconciliationCsv(text) {
  const records = [];
  let row = [], cell = '', quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { cell += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else cell += character;
    } else if (character === '"' && !cell) quoted = true;
    else if (character === ',') { row.push(cell); cell = ''; }
    else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(cell); cell = '';
      if (row.some((value) => value.trim())) records.push(row);
      row = [];
    } else cell += character;
  }
  if (quoted) throw new Error('Statement CSV contains an unclosed quoted field');
  row.push(cell);
  if (row.some((value) => value.trim())) records.push(row);
  if (records.length < 2) throw new Error('Statement CSV needs a header and at least one transaction row');
  const header = records.shift().map((value) => value.replace(/^﻿/, '').trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const column = (name) => header.indexOf(name);
  const referenceIndex = column('provider_reference');
  const transactionIndex = column('transaction_id');
  const amountIndex = column('amount');
  if (referenceIndex < 0 && transactionIndex < 0) throw new Error('CSV must include provider_reference or transaction_id');
  if (amountIndex < 0) throw new Error('CSV must include an amount column');
  const value = (cells, index) => index < 0 ? '' : String(cells[index] || '').trim();
  const parsed = records.map((cells, index) => {
    const providerReference = value(cells, referenceIndex);
    const transactionId = value(cells, transactionIndex);
    const rawAmount = value(cells, amountIndex);
    const hasGroupedThousands = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(rawAmount);
    const hasPlainAmount = /^\d+(?:\.\d+)?$/.test(rawAmount);
    const amount = Number(hasGroupedThousands ? rawAmount.replace(/,/g, '') : rawAmount);
    if ((!providerReference && !transactionId) || (!hasGroupedThousands && !hasPlainAmount) || !Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Invalid reference or amount on CSV row ${index + 2}`);
    }
    return {
      providerReference, transactionId, amount,
      currency: (value(cells, column('currency')) || 'BDT').toUpperCase(),
      status: value(cells, column('status')) || 'settled',
      settledAt: value(cells, column('settled_at')),
    };
  });
  if (parsed.length > 5000) throw new Error('A statement can contain at most 5,000 transaction rows');
  return parsed;
}
