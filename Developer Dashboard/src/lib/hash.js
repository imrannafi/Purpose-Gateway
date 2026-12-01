/** Update the URL hash without scrolling or adding a history entry. */
export function setHash(h) {
  try {
    history.replaceState(null, "", h ? "#" + h : location.pathname + location.search);
  } catch (e) {
    /* file:// in some browsers */
  }
}

/** "#docs/payments-create" → { name: "docs", arg: "payments-create" } */
export function parseHash() {
  const parts = location.hash.slice(1).split("/");
  return { name: parts[0], arg: parts[1] ? decodeURIComponent(parts[1]) : null };
}
