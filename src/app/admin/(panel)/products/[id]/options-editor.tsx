"use client";

import { useState, useTransition } from "react";
import { addOption, removeOption, saveOptions, type EditResult } from "./actions";

export type OptionView = {
  variantId: string;
  sku: string;
  colorName: string;
  colorHex: string | null;
  sizeLabel: string;
  mrp: number;
  selling: number;
  min: number | null;
  stock: number;
};

const input = "w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const num = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(/[,₹\s]/g, "")));

/** Master admin: size, MRP, selling price and lowest price per colour / size; add or remove options. */
export function OptionsEditor({ productId, options }: { productId: string; options: OptionView[] }) {
  const initial = () =>
    Object.fromEntries(
      options.map((o) => [o.variantId, { size: o.sizeLabel, mrp: String(o.mrp), selling: String(o.selling), min: o.min === null ? "" : String(o.min) }]),
    );
  const [rows, setRows] = useState(initial);
  const [result, setResult] = useState<EditResult | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const rowErrors = result && !result.ok ? (result.rows ?? {}) : {};
  const sized = options.some((o) => o.sizeLabel) || options.length > 1;

  const set = (id: string, patch: Partial<(typeof rows)[string]>) => {
    setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));
    setResult(null);
    setSaved(false);
  };

  function save() {
    start(async () => {
      const res = await saveOptions(
        productId,
        options.map((o) => {
          const r = rows[o.variantId];
          return { variantId: o.variantId, sizeLabel: r.size, mrp: num(r.mrp), selling: num(r.selling), min: r.min.trim() === "" ? null : num(r.min) };
        }),
      );
      setResult(res);
      setSaved(res.ok);
    });
  }

  function remove(o: OptionView) {
    const label = [o.colorName, o.sizeLabel].filter(Boolean).join(" · ");
    if (!confirm(`Remove "${label}" with its photos and stock? This can't be undone.`)) return;
    start(async () => {
      const res = await removeOption(productId, o.variantId);
      if (!res.ok) setResult(res);
    });
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="text-lg font-semibold">Sizes &amp; prices</h2>
      <p className="mb-4 text-sm text-muted">
        One row per colour / size. Lowest price is the least a seller may give — leave it empty to use the shop-wide limit.
        The website shows the cheapest row&apos;s price.
      </p>

      <div className="space-y-3">
        {options.map((o) => {
          const r = rows[o.variantId];
          const err = rowErrors[o.variantId];
          return (
            <div key={o.variantId} className={`rounded-xl border p-3 ${err ? "border-red-300 bg-red-50/40" : "border-border"}`}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <span className="h-4 w-4 rounded-full ring-1 ring-black/10" style={{ background: o.colorHex ?? "#ccc" }} />
                  {o.colorName}
                  <span className="font-mono text-xs font-normal text-muted">{o.sku}</span>
                  <span className="text-xs font-normal text-muted">· {o.stock} in stock</span>
                </p>
                {options.length > 1 && (
                  <button type="button" disabled={pending} onClick={() => remove(o)} className="rounded-md border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-60">
                    Remove
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="space-y-1 text-xs text-muted">
                  Size {sized ? "" : "(optional)"}
                  <input className={input} value={r.size} maxLength={40} placeholder="e.g. 6 x 6½ ft" onChange={(e) => set(o.variantId, { size: e.target.value })} />
                </label>
                <label className="space-y-1 text-xs text-muted">
                  MRP ₹
                  <input className={input} inputMode="decimal" value={r.mrp} onChange={(e) => set(o.variantId, { mrp: e.target.value })} />
                </label>
                <label className="space-y-1 text-xs text-muted">
                  Selling price ₹
                  <input className={input} inputMode="decimal" value={r.selling} onChange={(e) => set(o.variantId, { selling: e.target.value })} />
                </label>
                <label className="space-y-1 text-xs text-muted">
                  Lowest price ₹
                  <input className={input} inputMode="decimal" value={r.min} placeholder="shop limit" onChange={(e) => set(o.variantId, { min: e.target.value })} />
                </label>
              </div>
              {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" disabled={pending} onClick={save} className="rounded-lg bg-brand px-5 py-2 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60">
          {pending ? "Saving…" : "Save sizes & prices"}
        </button>
        {saved && <p className="text-sm text-emerald-700">Saved ✓</p>}
        {result && !result.ok && <p className="text-sm text-red-700">{result.error}</p>}
      </div>

      <AddOption productId={productId} defaults={options[0]} />
    </section>
  );
}

function AddOption({ productId, defaults }: { productId: string; defaults?: OptionView }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    colorName: defaults?.colorName ?? "",
    colorHex: defaults?.colorHex ?? "#a0743c",
    sizeLabel: "",
    mrp: defaults ? String(defaults.mrp) : "",
    selling: defaults ? String(defaults.selling) : "",
  });
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-5 rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">
        + Add colour or size
      </button>
    );
  }
  return (
    <div className="mt-5 rounded-xl border border-dashed border-brand/50 bg-brand-soft/30 p-4">
      <p className="mb-3 text-sm font-medium">New colour / size</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <label className="space-y-1 text-xs text-muted">
          Colour
          <input className={input} value={f.colorName} maxLength={40} placeholder="Standard" onChange={(e) => setF({ ...f, colorName: e.target.value })} />
        </label>
        <label className="space-y-1 text-xs text-muted">
          Swatch
          <input type="color" className="h-[38px] w-full rounded-lg border border-border bg-surface" value={f.colorHex ?? "#a0743c"} onChange={(e) => setF({ ...f, colorHex: e.target.value })} />
        </label>
        <label className="space-y-1 text-xs text-muted">
          Size
          <input className={input} value={f.sizeLabel} maxLength={40} placeholder="e.g. 5 x 6½ ft" onChange={(e) => setF({ ...f, sizeLabel: e.target.value })} />
        </label>
        <label className="space-y-1 text-xs text-muted">
          MRP ₹
          <input className={input} inputMode="decimal" value={f.mrp} onChange={(e) => setF({ ...f, mrp: e.target.value })} />
        </label>
        <label className="space-y-1 text-xs text-muted">
          Selling ₹
          <input className={input} inputMode="decimal" value={f.selling} onChange={(e) => setF({ ...f, selling: e.target.value })} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError("");
              const res = await addOption(productId, { ...f, colorHex: f.colorHex ?? "", mrp: num(f.mrp), selling: num(f.selling) });
              if (res.ok) {
                setOpen(false);
                setF((x) => ({ ...x, sizeLabel: "" }));
              } else setError(res.error);
            })
          }
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60"
        >
          {pending ? "Adding…" : "Add"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-brand-soft">
          Cancel
        </button>
        {error && <p className="text-sm text-red-700">{error}</p>}
      </div>
      <p className="mt-2 text-xs text-muted">Stock starts at 0 — add quantities on the stock sheet. Add its photos in the Photos section below.</p>
    </div>
  );
}
