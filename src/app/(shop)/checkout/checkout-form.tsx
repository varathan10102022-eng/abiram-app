"use client";

import { smallPhoto } from "@/lib/photo-small";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearCart } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { makeTimeText } from "@/lib/made-to-order";
import { useCartItems } from "@/components/shop/use-cart-items";
import { placeOrder } from "../actions";
import { tenDigits } from "@/lib/mobile-input";

type Branch = { id: string; name: string; address: string; phone: string | null };

const DRAFT_KEY = "fs_checkout_draft"; // remembers contact details if the visitor leaves mid-way

function loadDraft() {
  try {
    return JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export type CheckoutPrefill = { name: string; mobile: string; address: string; city: string };

export function CheckoutForm({ branches, prefill }: { branches: Branch[]; prefill?: CheckoutPrefill | null }) {
  const router = useRouter();
  const { lines, rows, total, loading } = useCartItems();
  const [form, setForm] = useState(() => ({
    name: "", mobile: "", address: "", city: "", pincode: "", notes: "",
    branchId: branches.length === 1 ? branches[0].id : "",
    ...(typeof window === "undefined" ? {} : loadDraft()),
    // A signed-in customer's own details win over an old draft.
    ...(prefill ? Object.fromEntries(Object.entries(prefill).filter(([, v]) => v)) : {}),
    website: "",
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, startTransition] = useTransition();

  function set<K extends keyof typeof form>(k: K, v: string) {
    const next = { ...form, [k]: v };
    setForm(next);
    if (errors[k]) setErrors({ ...errors, [k]: "" });
    try {
      const { website: _hp, ...draft } = next;
      void _hp;
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {}
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    startTransition(async () => {
      const res = await placeOrder({ ...form, items: rows.map((r) => ({ variantId: r.variantId, qty: r.qty })) });
      if (res.ok) {
        clearCart();
        try {
          window.localStorage.removeItem(DRAFT_KEY);
        } catch {}
        router.replace(`/order/${res.orderId}`);
        return;
      }
      setErrors(res.fields ?? {});
      setFormError(res.error);
      if (res.changed) router.refresh();
    });
  }

  if (loading) return <p className="text-sm text-muted">Loading your cart…</p>;
  if (lines.length === 0 || rows.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-10 text-center">
        <p className="text-muted">Your cart is empty.</p>
        <Link href="/shop" className="mt-4 inline-block rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-strong">
          Browse furniture
        </Link>
      </div>
    );
  }

  const input = "w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm";
  const field = (k: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      <input
        className={`${input} ${errors[k] ? "border-red-400" : ""}`}
        value={form[k]}
        onChange={(e) => set(k, k === "mobile" ? tenDigits(e.target.value) : e.target.value)}
        aria-invalid={Boolean(errors[k])}
        {...props}
      />
      {errors[k] && <span className="text-xs text-red-700">{errors[k]}</span>}
    </label>
  );

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]" noValidate>
      <div className="space-y-6">
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-5">
          <h2 className="font-semibold">Your details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("name", "Full name", { autoComplete: "name", required: true })}
            {field("mobile", "Mobile number", { autoComplete: "tel", inputMode: "numeric", placeholder: "10-digit mobile", required: true })}
          </div>
          {field("address", "Delivery address", { autoComplete: "street-address", placeholder: "House no., street, area", required: true })}
          <div className="grid gap-4 sm:grid-cols-2">
            {field("city", "Town / city", { autoComplete: "address-level2", required: true })}
            {field("pincode", "PIN code (optional)", { autoComplete: "postal-code", inputMode: "numeric", maxLength: 6 })}
          </div>
          {/* Honeypot for bots: hidden from people and screen readers. */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="absolute -left-[9999px] h-0 w-0 opacity-0"
            value={form.website}
            onChange={(e) => setForm({ ...form, website: e.target.value })}
          />
        </section>

        <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          <h2 className="font-semibold">Nearest showroom</h2>
          <p className="text-sm text-muted">This showroom will call you and handle your order.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {branches.map((b) => (
              <label
                key={b.id}
                className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${form.branchId === b.id ? "border-brand bg-brand-soft" : "border-border hover:bg-brand-soft/50"}`}
              >
                <input type="radio" name="branch" value={b.id} checked={form.branchId === b.id} onChange={() => set("branchId", b.id)} className="mt-1 accent-[var(--brand)]" />
                <span>
                  <span className="block font-medium">{b.name}</span>
                  {b.address && b.address !== b.name && <span className="block text-sm text-muted">{b.address}</span>}
                  {b.phone && <span className="block text-sm text-muted">{b.phone}</span>}
                </span>
              </label>
            ))}
          </div>
          {errors.branchId && <p className="text-xs text-red-700">{errors.branchId}</p>}
        </section>

        <section className="space-y-2 rounded-2xl border border-border bg-surface p-5">
          <label className="block space-y-1">
            <span className="text-sm font-medium">Note for the showroom (optional)</span>
            <textarea
              className={`${input} min-h-24`}
              value={form.notes}
              maxLength={500}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="Best time to call, custom size or colour, floor / lift details…"
            />
          </label>
        </section>
      </div>

      <aside className="h-fit space-y-4 rounded-2xl border border-border bg-surface p-5 lg:sticky lg:top-20">
        <h2 className="font-semibold">Order summary</h2>
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.variantId} className="flex gap-3 text-sm">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-brand-soft">
                {r.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={smallPhoto(r.imageUrl)} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{r.name}</p>
                <p className="text-muted">
                  {r.label && `${r.label} · `}Qty {r.qty}
                </p>
                {r.makeDays !== null && <p className="text-xs font-medium text-amber-800">Made to order · {makeTimeText(r.makeDays)}</p>}
              </div>
              <span className="tabular-nums">{formatINR(r.price * r.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t border-border pt-3 text-lg font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{formatINR(total)}</span>
        </div>
        <p className="text-xs text-muted">Pay at the showroom or on delivery. Delivery charges, if any, are confirmed on the call.</p>
        {formError && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200" role="alert">{formError}</p>
        )}
        <button type="submit" disabled={pending} className="w-full rounded-lg bg-brand px-5 py-3 font-medium text-white hover:bg-brand-strong disabled:opacity-60">
          {pending ? "Placing order…" : "Place order"}
        </button>
        <Link href="/cart" className="block text-center text-sm text-brand hover:underline">Back to cart</Link>
      </aside>
    </form>
  );
}
