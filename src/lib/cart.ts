"use client";

// The cart, kept in the browser for speed. Only variant ids and quantities are stored; names and
// prices are always re-read from the server, so they can't go stale. A signed-in customer's cart is
// also saved to their account (same cart on phone and computer); visitors must sign in to use it.
// A seller's cart is the customer's list at the counter and stays on that device.

import { useSyncExternalStore } from "react";
import { saveCart } from "@/app/(shop)/actions";

export type CartLine = { variantId: string; qty: number };

const KEY = "fs_cart_v1";
export const MAX_QTY = 20;
const MAX_LINES = 50;
const EMPTY: CartLine[] = [];
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cached: CartLine[] = EMPTY;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null; // private mode / blocked storage: behave as an empty cart
  }
}

function snapshot(): CartLine[] {
  const raw = readRaw();
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    const parsed = JSON.parse(raw ?? "[]");
    cached = Array.isArray(parsed)
      ? parsed
          .filter((l) => l && typeof l.variantId === "string" && Number.isInteger(l.qty) && l.qty > 0)
          .map((l) => ({ variantId: l.variantId, qty: Math.min(l.qty, MAX_QTY) }))
          .slice(0, MAX_LINES)
      : EMPTY;
  } catch {
    cached = EMPTY;
  }
  return cached;
}

function store(lines: CartLine[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    // Storage blocked: the cart simply won't persist.
  }
  listeners.forEach((l) => l());
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;

function write(lines: CartLine[]) {
  store(lines);
  if (account?.kind !== "customer") return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void saveCart(snapshot()).catch(() => {}), 300);
}

// ─── Who is using the cart ───────────────────────────────────────────────────

export type CartAccount = { kind: "guest" } | { kind: "staff" } | { kind: "customer"; userId: string };

const OWNER_KEY = "fs_cart_owner";
let account: CartAccount | null = null; // null until the header knows who is signed in
let loadedFor: string | null = null;
const accountListeners = new Set<() => void>();

/**
 * Called by the site header. A customer gets the cart saved in their account (once per page load,
 * so a save still on its way isn't overwritten). When a customer signs out, their cart leaves this
 * browser.
 */
export function setCartAccount(next: CartAccount, saved: CartLine[] = []) {
  let owner: string | null = null;
  try {
    owner = window.localStorage.getItem(OWNER_KEY);
  } catch {}
  if (next.kind === "customer") {
    if (loadedFor !== next.userId) {
      loadedFor = next.userId;
      store(saved.slice(0, MAX_LINES));
      try {
        window.localStorage.setItem(OWNER_KEY, next.userId);
      } catch {}
    }
  } else if (owner) {
    loadedFor = null;
    store([]);
    try {
      window.localStorage.removeItem(OWNER_KEY);
    } catch {}
  }
  account = next;
  accountListeners.forEach((l) => l());
}

/** "customer", "staff", "guest" — or null while still loading. Guests are asked to sign up before using the cart. */
export function useCartAccount(): CartAccount["kind"] | null {
  return useSyncExternalStore(
    (fn) => {
      accountListeners.add(fn);
      return () => accountListeners.delete(fn);
    },
    () => account?.kind ?? null,
    () => null,
  );
}

/** Where a visitor goes to sign up before using the cart, coming back to this page afterwards. */
export function signupHref() {
  return `/signup?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
}

/** Whether this person may add to the cart now (customers and staff). Visitors are sent to sign up. */
export function useCanUseCart() {
  const who = useCartAccount();
  return who === "customer" || who === "staff";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener(); // other tabs
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Current cart lines; empty during server rendering. */
export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

export function useCartCount(): number {
  return useCart().reduce((n, l) => n + l.qty, 0);
}

export function addToCart(variantId: string, qty = 1) {
  const lines = [...snapshot()];
  const i = lines.findIndex((l) => l.variantId === variantId);
  if (i >= 0) lines[i] = { variantId, qty: Math.min(lines[i].qty + qty, MAX_QTY) };
  else if (lines.length < MAX_LINES) lines.push({ variantId, qty: Math.min(qty, MAX_QTY) });
  write(lines);
}

export function setCartQty(variantId: string, qty: number) {
  const lines = snapshot()
    .map((l) => (l.variantId === variantId ? { variantId, qty: Math.max(0, Math.min(qty, MAX_QTY)) } : l))
    .filter((l) => l.qty > 0);
  write(lines);
}

export function removeFromCart(variantId: string) {
  write(snapshot().filter((l) => l.variantId !== variantId));
}

export function clearCart() {
  write([]);
}
