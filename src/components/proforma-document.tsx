"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { amountInWords } from "@/lib/amount-in-words";
import { COMPANY } from "@/lib/company";
import { formatINR } from "@/lib/format";
import { GST_RATE, gstTotals } from "@/lib/gst";
import { METHOD_LABEL, PAYMENT_METHODS, REFERENCE_HINT, type PaymentMethodName } from "@/lib/payment-methods";
import { BrandLogo } from "./brand-logo";
import type { ProformaView } from "@/lib/proforma";
import { setProformaStatus, updateProformaPrices } from "@/app/seller/quotations/actions";
import { invoiceQuotation } from "@/app/seller/sales/actions";
import { StatusBadge } from "./ui";
import { invoiceBlockers } from "@/lib/make-check";

const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const stamp = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const field = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";

type Props = {
  pi: ProformaView;
  canEdit: boolean;
  /** Seller only: "payment received" turns the quotation into an invoice. */
  canInvoice?: boolean;
  /** "/seller" or "/admin" — where the invoice page lives. */
  base?: "/seller" | "/admin" | "/accounts";
  today?: string;
  defaultDelivery?: string;
};

export function ProformaDocument({ pi, canEdit, canInvoice = false, base = "/seller", today = "", defaultDelivery = "" }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [invoicing, setInvoicing] = useState(false);
  const blockers = invoiceBlockers(pi.items.map((i) => ({ name: i.name, qty: i.qty, stockHere: i.stockNow, makeable: i.makeable, makeCheck: i.makeCheck })));
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethodName>("CASH");
  const [reference, setReference] = useState("");
  const [handOver, setHandOver] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState(defaultDelivery);
  const [gst, setGst] = useState(false); // 18% GST on the invoice — off unless the seller ticks it

  const priceOf = (id: string, fallback: number) => (prices[id] === undefined ? fallback : Number(prices[id]) || 0);
  const total = pi.items.reduce((s, i) => s + i.qty * priceOf(i.id, i.price), 0);
  const originalTotal = pi.items.reduce((s, i) => s + i.qty * i.originalPrice, 0);
  const mrpTotal = pi.items.reduce((s, i) => s + i.qty * i.mrp, 0);
  const qty = pi.items.reduce((s, i) => s + i.qty, 0);
  const cancelled = pi.status === "CANCELLED";
  const expired = pi.status === "SENT" && new Date(pi.validUntil) < new Date();
  const invoiced = pi.invoice !== null;
  const shortItems = pi.items.filter((i) => i.qty > i.stockNow + i.made);
  const canHandOver = shortItems.length === 0;
  const handNow = handOver && canHandOver;
  const payNow = Number(amount) || 0;
  const tax = gstTotals(total, gst ? GST_RATE : 0);
  const invoiceTotal = tax.total;

  function print() {
    const title = document.title;
    document.title = `${pi.serialNo} ${pi.customer.name}`; // becomes the PDF file name
    window.print();
    setTimeout(() => (document.title = title), 500);
  }

  function save() {
    const changes = pi.items
      .filter((i) => prices[i.id] !== undefined && Number(prices[i.id]) !== i.price)
      .map((i) => ({ itemId: i.id, offerPrice: Number(prices[i.id]) }));
    if (changes.length === 0) {
      setEditing(false);
      return;
    }
    start(async () => {
      const res = await updateProformaPrices(pi.id, changes);
      if (res.ok) {
        setEditing(false);
        setPrices({});
        setErrors({});
        setMessage({ ok: true, text: "Prices updated — the print now shows the new rates. The original rates are kept for internal use." });
      } else {
        setErrors(res.lines ?? {});
        setMessage({ ok: false, text: res.error });
      }
    });
  }

  function cancelQuotation() {
    if (!confirm(`Cancel ${pi.serialNo}?`)) return;
    start(async () => {
      const res = await setProformaStatus(pi.id, "CANCELLED");
      setMessage(res.ok ? { ok: true, text: "Quotation cancelled." } : { ok: false, text: res.error });
    });
  }

  function makeInvoice() {
    setMessage(null);
    start(async () => {
      const res = await invoiceQuotation(pi.id, {
        payment: { amount: payNow, method, reference },
        handOverNow: handNow,
        gst,
        deliveryDate: handNow ? "" : deliveryDate,
      });
      if (res.ok) router.push(`/seller/sales/${res.id}?created=1`);
      else setMessage({ ok: false, text: res.error });
    });
  }

  const btn = "rounded-lg px-4 py-2.5 text-sm font-medium disabled:opacity-60";

  return (
    <div className="space-y-4">
      {invoiced && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200 print:hidden">
          ✓ Payment received — this is now invoice <strong>{pi.invoice!.invoiceNo}</strong>.{" "}
          <Link href={`${base}/sales/${pi.invoice!.id}`} className="font-medium underline">Open the invoice →</Link>
        </p>
      )}

      {/* Actions — not printed */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <button type="button" onClick={print} className={`${btn} bg-brand text-white hover:bg-brand-strong`}>
          ⬇ Save PDF / Print
        </button>
        {canEdit && !cancelled && !invoiced && !editing && (
          <button type="button" onClick={() => { setEditing(true); setMessage(null); }} className={`${btn} border border-brand text-brand hover:bg-brand-soft`}>
            ✎ Edit prices
          </button>
        )}
        {editing && (
          <>
            <button type="button" disabled={pending} onClick={save} className={`${btn} bg-emerald-700 text-white hover:bg-emerald-800`}>
              {pending ? "Saving…" : "Save prices"}
            </button>
            <button type="button" onClick={() => { setEditing(false); setPrices({}); setErrors({}); }} className={`${btn} border border-border hover:bg-brand-soft`}>
              Cancel
            </button>
          </>
        )}
        {canInvoice && !cancelled && !invoiced && !editing && blockers.length > 0 && (
          <p className="w-full rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
            💰 The invoice can be made once every piece is ready to sell:
            {blockers.map((b) => (
              <span key={b} className="mt-1 block">• {b}</span>
            ))}
          </p>
        )}
        {canInvoice && !cancelled && !invoiced && !editing && blockers.length === 0 && (
          <button
            type="button"
            onClick={() => {
              setInvoicing((v) => !v);
              if (!invoicing && !amount) setAmount(String(invoiceTotal));
            }}
            className={`${btn} border border-emerald-700 text-emerald-800 hover:bg-emerald-50`}
          >
            💰 Payment received → make invoice
          </button>
        )}
        {canEdit && !editing && !cancelled && !invoiced && (
          <button type="button" disabled={pending} onClick={cancelQuotation} className={`${btn} text-red-700 hover:bg-red-50`}>
            Cancel quotation
          </button>
        )}
        {message && <p className={`w-full text-sm ${message.ok ? "text-emerald-700" : "text-red-700"}`} role="status">{message.text}</p>}
      </div>

      {/* Payment received → invoice */}
      {invoicing && canInvoice && !invoiced && !cancelled && (
        <section className="space-y-4 rounded-xl border border-emerald-300 bg-emerald-50/50 p-4 print:hidden">
          <div>
            <h2 className="font-semibold">Payment received</h2>
            <p className="text-sm text-muted">
              Saving this turns {pi.serialNo} into an invoice. {pi.customOrder ? "The factory already has the order." : "Pieces in stock are taken off the shelf and anything short goes to the factory."}
            </p>
          </div>
          <label className={`flex cursor-pointer items-start gap-2 rounded-lg border bg-surface p-3 text-sm ${gst ? "border-brand" : "border-border"}`}>
            <input
              type="checkbox"
              checked={gst}
              onChange={(e) => {
                const on = e.target.checked;
                const next = gstTotals(total, on ? GST_RATE : 0).total;
                if (Number(amount) === invoiceTotal) setAmount(String(next)); // keep "full payment" in step
                setGst(on);
              }}
              className="mt-0.5 accent-[var(--color-brand)]"
            />
            <span className="flex-1">
              <strong>Add {GST_RATE}% GST</strong>
              <span className="block text-xs text-muted">
                {gst
                  ? `${formatINR(tax.subtotal)} + CGST ${tax.half}% ${formatINR(tax.cgst)} + SGST ${tax.half}% ${formatINR(tax.sgst)} = ${formatINR(tax.total)}`
                  : `Off — invoice total stays ${formatINR(total)}. Tick to add GST on top.`}
              </span>
            </span>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-medium">Amount received (₹)</span>
              <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className={`mt-1 ${field}`} />
              <span className="mt-1 flex gap-3 text-xs">
                <button type="button" onClick={() => setAmount(String(invoiceTotal))} className="text-brand underline">Full ({formatINR(invoiceTotal)})</button>
                <button type="button" onClick={() => setAmount(String(Math.round(invoiceTotal / 2)))} className="text-brand underline">Half</button>
              </span>
              {payNow > invoiceTotal && <span className="text-xs text-red-700">More than the total.</span>}
            </label>
            <label className="block">
              <span className="text-sm font-medium">Paid by</span>
              <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethodName)} className={`mt-1 ${field}`}>
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
              </select>
            </label>
            {method !== "CASH" && (
              <label className="block sm:col-span-2">
                <span className="text-sm font-medium">{REFERENCE_HINT[method]} <span className="font-normal text-muted">(optional)</span></span>
                <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} className={`mt-1 ${field}`} />
              </label>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={`flex items-start gap-2 rounded-lg border bg-surface p-3 text-sm ${handNow ? "border-brand" : "border-border"} ${canHandOver ? "cursor-pointer" : "opacity-50"}`}>
              <input type="radio" name="handover" checked={handNow} disabled={!canHandOver} onChange={() => setHandOver(true)} className="mt-0.5 accent-[var(--color-brand)]" />
              <span>
                <strong>Customer takes it now</strong>
                <span className="block text-xs text-muted">
                  {canHandOver ? "Goods leave the showroom today." : `Not possible: ${shortItems.map((i) => i.name).join(", ")} not fully in stock.`}
                </span>
              </span>
            </label>
            <label className={`flex cursor-pointer items-start gap-2 rounded-lg border bg-surface p-3 text-sm ${!handNow ? "border-brand" : "border-border"}`}>
              <input type="radio" name="handover" checked={!handNow} onChange={() => setHandOver(false)} className="mt-0.5 accent-[var(--color-brand)]" />
              <span className="flex-1">
                <strong>Deliver later</strong>
                <span className="block text-xs text-muted">{shortItems.length ? "What isn't in stock is made for this date." : "Stock is set aside until delivery."}</span>
                {!handNow && (
                  <input type="date" min={today} value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className={`mt-2 max-w-48 ${field}`} />
                )}
              </span>
            </label>
          </div>
          <button
            type="button"
            disabled={pending || payNow <= 0 || payNow > invoiceTotal}
            onClick={makeInvoice}
            className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {pending ? "Saving…" : `Save payment & make invoice (${formatINR(payNow)})`}
          </button>
        </section>
      )}

      {/* Internal: what was originally agreed (never printed) */}
      {Math.abs(originalTotal - total) > 0.004 && (
        <div className="rounded-xl border border-border bg-surface p-4 text-sm print:hidden">
          <p className="font-medium">Internal — original vs printed</p>
          <p className="mt-1 text-muted">
            Agreed at checkout <strong className="text-foreground tabular-nums">{formatINR(originalTotal)}</strong> · printed{" "}
            <strong className="text-foreground tabular-nums">{formatINR(total)}</strong> · difference{" "}
            <strong className="tabular-nums">{formatINR(total - originalTotal)}</strong>. Only the printed rates appear on the document.
          </p>
        </div>
      )}

      {pi.productionOrders.length > 0 && (
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200 print:hidden">
          <p className="font-medium">Sent to production</p>
          <ul className="mt-1 space-y-0.5">
            {pi.productionOrders.map((o) => (
              <li key={o.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  <span className="font-mono">{o.orderNo}</span> · {o.name} · {o.quantity} pc · target {day.format(new Date(o.targetDate))}
                </span>
                <StatusBadge status={o.status} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* The document */}
      <article className="mx-auto max-w-3xl rounded-2xl border border-border bg-white p-5 text-black shadow-sm md:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-black pb-4">
          <div>
            <BrandLogo className="h-14 w-auto" />
            <p className="mt-1 text-xs">{COMPANY.tagline}</p>
            <p className="mt-1 text-xs">
              {pi.branch.name} showroom{pi.branch.address && pi.branch.address !== pi.branch.name ? `, ${pi.branch.address}` : ""}
              {(pi.branch.phone || COMPANY.phone) && ` · ${pi.branch.phone || COMPANY.phone}`}
            </p>
            {COMPANY.gstin && <p className="text-xs">GSTIN: {COMPANY.gstin}</p>}
          </div>
          <div className="text-right">
            <p className="text-lg font-bold tracking-wide">QUOTATION</p>
            <p className="font-mono text-sm">{pi.serialNo}</p>
            <p className="text-xs">Date: {day.format(new Date(pi.createdAt))}</p>
            <p className="text-xs">Valid until: {day.format(new Date(pi.validUntil))}</p>
            <div className="mt-1 print:hidden">
              <StatusBadge status={expired ? "EXPIRED" : pi.status} />
            </div>
          </div>
        </header>

        <section className="grid gap-4 border-b border-black/30 py-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-black/60">Quotation for</p>
            <p className="font-semibold">{pi.customer.name}</p>
            <p>{pi.customer.mobile}</p>
            {pi.customer.address && <p>{pi.customer.address}</p>}
          </div>
          <div className="sm:text-right">
            <p className="text-xs uppercase tracking-wide text-black/60">Sales person</p>
            <p>{pi.seller.name}</p>
          </div>
        </section>

        {/* Items: list on phones, table on larger screens and in print */}
        <ul className="divide-y divide-black/15 border-b border-black md:hidden print:hidden">
          {pi.items.map((i, n) => (
            <li key={i.id} className="py-3 text-sm">
              <p className="font-medium">{n + 1}. {i.name}</p>
              <p className="text-xs text-black/60">{[i.label, i.sku].filter(Boolean).join(" · ")}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="tabular-nums">
                  {i.qty} × {editing ? <RateInput i={i} prices={prices} setPrices={setPrices} error={errors[i.id]} /> : `₹${inr.format(priceOf(i.id, i.price))}`}
                  {i.mrp > priceOf(i.id, i.price) && <span className="ml-1 text-xs text-black/50 line-through">₹{inr.format(i.mrp)}</span>}
                </span>
                <span className="font-semibold tabular-nums">₹{inr.format(i.qty * priceOf(i.id, i.price))}</span>
              </div>
              {editing && <p className="text-xs text-black/50">Original ₹{inr.format(i.originalPrice)}</p>}
              {errors[i.id] && <p className="text-xs text-red-700">{errors[i.id]}</p>}
            </li>
          ))}
        </ul>

        <table className="hidden w-full border-collapse text-sm md:table print:table">
          <thead>
            <tr className="border-b border-black text-left">
              <th className="w-8 py-2 pr-2">#</th>
              <th className="py-2 pr-2">Item</th>
              <th className="py-2 pr-2 text-right">Qty</th>
              <th className="py-2 pr-2 text-right">MRP (₹)</th>
              <th className="py-2 pr-2 text-right">Rate (₹)</th>
              <th className="py-2 text-right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            {pi.items.map((i, n) => (
              <tr key={i.id} className="border-b border-black/15 align-top">
                <td className="py-2 pr-2">{n + 1}</td>
                <td className="py-2 pr-2">
                  <span className="font-medium">{i.name}</span>
                  <span className="block text-xs text-black/60">{[i.label, i.sku].filter(Boolean).join(" · ")}</span>
                </td>
                <td className="py-2 pr-2 text-right tabular-nums">{i.qty}</td>
                <td className="py-2 pr-2 text-right tabular-nums text-black/60">{inr.format(i.mrp)}</td>
                <td className="py-2 pr-2 text-right tabular-nums">
                  {editing ? (
                    <span className="print:hidden">
                      <RateInput i={i} prices={prices} setPrices={setPrices} error={errors[i.id]} />
                      <span className="block text-xs text-black/50">Original ₹{inr.format(i.originalPrice)}</span>
                    </span>
                  ) : null}
                  <span className={editing ? "hidden print:inline" : ""}>{inr.format(priceOf(i.id, i.price))}</span>
                  {errors[i.id] && <span className="block text-xs text-red-700 print:hidden">{errors[i.id]}</span>}
                </td>
                <td className="py-2 text-right font-medium tabular-nums">{inr.format(i.qty * priceOf(i.id, i.price))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="mt-3 flex flex-col items-end gap-1 text-sm">
          <p className="flex w-full max-w-xs justify-between"><span>Total MRP</span><span className="tabular-nums">₹{inr.format(mrpTotal)}</span></p>
          {mrpTotal > total && (
            <p className="flex w-full max-w-xs justify-between text-emerald-700"><span>You save</span><span className="tabular-nums">− ₹{inr.format(mrpTotal - total)}</span></p>
          )}
          <p className="flex w-full max-w-xs justify-between border-t-2 border-black pt-1 text-base font-bold">
            <span>Total ({qty} pc)</span>
            <span className="tabular-nums">₹{inr.format(total)}</span>
          </p>
        </section>
        <p className="mt-2 text-right text-xs italic">{amountInWords(total)}</p>

        {pi.stockNote && <p className="mt-4 rounded border border-black px-3 py-2 text-sm font-semibold">{pi.stockNote}</p>}

        {pi.notes && (
          <section className="mt-4 text-sm">
            <p className="text-xs uppercase tracking-wide text-black/60">Notes</p>
            <p className="whitespace-pre-line">{pi.notes}</p>
          </section>
        )}

        <section className="mt-5 text-xs text-black/70">
          <p className="font-semibold text-black">Terms</p>
          <ol className="list-decimal pl-4">
            <li>This is a quotation. An invoice is issued when payment is received.</li>
            <li>Rates are valid until {day.format(new Date(pi.validUntil))}. Made-to-order items are confirmed on advance payment.</li>
          </ol>
        </section>

        <footer className="mt-12 flex justify-between gap-6 text-center text-xs">
          <div className="w-40 border-t border-black pt-1">Customer&apos;s signature</div>
          <div className="w-40 border-t border-black pt-1">For {COMPANY.name}</div>
        </footer>
        {pi.pricesEditedAt && (
          <p className="mt-4 text-[10px] text-black/40 print:hidden">Prices last edited {stamp.format(new Date(pi.pricesEditedAt))}</p>
        )}
      </article>
    </div>
  );
}

function RateInput({
  i,
  prices,
  setPrices,
  error,
}: {
  i: ProformaView["items"][number];
  prices: Record<string, string>;
  setPrices: (fn: (p: Record<string, string>) => Record<string, string>) => void;
  error?: string;
}) {
  return (
    <input
      inputMode="decimal"
      aria-label={`Rate for ${i.name}`}
      value={prices[i.id] ?? String(i.price)}
      onChange={(e) => setPrices((p) => ({ ...p, [i.id]: e.target.value.replace(/[^\d.]/g, "") }))}
      onFocus={(e) => e.target.select()}
      className={`w-28 rounded border bg-amber-50 px-2 py-1 text-right ${error ? "border-red-500" : "border-amber-400"}`}
    />
  );
}
