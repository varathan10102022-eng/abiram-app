"use client";

import { smallPhoto } from "@/lib/photo-small";
import { useMemo, useState, useTransition } from "react";
import { createChallan } from "../actions";
import { tenDigits } from "@/lib/mobile-input";

export type StockOption = {
  variantId: string;
  sku: string;
  name: string;
  colorName: string;
  colorHex: string | null;
  available: number;
  sellingPrice: number;
  imageUrl: string | null;
};

type Line = { variantId: string; quantity: string; unitPrice: string };

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const input =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export function ChallanForm({
  fromBranch,
  branches,
  stock,
  preselect,
}: {
  fromBranch: string;
  branches: { id: string; name: string }[];
  stock: StockOption[];
  preselect: string | null;
}) {
  const byId = useMemo(() => new Map(stock.map((s) => [s.variantId, s])), [stock]);
  const [toBranchId, setToBranchId] = useState(branches.length === 1 ? branches[0].id : "");
  const [purpose, setPurpose] = useState<"STOCK_TRANSFER" | "SOLD_AT_BRANCH">("STOCK_TRANSFER");
  const [vehicleNo, setVehicleNo] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [driverDetails, setDriverDetails] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>(() => {
    const s = preselect ? stock.find((x) => x.variantId === preselect) : undefined;
    return s ? [{ variantId: s.variantId, quantity: "1", unitPrice: String(s.sellingPrice) }] : [];
  });
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const chosen = new Set(lines.map((l) => l.variantId));
  const q = search.trim().toLowerCase();
  const matches = stock
    .filter((s) => !chosen.has(s.variantId))
    .filter((s) => !q || `${s.name} ${s.sku} ${s.colorName}`.toLowerCase().includes(q))
    .slice(0, 8);

  const lineErrors = lines.map((l) => {
    const s = byId.get(l.variantId)!;
    const n = Number(l.quantity);
    if (!/^\d+$/.test(l.quantity) || n < 1) return "Enter a quantity.";
    if (n > s.available) return `Only ${s.available} in stock.`;
    if (l.unitPrice.trim() === "" || isNaN(Number(l.unitPrice)) || Number(l.unitPrice) < 0) return "Enter a price.";
    return null;
  });
  const totalQty = lines.reduce((a, l) => a + (Number(l.quantity) || 0), 0);
  const totalAmount = lines.reduce((a, l) => a + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0), 0);

  function submit() {
    setError(null);
    if (!toBranchId) return setError("Choose the branch to send to.");
    if (vehicleNo.trim().length < 4) return setError("Enter the vehicle number.");
    if (driverName.trim().length < 2) return setError("Enter the driver's name.");
    if (lines.length === 0) return setError("Add at least one product.");
    if (lineErrors.some(Boolean)) return setError("Fix the highlighted product lines.");
    start(async () => {
      const res = await createChallan({
        toBranchId,
        purpose,
        vehicleNo,
        driverName,
        driverPhone,
        driverDetails,
        notes,
        items: lines.map((l) => ({ variantId: l.variantId, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice) })),
      });
      if (res && !res.ok) setError(res.error);
    });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="mb-4 text-lg font-semibold">Transfer</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="From">
            <input className={`${input} bg-stone-50`} value={fromBranch} disabled />
          </Field>
          <Field label="To branch">
            <select className={input} value={toBranchId} onChange={(e) => setToBranchId(e.target.value)}>
              <option value="">Choose…</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </Field>
          <fieldset className="space-y-1.5 sm:col-span-2">
            <legend className="text-sm font-medium">Reason</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" checked={purpose === "STOCK_TRANSFER"} onChange={() => setPurpose("STOCK_TRANSFER")} />
                Stock transfer
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" checked={purpose === "SOLD_AT_BRANCH"} onChange={() => setPurpose("SOLD_AT_BRANCH")} />
                Sold at that branch
              </label>
            </div>
          </fieldset>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="mb-4 text-lg font-semibold">Vehicle & driver</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vehicle number">
            <input className={`${input} uppercase`} value={vehicleNo} maxLength={20} onChange={(e) => setVehicleNo(e.target.value)} placeholder="TN 55 AB 1234" />
          </Field>
          <Field label="Driver name">
            <input className={input} value={driverName} maxLength={60} onChange={(e) => setDriverName(e.target.value)} />
          </Field>
          <Field label="Driver mobile" optional>
            <input className={input} inputMode="numeric" value={driverPhone} onChange={(e) => setDriverPhone(tenDigits(e.target.value))} placeholder="10-digit mobile" />
          </Field>
          <Field label="Driver details" optional>
            <input className={input} value={driverDetails} maxLength={200} onChange={(e) => setDriverDetails(e.target.value)} placeholder="Licence no., etc." />
          </Field>
          <Field label="Notes" optional className="sm:col-span-2">
            <input className={input} value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Customer name / booking for the receiving branch" />
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold">Products</h2>
        <p className="mb-4 text-sm text-muted">
          Only items in stock at {fromBranch}. Prices are for this challan only — they don&apos;t change product prices or stock.
        </p>

        {lines.length > 0 && (
          <div className="mb-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-border text-left text-muted">
                <tr>
                  <th className="py-2 pr-3">Product</th>
                  <th className="px-3 py-2 text-right">In stock</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Price / unit (₹)</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lines.map((l, i) => {
                  const s = byId.get(l.variantId)!;
                  const err = lineErrors[i];
                  const set = (patch: Partial<Line>) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                  return (
                    <tr key={l.variantId} className={err ? "bg-red-50/50" : ""}>
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-3">
                          <Thumb url={s.imageUrl} />
                          <div>
                            <p className="font-medium">{s.name}</p>
                            <p className="text-xs text-muted">
                              <span className="font-mono">{s.sku}</span> · {s.colorName}
                            </p>
                            {err && <p className="text-xs text-red-700">{err}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{s.available}</td>
                      <td className="px-3 py-2 text-right">
                        <input
                          aria-label={`Quantity for ${s.sku}`}
                          inputMode="numeric"
                          value={l.quantity}
                          onChange={(e) => set({ quantity: e.target.value.replace(/\D/g, "") })}
                          className="w-16 rounded border border-border px-2 py-1 text-right"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          aria-label={`Price for ${s.sku}`}
                          inputMode="decimal"
                          value={l.unitPrice}
                          onChange={(e) => set({ unitPrice: e.target.value.replace(/[^\d.]/g, "") })}
                          className="w-28 rounded border border-border px-2 py-1 text-right"
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                        {inr.format((Number(l.quantity) || 0) * (Number(l.unitPrice) || 0))}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button type="button" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="text-xs text-red-700 hover:underline">
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-border font-semibold">
                <tr>
                  <td className="py-2 pr-3">Total</td>
                  <td />
                  <td className="px-3 py-2 text-right tabular-nums">{totalQty}</td>
                  <td />
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{inr.format(totalAmount)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <div className="rounded-xl border border-dashed border-border p-3">
          <input
            className={input}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={stock.length ? "Search your stock by name, SKU or colour to add…" : "No stock at your branch"}
            disabled={stock.length === 0}
            aria-label="Search stock to add"
          />
          {matches.length > 0 && (
            <ul className="mt-2 divide-y divide-border">
              {matches.map((s) => (
                <li key={s.variantId}>
                  <button
                    type="button"
                    onClick={() => {
                      setLines((ls) => [...ls, { variantId: s.variantId, quantity: "1", unitPrice: String(s.sellingPrice) }]);
                      setSearch("");
                    }}
                    className="flex w-full items-center gap-3 px-1 py-2 text-left hover:bg-brand-soft"
                  >
                    <Thumb url={s.imageUrl} />
                    <span className="flex-1">
                      <span className="font-medium">{s.name}</span>
                      <span className="block text-xs text-muted">
                        <span className="font-mono">{s.sku}</span> · {s.colorName}
                      </span>
                    </span>
                    <span className="text-xs text-muted">{s.available} in stock</span>
                    <span className="text-sm font-medium text-brand">+ Add</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div className="sticky bottom-[var(--tabbar-h,0px)] -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-border bg-background/95 px-4 py-4 backdrop-blur md:-mx-8 md:px-8">
        {error && <p role="alert" className="mr-auto text-sm text-red-700">{error}</p>}
        <span className="text-sm text-muted">
          {totalQty} piece{totalQty === 1 ? "" : "s"} · {inr.format(totalAmount)}
        </span>
        <button
          type="button"
          onClick={submit}
          disabled={pending}
          className="rounded-lg bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-strong disabled:opacity-60"
        >
          {pending ? "Generating…" : "Generate delivery challan"}
        </button>
      </div>
    </div>
  );
}

function Thumb({ url }: { url: string | null }) {
  return (
    <span className="block h-10 w-10 shrink-0 overflow-hidden rounded bg-brand-soft">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
        <img src={smallPhoto(url)} alt="" className="h-full w-full object-cover" />
      )}
    </span>
  );
}

function Field({ label, optional, className = "", children }: { label: string; optional?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-sm font-medium">
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </span>
      {children}
    </label>
  );
}
