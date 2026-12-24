import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/format";
import { METHOD_LABEL, PAYMENT_METHODS } from "@/lib/payment-methods";
import { getPaymentsReport, parsePaymentFilters } from "@/lib/payments-report";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Payments" };

const when = (d: Date) =>
  d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Every payment received — cash, UPI, card… — by month, showroom and method, with totals and a CSV download. */
export default async function AccountsPaymentsPage({ searchParams }: PageProps<"/accounts/payments">) {
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  const sp = await searchParams;
  const f = parsePaymentFilters(sp);
  const [report, branches] = await Promise.all([
    getPaymentsReport(f),
    db.branch.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const qs = new URLSearchParams({ month: f.month, ...(f.branchId ? { branch: f.branchId } : {}), ...(f.method ? { method: f.method } : {}) });
  const monthName = new Date(`${f.month}-15T12:00:00+05:30`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const field = "rounded-lg border border-border bg-surface px-3 py-2 text-sm";

  return (
    <>
      <PageHeader
        title="Payments received"
        subtitle={`${monthName} · ${report.rows.length} payment${report.rows.length === 1 ? "" : "s"}`}
        actions={
          <a href={`/accounts/payments/export?${qs}`} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
            ⬇ Download (Excel / CSV)
          </a>
        }
      />

      <form method="get" className="mb-5 flex flex-wrap items-end gap-2">
        <label className="text-xs text-muted">
          Month
          <input type="month" name="month" defaultValue={f.month} className={`${field} mt-1 block`} />
        </label>
        <label className="text-xs text-muted">
          Showroom
          <select name="branch" defaultValue={f.branchId ?? ""} className={`${field} mt-1 block`}>
            <option value="">All showrooms</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted">
          Paid by
          <select name="method" defaultValue={f.method ?? ""} className={`${field} mt-1 block`}>
            <option value="">All methods</option>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
          </select>
        </label>
        <button className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">Show</button>
        {(f.branchId || f.method) && <Link href={`/accounts/payments?month=${f.month}`} className="px-2 py-2 text-sm text-muted underline">Clear</Link>}
      </form>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-brand p-4 text-white">
          <p className="text-xs opacity-80">Total received</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatINR(report.total)}</p>
        </div>
        {report.byMethod.map((m) => (
          <div key={m.method} className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">{METHOD_LABEL[m.method]}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{formatINR(m.amount)}</p>
          </div>
        ))}
      </div>
      {!f.branchId && report.byBranch.length > 1 && (
        <p className="-mt-3 mb-5 text-sm text-muted">
          {report.byBranch.map((b) => `${b.name}: ${formatINR(b.amount)}`).join(" · ")}
        </p>
      )}

      {report.rows.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">No payments in {monthName} for these filters.</p>
      ) : (
        <>
          {/* Phones: one card per payment. */}
          <ul className="space-y-2 md:hidden">
            {report.rows.map((r) => (
              <li key={r.id} className="rounded-xl border border-border bg-surface p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold tabular-nums">{formatINR(r.amount)}</p>
                  <p className="text-xs text-muted">{when(r.at)}</p>
                </div>
                <p className="text-sm">{r.customer} · {METHOD_LABEL[r.method]}{r.reference && ` · ${r.reference}`}</p>
                <p className="text-xs text-muted">
                  <Link href={`/accounts/sales/${r.saleId}`} className="font-mono text-brand underline">{r.invoiceNo}</Link> · {r.receiptNo} · {r.branch} · by {r.by}
                  {r.cancelled && <span className="ml-1 font-medium text-red-700">(sale cancelled)</span>}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface md:block">
            <table className="w-full text-sm">
              <thead className="bg-brand-soft/60 text-left text-xs text-muted">
                <tr>
                  {["Date", "Receipt", "Invoice", "Customer", "Showroom", "Paid by", "Reference", "Received by", "Amount"].map((h) => (
                    <th key={h} className={`px-3 py-2 font-medium ${h === "Amount" ? "text-right" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="whitespace-nowrap px-3 py-2">{when(r.at)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{r.receiptNo}</td>
                    <td className="px-3 py-2">
                      <Link href={`/accounts/sales/${r.saleId}`} className="font-mono text-xs text-brand hover:underline">{r.invoiceNo}</Link>
                      {r.cancelled && <span className="block text-xs text-red-700">sale cancelled</span>}
                    </td>
                    <td className="px-3 py-2">{r.customer}<span className="block text-xs text-muted">{r.mobile}</span></td>
                    <td className="px-3 py-2">{r.branch}</td>
                    <td className="px-3 py-2">{METHOD_LABEL[r.method]}</td>
                    <td className="px-3 py-2 text-muted">{r.reference || "—"}</td>
                    <td className="px-3 py-2">{r.by}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{formatINR(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border font-semibold">
                  <td colSpan={8} className="px-3 py-2 text-right">Total</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatINR(report.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </>
  );
}
