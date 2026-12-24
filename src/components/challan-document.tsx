"use client";

import { useState, useTransition } from "react";
import type { ChallanView } from "@/lib/challans";
import { COMPANY } from "@/lib/company";
import { BrandLogo } from "./brand-logo";
import { receiveChallan, updateChallanPrices } from "@/app/seller/transfers/actions";

const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const PURPOSE: Record<ChallanView["purpose"], string> = {
  STOCK_TRANSFER: "Stock transfer between branches",
  SOLD_AT_BRANCH: "Sold at receiving branch",
};

export function ChallanDocument({
  challan,
  canEditPrices,
  canReceive,
}: {
  challan: ChallanView;
  canEditPrices: boolean;
  canReceive: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const priceOf = (id: string, fallback: number) => {
    const v = prices[id];
    return v === undefined ? fallback : Number(v) || 0;
  };
  const totalQty = challan.items.reduce((a, i) => a + i.quantity, 0);
  const total = challan.items.reduce((a, i) => a + i.quantity * priceOf(i.id, i.unitPrice), 0);
  const invalid = Object.values(prices).some((v) => v.trim() === "" || isNaN(Number(v)) || Number(v) < 0);

  function savePrices() {
    start(async () => {
      const changes = challan.items
        .filter((i) => prices[i.id] !== undefined && Number(prices[i.id]) !== i.unitPrice)
        .map((i) => ({ itemId: i.id, unitPrice: Number(prices[i.id]) }));
      if (changes.length === 0) {
        setEditing(false);
        return;
      }
      const res = await updateChallanPrices(challan.id, changes);
      if (res.ok) {
        setEditing(false);
        setPrices({});
        setMessage({ ok: true, text: "Prices updated." });
      } else setMessage({ ok: false, text: res.error });
    });
  }

  function receive() {
    if (!confirm(`Confirm all ${totalQty} piece(s) on ${challan.challanNo} arrived? They will be added to your stock.`)) return;
    start(async () => {
      const res = await receiveChallan(challan.id);
      setMessage(res.ok ? { ok: true, text: "Marked as received — added to your stock." } : { ok: false, text: res.error });
    });
  }

  return (
    <div className="space-y-4">
      {/* Actions (not printed) */}
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong"
        >
          🖨 Print challan
        </button>
        {canReceive && challan.status === "IN_TRANSIT" && (
          <button
            type="button"
            disabled={pending}
            onClick={receive}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            ✓ Mark received
          </button>
        )}
        {canEditPrices && !editing && (
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setMessage(null);
            }}
            className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft"
          >
            ✎ Edit prices
          </button>
        )}
        {editing && (
          <>
            <button
              type="button"
              disabled={pending || invalid}
              onClick={savePrices}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save prices"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setPrices({});
              }}
              className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-brand-soft"
            >
              Cancel
            </button>
            <span className="text-xs text-muted">Only prices can change. They don&apos;t affect stock or product prices.</span>
          </>
        )}
        {message && <span className={`text-sm ${message.ok ? "text-emerald-700" : "text-red-700"}`}>{message.text}</span>}
      </div>

      {/* The document */}
      <article className="mx-auto max-w-4xl rounded-xl border border-border bg-white p-6 text-sm text-black print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-black pb-3">
          <div>
            <BrandLogo className="h-14 w-auto" />
            <p className="mt-1 text-xs">{COMPANY.tagline}</p>
            {COMPANY.gstin && <p className="text-xs">GSTIN: {COMPANY.gstin}</p>}
          </div>
          <div className="text-right">
            <p className="text-lg font-bold tracking-wide">DELIVERY CHALLAN</p>
            <p className="font-mono">{challan.challanNo}</p>
            <p className="text-xs">{dt.format(new Date(challan.createdAt))}</p>
            <p
              className={`mt-1 inline-block rounded px-2 py-0.5 text-xs font-semibold ${
                challan.status === "RECEIVED" ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"
              }`}
            >
              {challan.status === "RECEIVED" ? "RECEIVED" : "IN TRANSIT"}
            </p>
          </div>
        </header>

        <section className="grid gap-4 border-b border-black/30 py-3 sm:grid-cols-2 print:grid-cols-2">
          <Party title="From" b={challan.from} />
          <Party title="To" b={challan.to} />
        </section>

        <section className="grid grid-cols-2 gap-x-4 gap-y-1 border-b border-black/30 py-3 sm:grid-cols-4 print:grid-cols-4">
          <Info label="Vehicle no." value={challan.vehicleNo} mono />
          <Info label="Driver" value={challan.driverName} />
          <Info label="Driver mobile" value={challan.driverPhone ?? "—"} />
          <Info label="Reason" value={PURPOSE[challan.purpose]} />
          {challan.driverDetails && <Info label="Driver details" value={challan.driverDetails} wide />}
          {challan.notes && <Info label="Notes" value={challan.notes} wide />}
        </section>

        {/* Phones: items as a list; the table below is used on larger screens and for printing. */}
        <ul className="mt-3 divide-y divide-black/15 border-y border-black md:hidden print:hidden">
          {challan.items.map((i, n) => {
            const price = priceOf(i.id, i.unitPrice);
            return (
              <li key={i.id} className="py-2.5 text-sm">
                <p className="font-medium">
                  {n + 1}. {i.productName}
                </p>
                <p className="text-xs text-muted">
                  {i.colorName && i.colorName !== "Standard" && `${i.colorName} · `}
                  <span className="break-all font-mono">{i.sku}</span>
                </p>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <span className="tabular-nums">
                    {i.quantity} ×{" "}
                    {editing ? (
                      <input
                        aria-label={`Rate for ${i.sku}`}
                        inputMode="decimal"
                        value={prices[i.id] ?? String(i.unitPrice)}
                        onChange={(e) => setPrices((p) => ({ ...p, [i.id]: e.target.value.replace(/[^\d.]/g, "") }))}
                        className="w-28 rounded border border-amber-400 bg-amber-50 px-2 py-1.5 text-right text-base"
                      />
                    ) : (
                      inr.format(price)
                    )}
                  </span>
                  <span className="font-medium tabular-nums">{inr.format(i.quantity * price)}</span>
                </div>
              </li>
            );
          })}
          <li className="flex justify-between py-2.5 font-bold">
            <span>Total · {totalQty} pc</span>
            <span className="tabular-nums">₹ {inr.format(total)}</span>
          </li>
        </ul>

        <div className="mt-3 hidden overflow-x-auto md:block print:block print:overflow-visible">
        <table className="w-full min-w-[560px] border-collapse text-sm print:min-w-0">
          <thead>
            <tr className="border-y border-black text-left">
              <th className="w-10 py-1.5 pr-2">#</th>
              <th className="py-1.5 pr-2">Product</th>
              <th className="py-1.5 pr-2">Colour</th>
              <th className="py-1.5 pr-2">SKU</th>
              <th className="py-1.5 pr-2 text-right">Qty</th>
              <th className="py-1.5 pr-2 text-right">Rate (₹)</th>
              <th className="py-1.5 text-right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            {challan.items.map((i, n) => {
              const price = priceOf(i.id, i.unitPrice);
              return (
                <tr key={i.id} className="border-b border-black/20 align-top">
                  <td className="py-1.5 pr-2">{n + 1}</td>
                  <td className="py-1.5 pr-2 font-medium">{i.productName}</td>
                  <td className="py-1.5 pr-2">{i.colorName}</td>
                  <td className="py-1.5 pr-2 font-mono text-xs">{i.sku}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{i.quantity}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">
                    {editing ? (
                      <input
                        aria-label={`Rate for ${i.sku}`}
                        inputMode="decimal"
                        value={prices[i.id] ?? String(i.unitPrice)}
                        onChange={(e) => setPrices((p) => ({ ...p, [i.id]: e.target.value.replace(/[^\d.]/g, "") }))}
                        className="w-28 rounded border border-amber-400 bg-amber-50 px-2 py-1 text-right print:hidden"
                      />
                    ) : null}
                    <span className={editing ? "hidden print:inline" : ""}>{inr.format(price)}</span>
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{inr.format(i.quantity * price)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-y-2 border-black font-bold">
              <td colSpan={4} className="py-2 pr-2 text-right">Total</td>
              <td className="py-2 pr-2 text-right tabular-nums">{totalQty}</td>
              <td />
              <td className="py-2 text-right tabular-nums">₹ {inr.format(total)}</td>
            </tr>
          </tfoot>
        </table>
        </div>
        <p className="mt-2 text-xs">Goods sent for branch transfer — not a sale invoice. Values are for reference.</p>

        <footer className="mt-12 grid grid-cols-3 gap-3 text-center text-xs md:gap-6">
          <Sign label="Prepared by" name={challan.createdBy} />
          <Sign label="Driver's signature" name={challan.driverName} />
          <Sign
            label="Received by"
            name={challan.receivedBy ? `${challan.receivedBy} · ${dt.format(new Date(challan.receivedAt!))}` : ""}
          />
        </footer>
      </article>
    </div>
  );
}

function Party({ title, b }: { title: string; b: ChallanView["from"] }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide">{title}</p>
      <p className="font-semibold">{b.name}</p>
      {b.address && b.address !== b.name && <p className="text-xs">{b.address}</p>}
      {b.phone && <p className="text-xs">Ph: {b.phone}</p>}
    </div>
  );
}

function Info({ label, value, mono, wide }: { label: string; value: string; mono?: boolean; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2 sm:col-span-4 print:col-span-4" : ""}>
      <p className="text-xs text-black/60">{label}</p>
      <p className={mono ? "font-mono font-semibold" : "font-medium"}>{value}</p>
    </div>
  );
}

function Sign({ label, name }: { label: string; name: string }) {
  return (
    <div>
      <p className="min-h-4 text-[11px]">{name}</p>
      <p className="border-t border-black pt-1">{label}</p>
    </div>
  );
}
