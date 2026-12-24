"use client";

import { useState, useTransition } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { amountInWords } from "@/lib/amount-in-words";
import { COMPANY } from "@/lib/company";
import { formatINR } from "@/lib/format";
import { gstTotals } from "@/lib/gst";
import { METHOD_LABEL, PAYMENT_METHODS, REFERENCE_HINT, type PaymentMethodName } from "@/lib/payment-methods";
import type { SaleView } from "@/lib/sales";
import { cancelSale, markSaleDelivered, recordPayment, updateInvoicePrices } from "@/app/seller/sales/actions";
import { BrandLogo } from "./brand-logo";
import { InvoiceItemsEditor } from "./invoice-items-editor";
import { StatusBadge } from "./ui";

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const field = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";

export function SaleDocument({ sale, base, created, role }: { sale: SaleView; base: "/seller" | "/admin" | "/accounts"; created: boolean; role: "SELLER" | "MASTER_ADMIN" | "ACCOUNTANT" }) {
  // The accountant records payments and prints; changing the sale is for sellers and the master admin.
  const canChange = role !== "ACCOUNTANT";
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [printWhat, setPrintWhat] = useState<string | null>(null);
  // Empty to start with: the balance can change when rates are edited, so "Full balance" fills it in fresh.
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethodName>("CASH");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [editing, setEditing] = useState(false);
  const [changingItems, setChangingItems] = useState(false);
  const [itemsNotice, setItemsNotice] = useState("");
  const [rates, setRates] = useState<Record<string, string>>({});
  const [rateErrors, setRateErrors] = useState<Record<string, string>>({});
  const docNo = sale.invoiceNo ?? sale.bookingNo;
  const rateOf = (id: string, fallback: number) => (rates[id] === undefined ? fallback : Number(rates[id]) || 0);
  const originalTotal = gstTotals(sale.items.reduce((s, i) => s + i.originalPrice * i.qty, 0), sale.gstPercent).total;

  const cancelled = sale.status === "CANCELLED";
  const canHandOver = canChange && (sale.status === "CONFIRMED" || sale.status === "READY_FOR_DELIVERY");
  const canCancel = canChange && (sale.status === "CONFIRMED" || sale.status === "IN_PRODUCTION" || sale.status === "READY_FOR_DELIVERY");
  const totalMrp = sale.items.reduce((s, i) => s + i.mrp * i.qty, 0);
  const tax = gstTotals(sale.items.reduce((s, i) => s + rateOf(i.id, i.price) * i.qty, 0), sale.gstPercent);
  const shownTotal = tax.total; // with GST when the invoice has it
  const shownBalance = Math.round((shownTotal - sale.paid) * 100) / 100;
  const saving = Math.max(0, totalMrp - tax.subtotal);

  function saveRates() {
    const changes = sale.items
      .filter((i) => rates[i.id] !== undefined && Number(rates[i.id]) !== i.price)
      .map((i) => ({ itemId: i.id, price: Number(rates[i.id]) }));
    if (changes.length === 0) {
      setEditing(false);
      return;
    }
    start(async () => {
      setError("");
      const res = await updateInvoicePrices(sale.id, changes);
      if (res.ok) {
        setEditing(false);
        setRates({});
        setRateErrors({});
        setNotice("✓ Rates updated — the print now shows them. The original rates are kept for internal use.");
      } else {
        setRateErrors(res.lines ?? {});
        setError(res.error);
      }
    });
  }

  function print(what: string, title: string) {
    flushSync(() => setPrintWhat(what));
    const prev = document.title;
    document.title = title;
    const done = () => {
      document.title = prev;
      setPrintWhat(null);
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  }

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok?: string) =>
    start(async () => {
      setError("");
      setNotice("");
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Could not save.");
      else if (ok) setNotice(ok);
    });

  // Balance after each payment, for the receipts.
  const receipts = sale.payments.map((p, i) => {
    const paidSoFar = sale.payments.slice(0, i + 1).reduce((s, x) => s + x.amount, 0);
    return { ...p, balanceAfter: Math.round((sale.total - paidSoFar) * 100) / 100 };
  });

  return (
    <div className="space-y-5">
      {created && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200 print:hidden">
          ✓ Invoice <strong>{docNo}</strong> created. Print it for the customer below.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={base === "/accounts" ? "/accounts" : `${base}/billing`} className="text-sm text-muted hover:underline">← Billing</Link>
        <div className="flex flex-wrap gap-2">
          {canChange && !cancelled && sale.status !== "DELIVERED" && !editing && !changingItems && (
            <button type="button" onClick={() => { setChangingItems(true); setError(""); setNotice(""); setItemsNotice(""); }} className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">
              ⇄ Change products
            </button>
          )}
          {canChange && !cancelled && !editing && !changingItems && (
            <button type="button" onClick={() => { setEditing(true); setError(""); setNotice(""); }} className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">
              ✎ Edit rates
            </button>
          )}
          {editing && (
            <>
              <button type="button" disabled={pending} onClick={saveRates} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60">
                {pending ? "Saving…" : "Save rates"}
              </button>
              <button type="button" onClick={() => { setEditing(false); setRates({}); setRateErrors({}); }} className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-brand-soft">Cancel</button>
            </>
          )}
          <button
            type="button"
            onClick={() => print("bill", `${docNo} ${sale.customer.name}`)}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong"
          >
            🖨 Print invoice / Save PDF
          </button>
        </div>
      </div>

      {changingItems && (
        <InvoiceItemsEditor
          key={sale.items.map((i) => `${i.id}:${i.qty}`).join(",")}
          sale={sale}
          onDone={(message) => {
            setChangingItems(false);
            setItemsNotice(message);
          }}
        />
      )}
      {itemsNotice && !changingItems && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200 print:hidden">{itemsNotice}</p>
      )}

      {Math.abs(originalTotal - sale.total) > 0.004 && (
        <div className="rounded-xl border border-border bg-surface p-4 text-sm print:hidden">
          <p className="font-medium">Internal — original vs printed</p>
          <p className="mt-1 text-muted">
            Agreed originally <strong className="text-foreground tabular-nums">{formatINR(originalTotal)}</strong> · printed on the invoice{" "}
            <strong className="text-foreground tabular-nums">{formatINR(sale.total)}</strong> · difference{" "}
            <strong className="tabular-nums">{formatINR(sale.total - originalTotal)}</strong>. Only the printed rates appear on the document.
          </p>
        </div>
      )}

      {/* Money at a glance */}
      <section className="grid grid-cols-3 gap-3 print:hidden">
        <Figure label="Invoice total" value={formatINR(sale.total)} />
        <Figure label="Received" value={formatINR(sale.paid)} tone="good" />
        <Figure label={sale.balance > 0 ? "Balance due" : "Balance"} value={formatINR(sale.balance)} tone={sale.balance > 0 && !cancelled ? "warn" : undefined} />
      </section>

      {/* Production */}
      {sale.production.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm print:hidden">
          <p className="font-medium text-amber-900">
            {sale.status === "IN_PRODUCTION" ? "Waiting for the factory" : "Sent to production"}
          </p>
          <ul className="mt-2 space-y-1">
            {sale.production.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-mono">{p.orderNo}</span> · {p.name} × {p.qty} · target {day.format(new Date(p.target))}
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-xs tabular-nums text-amber-900">{p.progress}%</span>
                  <StatusBadge status={p.status} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* What to do next */}
      {!cancelled && (sale.balance > 0 || canHandOver || canCancel || notice || error) && (
        <section className="space-y-4 rounded-xl border border-border bg-surface p-4 print:hidden">
          {sale.balance > 0 && (
            <div>
              <h2 className="font-semibold">Record a payment</h2>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium">Amount received (₹)</span>
                  <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className={`mt-1 ${field}`} />
                  <span className="mt-1 flex gap-3 text-xs">
                    <button type="button" onClick={() => setAmount(String(sale.balance))} className="text-brand underline">Full balance ({formatINR(sale.balance)})</button>
                    {sale.balance > 1 && <button type="button" onClick={() => setAmount(String(Math.round(sale.balance / 2)))} className="text-brand underline">Half</button>}
                  </span>
                </label>
                <label className="block">
                  <span className="text-sm font-medium">Paid by</span>
                  <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethodName)} className={`mt-1 ${field}`}>
                    {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
                  </select>
                </label>
                {method !== "CASH" && (
                  <label className="block">
                    <span className="text-sm font-medium">{REFERENCE_HINT[method]} <span className="font-normal text-muted">(optional)</span></span>
                    <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} className={`mt-1 ${field}`} />
                  </label>
                )}
                <label className={`block ${method === "CASH" ? "sm:col-span-2" : ""}`}>
                  <span className="text-sm font-medium">Note <span className="font-normal text-muted">(optional)</span></span>
                  <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. second instalment" className={`mt-1 ${field}`} />
                </label>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(async () => {
                    const res = await recordPayment(sale.id, { amount: Number(amount), method, reference, note });
                    if (res.ok) {
                      setNotice(`✓ Payment saved — receipt ${res.receiptNo}. Print it from the list below.`);
                      setAmount("");
                      setReference("");
                      setNote("");
                    }
                    return res.ok ? { ok: true } : res;
                  })
                }
                className="mt-3 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60"
              >
                {pending ? "Saving…" : "Record payment"}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {canHandOver && (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (sale.balance > 0 && !confirm(`${formatINR(sale.balance)} is still due. Mark as handed over anyway?`)) return;
                  run(() => markSaleDelivered(sale.id), "✓ Marked as handed over to the customer.");
                }}
                className="rounded-lg border border-brand px-4 py-2.5 text-sm font-medium text-brand hover:bg-brand-soft disabled:opacity-60"
              >
                ✓ Customer has taken the goods
              </button>
            )}
            {canCancel && !cancelling && (
              <button type="button" onClick={() => setCancelling(true)} className="ml-auto text-sm text-red-700 underline">Cancel this sale</button>
            )}
          </div>

          {cancelling && (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
              {role === "SELLER" && sale.paid > 0 ? (
                <p className="text-sm text-red-900">Money has been received on this sale, so only the master admin can cancel it and settle the refund.</p>
              ) : (
                <>
                  <p className="text-sm text-red-900">Pieces taken from stock go back on the shelf, and the factory is told to stop.</p>
                  {sale.paid > 0 && <p className="text-sm font-medium text-red-900">{formatINR(sale.paid)} was received — refund it to the customer yourself and write that below.</p>}
                  <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Why is it cancelled?" className={field} />
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => cancelSale(sale.id, reason))}
                    className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                  >
                    Yes, cancel the sale
                  </button>
                </>
              )}
              <button type="button" onClick={() => setCancelling(false)} className="ml-3 text-sm text-muted underline">Keep the sale</button>
            </div>
          )}
          {notice && <p className="text-sm text-emerald-700">{notice}</p>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </section>
      )}
      {cancelled && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900 ring-1 ring-red-200 print:hidden">
          This sale was cancelled.{sale.notes ? ` ${sale.notes.split("\n").filter((l) => l.startsWith("Cancelled")).join(" ")}` : ""}
        </p>
      )}

      {/* Payments */}
      <section className="rounded-xl border border-border bg-surface p-4 print:hidden">
        <h2 className="font-semibold">Payments received</h2>
        {receipts.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No payment received yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {receipts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span>
                  <span className="font-mono font-medium">{p.receiptNo}</span>
                  <span className="block text-xs text-muted">
                    {when.format(new Date(p.at))} · {METHOD_LABEL[p.method as PaymentMethodName]}
                    {p.reference ? ` · ${p.reference}` : ""} · {p.by}
                    {p.note ? ` · ${p.note}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-medium tabular-nums">{formatINR(p.amount)}</span>
                  <button
                    type="button"
                    onClick={() => print(p.id, `Receipt ${p.receiptNo} ${sale.customer.name}`)}
                    className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-brand-soft"
                  >
                    🖨 Receipt
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* The bill */}
      <article
        className={`mx-auto max-w-3xl rounded-2xl border border-border bg-white p-5 text-black shadow-sm md:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none ${
          printWhat && printWhat !== "bill" ? "print:hidden" : ""
        }`}
      >
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-black pb-4">
          <div>
            <BrandLogo className="h-14 w-auto" />
            <p className="mt-1 text-xs">{COMPANY.tagline}</p>
            <p className="mt-1 text-xs">
              {sale.branch.name} showroom{sale.branch.address && sale.branch.address !== sale.branch.name ? `, ${sale.branch.address}` : ""}
              {(sale.branch.phone || COMPANY.phone) && ` · ${sale.branch.phone || COMPANY.phone}`}
            </p>
            {COMPANY.gstin && <p className="text-xs">GSTIN: {COMPANY.gstin}</p>}
          </div>
          <div className="text-right">
            <p className="text-lg font-bold tracking-wide">{sale.gstPercent > 0 ? "TAX INVOICE" : "INVOICE"}</p>
            <p className="font-mono text-sm">{docNo}</p>
            {sale.quotation && <p className="text-xs">Quotation: {sale.quotation.serialNo}</p>}
            <p className="text-xs">Date: {day.format(new Date(sale.createdAt))}</p>
            <p className="text-xs">
              {sale.status === "DELIVERED" && sale.handedOverAt
                ? `Handed over: ${day.format(new Date(sale.handedOverAt))}`
                : `Delivery: ${day.format(new Date(sale.deliveryDate))}`}
            </p>
          </div>
        </header>

        <section className="grid gap-3 py-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase text-gray-500">Bill to</p>
            <p className="font-medium">{sale.customer.name}</p>
            <p>{sale.customer.mobile}</p>
            {sale.customer.address && <p className="text-gray-600">{sale.customer.address}</p>}
          </div>
          <div className="sm:text-right">
            <p className="text-xs uppercase text-gray-500">Sales person</p>
            <p>{sale.seller}</p>
          </div>
        </section>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[440px] text-sm">
            <thead>
              <tr className="border-y border-gray-400 text-left">
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-2">Item</th>
                <th className="py-2 pr-2 text-right">Qty</th>
                <th className="py-2 pr-2 text-right">MRP (₹)</th>
                <th className="py-2 pr-2 text-right">Rate (₹)</th>
                <th className="py-2 text-right">Amount (₹)</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((i, n) => (
                <tr key={i.id} className="border-b border-gray-200 align-top">
                  <td className="py-2 pr-2">{n + 1}</td>
                  <td className="py-2 pr-2">
                    <span className="font-medium">{i.name}</span>
                    {i.label && <span className="block text-xs text-gray-600">{i.label}</span>}
                    <span className="block font-mono text-[11px] text-gray-500">{i.sku}</span>
                    {i.toProduction > 0 && <span className="block text-xs text-gray-600">{i.toProduction} made to order</span>}
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">{i.qty}</td>
                  <td className="py-2 pr-2 text-right tabular-nums text-gray-600">{i.mrp.toLocaleString("en-IN")}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    {editing && (
                      <span className="print:hidden">
                        <input
                          inputMode="decimal"
                          aria-label={`Rate for ${i.name}`}
                          value={rates[i.id] ?? String(i.price)}
                          onChange={(e) => setRates((r) => ({ ...r, [i.id]: e.target.value.replace(/[^\d.]/g, "") }))}
                          onFocus={(e) => e.target.select()}
                          className={`w-24 rounded border bg-amber-50 px-2 py-1 text-right ${rateErrors[i.id] ? "border-red-500" : "border-amber-400"}`}
                        />
                        <span className="block text-xs text-gray-500">Original {i.originalPrice.toLocaleString("en-IN")}</span>
                        {rateErrors[i.id] && <span className="block text-xs text-red-700">{rateErrors[i.id]}</span>}
                      </span>
                    )}
                    <span className={editing ? "hidden print:inline" : ""}>{rateOf(i.id, i.price).toLocaleString("en-IN")}</span>
                  </td>
                  <td className="py-2 text-right font-medium tabular-nums">{(rateOf(i.id, i.price) * i.qty).toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 ml-auto w-full max-w-xs space-y-1 text-sm">
          <Line label="Total MRP" value={formatINR(totalMrp)} muted />
          {saving > 0 && <Line label="You save" value={`− ${formatINR(saving)}`} good />}
          {sale.gstPercent > 0 && (
            <>
              <Line label="Taxable value" value={formatINR(tax.subtotal)} />
              <Line label={`CGST @ ${tax.half}%`} value={formatINR(tax.cgst)} />
              <Line label={`SGST @ ${tax.half}%`} value={formatINR(tax.sgst)} />
            </>
          )}
          <Line label={`Invoice total (${sale.items.reduce((n, i) => n + i.qty, 0)} pc)`} value={formatINR(shownTotal)} bold />
          <Line label="Received" value={formatINR(sale.paid)} />
          <Line label="Balance due" value={formatINR(shownBalance)} bold={shownBalance > 0} />
        </div>
        <p className="mt-2 text-right text-xs italic text-gray-600">{amountInWords(shownTotal)}</p>

        {receipts.length > 0 && (
          <section className="mt-5 text-xs">
            <p className="font-medium uppercase text-gray-500">Payments received</p>
            <table className="mt-1 w-full">
              <tbody>
                {receipts.map((p) => (
                  <tr key={p.id} className="border-b border-gray-200">
                    <td className="py-1 pr-2 font-mono">{p.receiptNo}</td>
                    <td className="py-1 pr-2">{day.format(new Date(p.at))}</td>
                    <td className="py-1 pr-2">{METHOD_LABEL[p.method as PaymentMethodName]}</td>
                    <td className="py-1 text-right tabular-nums">{p.amount.toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {sale.notes && !cancelled && <p className="mt-4 whitespace-pre-line text-xs"><strong>Note:</strong> {sale.notes}</p>}
        {(sale.balance > 0 || sale.items.some((i) => i.toProduction > 0)) && (
          <section className="mt-5 text-xs text-gray-700">
            <p className="font-medium uppercase text-gray-500">Terms</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4">
              {sale.balance > 0 && <li>Balance of {formatINR(sale.balance)} is payable on or before delivery.</li>}
              {sale.items.some((i) => i.toProduction > 0) && <li>Made-to-order items are delivered on the date above.</li>}
            </ol>
          </section>
        )}
        <footer className="mt-10 flex justify-between gap-6 text-xs">
          <div className="w-40 border-t border-black pt-1">Customer&apos;s signature</div>
          <div className="w-40 border-t border-black pt-1 text-right">For {COMPANY.name}</div>
        </footer>
      </article>

      {/* Receipts: only on paper, one at a time */}
      {receipts.map((p) => (
        <article key={p.id} className={`hidden max-w-xl text-black ${printWhat === p.id ? "print:block" : ""}`}>
          <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
            <div>
              <BrandLogo className="h-12 w-auto" />
              <p className="mt-1 text-xs">{sale.branch.name} showroom{sale.branch.phone ? ` · ${sale.branch.phone}` : ""}</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold tracking-wide">PAYMENT RECEIPT</p>
              <p className="font-mono text-sm">{p.receiptNo}</p>
              <p className="text-xs">{when.format(new Date(p.at))}</p>
            </div>
          </header>
          <div className="space-y-2 py-4 text-sm">
            <p>
              Received with thanks from <strong>{sale.customer.name}</strong> ({sale.customer.mobile}) the sum of{" "}
              <strong>{formatINR(p.amount)}</strong>
            </p>
            <p className="text-xs italic text-gray-700">{amountInWords(p.amount)}</p>
            <p>
              By {METHOD_LABEL[p.method as PaymentMethodName]}
              {p.reference ? ` (${p.reference})` : ""}, towards invoice <span className="font-mono">{docNo}</span>
              {p.note ? ` — ${p.note}` : ""}.
            </p>
          </div>
          <table className="w-full max-w-xs text-sm">
            <tbody>
              <tr><td className="py-0.5">Bill total</td><td className="text-right tabular-nums">{formatINR(sale.total)}</td></tr>
              <tr><td className="py-0.5">Balance after this payment</td><td className="text-right font-bold tabular-nums">{formatINR(p.balanceAfter)}</td></tr>
            </tbody>
          </table>
          <footer className="mt-12 flex justify-between text-xs">
            <span>Received by {p.by}</span>
            <span className="w-40 border-t border-black pt-1 text-right">For {COMPANY.name}</span>
          </footer>
        </article>
      ))}
    </div>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: "good" | "warn" }) {
  const color = tone === "warn" ? "text-amber-800" : tone === "good" ? "text-emerald-700" : "";
  return (
    <div className="rounded-xl border border-border bg-surface p-3 sm:p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-0.5 text-lg font-semibold tabular-nums sm:text-xl ${color}`}>{value}</p>
    </div>
  );
}

function Line({ label, value, bold, muted, good }: { label: string; value: string; bold?: boolean; muted?: boolean; good?: boolean }) {
  return (
    <p className={`flex justify-between gap-4 ${bold ? "border-t border-gray-400 pt-1 font-bold" : ""} ${muted ? "text-gray-600" : ""} ${good ? "text-emerald-700" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </p>
  );
}
