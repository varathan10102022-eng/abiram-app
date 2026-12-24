import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/format";
import { getPurchases, parsePurchaseFilters, showDate, STATUS_LABEL, type BillStatus, type PurchaseRow } from "@/lib/purchases";
import { PageHeader } from "@/components/ui";
import { BillForm } from "./forms";

export const metadata: Metadata = { title: "Purchase bills" };

const STATUS_STYLE: Record<BillStatus, string> = {
  PAID: "bg-green-100 text-green-800",
  PARTLY_PAID: "bg-amber-100 text-amber-800",
  UNPAID: "bg-red-100 text-red-800",
};

function Status({ r }: { r: PurchaseRow }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
      {r.overdue && <span className="rounded-full bg-red-700 px-2 py-0.5 text-xs font-medium text-white">Overdue</span>}
    </span>
  );
}

/** Vendor bills (purchases on credit): what's billed, paid and still owed, with filters and a CSV download. */
export default async function PurchasesPage({ searchParams }: PageProps<"/accounts/purchases">) {
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  const sp = await searchParams;
  const f = parsePurchaseFilters(sp);
  const [data, branches, vendors] = await Promise.all([
    getPurchases(f),
    db.branch.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.vendor.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const qs = new URLSearchParams({
    month: f.month ?? "all",
    ...(f.branch ? { branch: f.branch } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.vendorId ? { vendor: f.vendorId } : {}),
  });
  const monthName = f.month ? new Date(`${f.month}-15T12:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : "All months";
  const field = "w-full sm:w-auto rounded-lg border border-border bg-surface px-3 py-2 text-sm";

  return (
    <>
      <PageHeader
        title="Purchase bills"
        subtitle={`${monthName} · ${data.rows.length} bill${data.rows.length === 1 ? "" : "s"}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/accounts/vendors" className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">
              Vendors &amp; pay
            </Link>
            <a href={`/accounts/purchases/export?${qs}`} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
              ⬇ Download (Excel / CSV)
            </a>
          </div>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-brand p-4 text-white">
          <p className="text-xs opacity-80">Owed to vendors (all)</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatINR(data.owed)}</p>
        </div>
        <Link href="/accounts/purchases?month=all&status=OVERDUE" className="rounded-xl border border-border bg-surface p-4 hover:border-brand">
          <p className="text-xs text-muted">Overdue</p>
          <p className={`mt-1 text-lg font-semibold tabular-nums ${data.overdue > 0 ? "text-red-700" : ""}`}>{formatINR(data.overdue)}</p>
        </Link>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Billed ({f.month ? "this month" : "shown"})</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{formatINR(data.billed)}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">{data.paidOut === null ? "Balance on bills shown" : "Paid to vendors this month"}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{formatINR(data.paidOut ?? data.balance)}</p>
        </div>
      </div>

      <details className="mb-5 rounded-xl border border-border bg-surface p-4" open={vendors.length === 0 && data.rows.length === 0}>
        <summary className="cursor-pointer text-sm font-semibold text-brand">+ Add a vendor bill</summary>
        <div className="mt-4">
          <BillForm vendors={vendors} branches={branches} vendorId={f.vendorId ?? undefined} />
        </div>
      </details>

      <form method="get" className="mb-5 grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap">
        <label className="text-xs text-muted">
          Month
          <input type="month" name="month" defaultValue={f.month ?? ""} className={`${field} mt-1 block`} />
        </label>
        <label className="text-xs text-muted">
          Vendor
          <select name="vendor" defaultValue={f.vendorId ?? ""} className={`${field} mt-1 block`}>
            <option value="">All vendors</option>
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted">
          For
          <select name="branch" defaultValue={f.branch ?? ""} className={`${field} mt-1 block`}>
            <option value="">Everywhere</option>
            <option value="HQ">Factory / head office</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name} showroom</option>)}
          </select>
        </label>
        <label className="text-xs text-muted">
          Status
          <select name="status" defaultValue={f.status ?? ""} className={`${field} mt-1 block`}>
            <option value="">All bills</option>
            <option value="OPEN">Still owed (not / partly paid)</option>
            <option value="OVERDUE">Overdue</option>
            <option value="UNPAID">Not paid</option>
            <option value="PARTLY_PAID">Partly paid</option>
            <option value="PAID">Paid</option>
          </select>
        </label>
        <button className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">Show</button>
        {f.month && <Link href={`/accounts/purchases?${new URLSearchParams({ ...Object.fromEntries(qs), month: "all" })}`} className="px-2 py-2 text-sm text-muted underline">All months</Link>}
        {(f.branch || f.status || f.vendorId) && <Link href={`/accounts/purchases?month=${f.month ?? "all"}`} className="px-2 py-2 text-sm text-muted underline">Clear</Link>}
      </form>

      {data.rows.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">No bills for these filters.</p>
      ) : (
        <>
          {/* Phones: one card per bill. */}
          <ul className="space-y-2 md:hidden">
            {data.rows.map((r) => (
              <li key={r.id} className="rounded-xl border border-border bg-surface p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <Link href={`/accounts/vendors/${r.vendorId}`} className="font-semibold text-brand underline">{r.vendor}</Link>
                  <p className="font-semibold tabular-nums">{formatINR(r.amount)}</p>
                </div>
                <p className="text-sm">Bill {r.billNo} · {showDate(r.billDate)}{r.dueDate && ` · pay by ${showDate(r.dueDate)}`}</p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <Status r={r} />
                  {r.balance > 0 && <span className="text-sm">Balance <b className="tabular-nums">{formatINR(r.balance)}</b></span>}
                </div>
                <p className="mt-1 text-xs text-muted">
                  {r.branch}{r.note && ` · ${r.note}`}
                  {r.photoUrl && <> · <a href={r.photoUrl} target="_blank" rel="noreferrer" className="text-brand underline">photo</a></>}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface md:block">
            <table className="w-full text-sm">
              <thead className="bg-brand-soft/60 text-left text-xs text-muted">
                <tr>
                  {["Bill date", "Vendor", "Bill no.", "For", "Pay by", "Status", "Amount", "Paid", "Balance"].map((h) => (
                    <th key={h} className={`px-3 py-2 font-medium ${["Amount", "Paid", "Balance"].includes(h) ? "text-right" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id} className="border-t border-border align-top">
                    <td className="whitespace-nowrap px-3 py-2">{showDate(r.billDate)}</td>
                    <td className="px-3 py-2">
                      <Link href={`/accounts/vendors/${r.vendorId}`} className="text-brand hover:underline">{r.vendor}</Link>
                      {r.note && <span className="block text-xs text-muted">{r.note}</span>}
                    </td>
                    <td className="px-3 py-2">
                      {r.billNo}
                      {r.photoUrl && <a href={r.photoUrl} target="_blank" rel="noreferrer" className="ml-1 text-xs text-brand underline">photo</a>}
                    </td>
                    <td className="px-3 py-2">{r.branch}</td>
                    <td className="whitespace-nowrap px-3 py-2">{r.dueDate ? showDate(r.dueDate) : "—"}</td>
                    <td className="px-3 py-2"><Status r={r} /></td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatINR(r.amount)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted">{formatINR(r.paid)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{r.balance > 0 ? formatINR(r.balance) : "—"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border font-semibold">
                  <td colSpan={6} className="px-3 py-2 text-right">Total</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatINR(data.billed)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatINR(data.billed - data.balance)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatINR(data.balance)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </>
  );
}
