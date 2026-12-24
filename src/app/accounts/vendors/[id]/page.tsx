import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/format";
import { METHOD_LABEL } from "@/lib/payment-methods";
import { getVendorLedger, showDate, STATUS_LABEL, ymd } from "@/lib/purchases";
import { PageHeader } from "@/components/ui";
import { BillActions, BillForm, UndoPaymentButton, VendorForm, VendorPaymentForm } from "../../purchases/forms";

export const metadata: Metadata = { title: "Vendor" };

/** One vendor: what's owed, pay them, their bills and payments, and a running balance. */
export default async function VendorPage({ params }: PageProps<"/accounts/vendors/[id]">) {
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  const { id } = await params;
  const [l, branches, vendors] = await Promise.all([
    getVendorLedger(id),
    db.branch.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.vendor.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!l) notFound();
  const openBills = [...l.bills].filter((b) => b.balance > 0).reverse(); // oldest first
  const card = "rounded-xl border border-border bg-surface p-4";

  return (
    <>
      <Link href="/accounts/vendors" className="mb-2 inline-block text-sm text-muted hover:text-brand">← All vendors</Link>
      <PageHeader
        title={l.vendor.name}
        subtitle={[l.vendor.phone, l.vendor.address].filter(Boolean).join(" · ") || undefined}
        actions={
          <Link href={`/accounts/purchases?month=all&vendor=${l.vendor.id}`} className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">
            Bills list
          </Link>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-brand p-4 text-white">
          <p className="text-xs opacity-80">Owed now</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatINR(l.balance)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-muted">Overdue</p>
          <p className={`mt-1 text-lg font-semibold tabular-nums ${l.overdue > 0 ? "text-red-700" : ""}`}>{formatINR(l.overdue)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-muted">Total billed</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{formatINR(l.billed)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-muted">Total paid</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{formatINR(l.paid)}</p>
        </div>
      </div>

      <section className={`${card} mb-5`}>
        <h2 className="mb-3 font-semibold">Record a payment to {l.vendor.name}</h2>
        <VendorPaymentForm
          vendorId={l.vendor.id}
          owed={l.balance}
          openBills={openBills.map((b) => ({ id: b.id, billNo: b.billNo, balance: b.balance, date: showDate(b.billDate) }))}
        />
      </section>

      <details className={`${card} mb-5`}>
        <summary className="cursor-pointer text-sm font-semibold text-brand">+ Add a bill from {l.vendor.name}</summary>
        <div className="mt-4"><BillForm vendors={vendors} branches={branches} vendorId={l.vendor.id} /></div>
      </details>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">Bills ({l.bills.length})</h2>
        {l.bills.length === 0 ? (
          <p className={`${card} text-sm text-muted`}>No bills yet.</p>
        ) : (
          <ul className="space-y-2">
            {l.bills.map((b) => (
              <li key={b.id} className={card}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">
                    Bill {b.billNo} <span className="font-normal text-muted">· {showDate(b.billDate)}</span>
                  </p>
                  <p className="tabular-nums">
                    {formatINR(b.amount)}
                    {b.balance > 0 && b.paid > 0 && <span className="text-sm text-muted"> · paid {formatINR(b.paid)}</span>}
                  </p>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.status === "PAID" ? "bg-green-100 text-green-800" : b.status === "PARTLY_PAID" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}`}>
                    {STATUS_LABEL[b.status]}
                  </span>
                  {b.overdue && <span className="rounded-full bg-red-700 px-2 py-0.5 text-xs font-medium text-white">Overdue</span>}
                  {b.balance > 0 && <span>Balance <b className="tabular-nums">{formatINR(b.balance)}</b></span>}
                  {b.dueDate && <span className="text-muted">· pay by {showDate(b.dueDate)}</span>}
                </div>
                <p className="mt-1 text-xs text-muted">
                  {b.branch}{b.note && ` · ${b.note}`}
                  {b.photoUrl && <> · <a href={b.photoUrl} target="_blank" rel="noreferrer" className="text-brand underline">photo</a></>}
                </p>
                <div className="mt-2">
                  <BillActions
                    vendors={vendors}
                    branches={branches}
                    bill={{
                      id: b.id, vendorId: l.vendor.id, billNo: b.billNo, billDate: ymd(b.billDate), dueDate: b.dueDate ? ymd(b.dueDate) : "",
                      amount: b.amount, branchId: b.branchId ?? "", note: b.note, photoUrl: b.photoUrl, paid: b.paid,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">Payments ({l.payments.length})</h2>
        {l.payments.length === 0 ? (
          <p className={`${card} text-sm text-muted`}>No payments yet.</p>
        ) : (
          <ul className="space-y-2">
            {l.payments.map((p) => (
              <li key={p.id} className={card}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold tabular-nums">{formatINR(p.amount)}</p>
                  <p className="text-sm text-muted">{showDate(p.paidOn)} · {METHOD_LABEL[p.method]}{p.reference && ` · ${p.reference}`}</p>
                </div>
                <p className="text-sm">
                  {p.against.length ? `Paid on: ${p.against.map((a) => `${a.billNo} (${formatINR(a.amount)})`).join(", ")}` : "—"}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted">by {p.by}{p.note && ` · ${p.note}`}</p>
                  <UndoPaymentButton id={p.id} label={formatINR(p.amount)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {l.entries.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 font-semibold">Statement</h2>
          <div className="overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full text-sm">
              <thead className="bg-brand-soft/60 text-left text-xs text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Details</th>
                  <th className="px-3 py-2 text-right font-medium">Bill</th>
                  <th className="px-3 py-2 text-right font-medium">Paid</th>
                  <th className="px-3 py-2 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody>
                {l.entries.map((e) => (
                  <tr key={e.key} className="border-t border-border">
                    <td className="whitespace-nowrap px-3 py-2">{showDate(e.date)}</td>
                    <td className="px-3 py-2">{e.text}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{e.debit ? formatINR(e.debit) : ""}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-green-700">{e.credit ? formatINR(e.credit) : ""}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{formatINR(e.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <details className={card}>
        <summary className="cursor-pointer text-sm font-semibold text-brand">Edit vendor details</summary>
        <div className="mt-4"><VendorForm vendor={l.vendor} /></div>
      </details>
    </>
  );
}
