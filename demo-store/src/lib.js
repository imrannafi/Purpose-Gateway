import { useCallback, useEffect, useState } from "react";

const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export const taka = (n) => `৳${nf.format(Number(n) || 0)}`;

/** Minimal client-side router (pathname based). */
export function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const on = () => setPath(window.location.pathname);
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  const navigate = useCallback((to) => {
    window.history.pushState(null, "", to);
    setPath(new URL(to, window.location.origin).pathname);
    window.scrollTo(0, 0);
  }, []);
  return [path, navigate];
}

/** Cart persisted in localStorage: [{ id, quantity }]. */
export function useCart() {
  const [cart, setCart] = useState(() => {
    try { return JSON.parse(localStorage.getItem("nb_cart") || "[]"); } catch { return []; }
  });
  useEffect(() => { localStorage.setItem("nb_cart", JSON.stringify(cart)); }, [cart]);
  const add = (id) => setCart((c) => (c.some((l) => l.id === id)
    ? c.map((l) => (l.id === id ? { ...l, quantity: Math.min(20, l.quantity + 1) } : l))
    : [...c, { id, quantity: 1 }]));
  const setQty = (id, q) => setCart((c) => (q <= 0
    ? c.filter((l) => l.id !== id)
    : c.map((l) => (l.id === id ? { ...l, quantity: Math.min(20, q) } : l))));
  const clear = () => setCart([]);
  return { cart, add, setQty, clear };
}

export async function api(path, { method = "GET", body, headers = {} } = {}) {
  const res = await fetch(path, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

export const PROVIDER_NAMES = {
  bkash: "bKash", nagad: "Nagad", rocket: "Rocket", upay: "Upay", tap: "Tap", surecash: "SureCash",
  ok_wallet: "OK Wallet", mcash: "mCash", mycash: "MyCash", firstcash: "FirstCash", cellfin: "CellFin",
};

export const STATUS_LABEL = {
  initiated: "Awaiting payment", pending: "Awaiting payment", requires_action: "Paying…",
  succeeded: "Paid", cancelled: "Cancelled", expired: "Expired", failed: "Failed",
  refunded: "Refunded", partially_refunded: "Partly refunded",
};
