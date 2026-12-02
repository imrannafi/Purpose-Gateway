/* Transaction list helpers shared by the mock and the live data layer. */

/** Flag likely duplicates: same amount, provider and payer within 10 minutes. */
export function withDuplicateFlags(rows) {
  const flagged = rows.map((tx) => ({ ...tx, is_duplicate: Boolean(tx.is_duplicate), duplicate_of: tx.duplicate_of || null }));
  const chronological = [...flagged].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  for (let i = 0; i < chronological.length; i++) {
    const current = chronological[i];
    if (["failed", "cancelled"].includes(current.status)) continue;
    const currentTime = new Date(current.created_at).getTime();
    for (let j = i - 1; j >= 0; j--) {
      const previous = chronological[j];
      const elapsed = currentTime - new Date(previous.created_at).getTime();
      if (elapsed > 10 * 60 * 1000) break;
      if (["failed", "cancelled"].includes(previous.status)) continue;
      const samePayer = current.card_last4 && previous.card_last4
        ? current.card_last4 === previous.card_last4
        : current.payer_account_masked && previous.payer_account_masked
          ? current.payer_account_masked === previous.payer_account_masked
          : current.customer_id === previous.customer_id;
      if (current.amount_minor !== previous.amount_minor || current.provider_code !== previous.provider_code || !samePayer) continue;
      current.is_duplicate = true;
      current.duplicate_of = previous.public_id;
      previous.is_duplicate = true;
      break;
    }
  }
  return flagged;
}

/** Calendar date (YYYY-MM-DD) in Asia/Dhaka. */
export function dhakaDate(iso) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
  const v = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${v.year}-${v.month}-${v.day}`;
}

/** Search / filter / paginate exactly like GET /transactions. */
export function filterTransactions(all, {
  search = "", status = "all", page = 1, page_size = 10,
  date_from, date_to, min_amount_minor, max_amount_minor, method, duplicates_only = false,
} = {}) {
  const q = search.trim().toLowerCase().replace(/^#/, "");
  let rows = withDuplicateFlags(all);
  if (status !== "all") rows = rows.filter((t) => t.status === status);
  if (q) rows = rows.filter((t) => [t.public_id, t.customer_name, t.order_id].some((v) => v && String(v).toLowerCase().includes(q)));
  if (date_from) rows = rows.filter((t) => dhakaDate(t.created_at) >= date_from);
  if (date_to) rows = rows.filter((t) => dhakaDate(t.created_at) <= date_to);
  if (min_amount_minor != null) rows = rows.filter((t) => t.amount_minor >= min_amount_minor);
  if (max_amount_minor != null) rows = rows.filter((t) => t.amount_minor <= max_amount_minor);
  if (method && method !== "all") rows = rows.filter((t) => t.provider_code === method);
  if (duplicates_only) rows = rows.filter((t) => t.is_duplicate);
  const total = rows.length;
  const start = (page - 1) * page_size;
  return { data: rows.slice(start, start + page_size), page, page_size, total };
}
