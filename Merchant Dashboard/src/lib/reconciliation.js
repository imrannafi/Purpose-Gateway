import { parseCSV } from "./csv.js";

export const RECONCILIATION_FILE_LIMIT = 10 * 1024 * 1024;
export const RECONCILIATION_ROW_LIMIT = 20000;

export const RECONCILIATION_LABEL = {
  matched: "Matched",
  amount_mismatch: "Amount mismatch",
  missing_internal: "Missing internal record",
  missing_statement: "Missing in provider statement",
  duplicate_statement: "Duplicate statement reference",
  ambiguous: "Ambiguous reference",
};

export const RECONCILIATION_CLASS = {
  matched: "success",
  amount_mismatch: "failed",
  missing_internal: "pending",
  missing_statement: "pending",
  duplicate_statement: "failed",
  ambiguous: "failed",
};

function normalizeReference(value) {
  return String(value || "").trim().replace(/^#/, "").toLowerCase();
}

function parseStatementAmount(value, isMinor) {
  const raw = String(value || "").trim().replace(/[৳$,\s]/g, "");
  if (isMinor) {
    if (!/^\d+$/.test(raw)) return null;
    const amount = Number(raw);
    return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const amount = Math.round(Number(raw) * 100);
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}

/** Parse a provider CSV statement into `{ reference, amount_minor, line }` rows (throws on invalid input). */
export function readStatementRows(text) {
  const rows = parseCSV(text.replace(/^﻿/, ""));
  if (rows.length < 2) throw new Error("CSV must include a header row and at least one transaction.");
  if (rows.length - 1 > RECONCILIATION_ROW_LIMIT) throw new Error(`CSV exceeds the ${RECONCILIATION_ROW_LIMIT.toLocaleString()} row limit.`);
  const headers = rows[0].map((header) => header.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const findHeader = (aliases) => headers.findIndex((header) => aliases.includes(header));
  const referenceIndex = findHeader([
    "transaction_id", "transactionid", "transaction_reference", "provider_reference",
    "provider_transaction_id", "provider_txn_id", "gateway_reference", "merchant_reference",
    "merchant_txn_id", "reference", "ref", "txn_id", "payment_id",
  ]);
  const minorIndex = findHeader(["amount_minor", "amount_in_minor"]);
  const amountIndex = minorIndex >= 0 ? minorIndex : findHeader(["amount", "amount_bdt", "amount_taka", "transaction_amount", "payment_amount", "gross_amount"]);
  if (referenceIndex < 0) throw new Error("CSV needs a transaction reference column (transaction_id, provider_reference, or reference).");
  if (amountIndex < 0) throw new Error("CSV needs an amount column (amount, amount_bdt, or amount_minor).");
  const normalizedRows = [];
  const errors = [];
  rows.slice(1).forEach((cells, index) => {
    const reference = String(cells[referenceIndex] || "").trim();
    const amount = parseStatementAmount(cells[amountIndex], minorIndex >= 0);
    if (!reference || amount == null) {
      errors.push(`Row ${index + 2}: ${!reference ? "missing transaction reference" : "invalid non-negative amount"}`);
      return;
    }
    normalizedRows.push({ reference, amount_minor: amount, line: index + 2 });
  });
  if (errors.length) throw new Error(`Could not import statement. ${errors.slice(0, 5).join("; ")}${errors.length > 5 ? `; and ${errors.length - 5} more row error(s)` : ""}.`);
  return normalizedRows;
}

export function filterByProvider(internal, provider) {
  return !provider || provider === "all" ? internal : internal.filter((transaction) => transaction.provider_code === provider);
}

/** Match statement rows to internal transactions by exact reference. */
export function reconcile(internal, statementRows) {
  const byReference = new Map();
  internal.forEach((transaction) => {
    [transaction.public_id, transaction.provider_reference, transaction.id].forEach((ref) => {
      const key = normalizeReference(ref);
      if (!key) return;
      if (!byReference.has(key)) byReference.set(key, []);
      const matches = byReference.get(key);
      if (!matches.includes(transaction)) matches.push(transaction);
    });
  });
  const matchedTransactions = new Set();
  const results = statementRows.map((statement) => {
    const candidates = byReference.get(normalizeReference(statement.reference)) || [];
    if (candidates.length > 1) {
      return { result: "ambiguous", statement, internal: null, difference_minor: null };
    }
    if (!candidates.length) {
      return { result: "missing_internal", statement, internal: null, difference_minor: null };
    }
    const transaction = candidates[0];
    if (matchedTransactions.has(transaction.public_id)) {
      return { result: "duplicate_statement", statement, internal: transaction, difference_minor: statement.amount_minor - transaction.amount_minor };
    }
    matchedTransactions.add(transaction.public_id);
    const difference = statement.amount_minor - transaction.amount_minor;
    return { result: difference ? "amount_mismatch" : "matched", statement, internal: transaction, difference_minor: difference };
  });
  internal.forEach((transaction) => {
    if (!matchedTransactions.has(transaction.public_id)) results.push({ result: "missing_statement", statement: null, internal: transaction, difference_minor: null });
  });
  return results;
}
