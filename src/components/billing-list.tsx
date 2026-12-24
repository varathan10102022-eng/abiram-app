import Link from "next/link";
import { formatINR } from "@/lib/format";
import { BILLING_TABS, type BillingRow, type BillingTab, type listBilling } from "@/lib/billing";
import { telHref, whatsappHref } from "@/lib/showrooms";
import { StatusBadge } from "./ui";

type Data = Awaited<ReturnType<typeof listBilling>>;
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const TAB_LABEL: Record<BillingTab, string> = { QUOTES: "Quotations", INVOICES: "Invoices", DUE: "Balance due", ALL: "All" };

const href = (r: BillingRow, base: string) => (r.kind === "QUOTATION" ? `${base}/quotations/${r.id}` : `${base}/sales/${r.id}`);

function Kind({ r }: { r: BillingRow }) {
  return r.kind === "QUOTATION" ? (
    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 ring-1 ring-sky-200">Quotation</span>
  ) : (
    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">Invoice</span>
  );
}

export function BillingList({ data, tab, basePath, base, showBranch }: { data: Data; tab: BillingTab; basePath: string; base: string; showBranch: boolean }) {
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {BILLING_TABS.map((t) => (
          <Link
            key={t}
            href={`${basePath}?tab=${t}`}
            className={`rounded-full border px-3.5 py-1.5 text-sm ${t === tab ? "border-brand bg-brand text-white" : "border-border bg-surface hover:bg-brand-soft"}`}
          >
            {TAB_LABEL[t]} <span className="opacity-70">{data.counts[t]}</span>
          </Link>
        ))}
      </div>

      {data.dueTotal > 0 && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Customers still owe <strong className="tabular-nums">{formatINR(data.dueTotal)}</strong>.{" "}
          {tab !== "DUE" && <Link href={`${basePath}?tab=DUE`} className="font-medium underline">See who</Link>}
        </p>
      )}

      {data.rows.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
          {tab === "QUOTES" ? "No open quotations. Pick products in the store and check out to make one." : "Nothing here yet."}
        </p>
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {data.rows.map((r) => (
              <li key={`${r.kind}-${r.id}`} className="overflow-hidden rounded-xl border border-border bg-surface">
                <Link href={href(r, base)} className="block p-4 active:bg-brand-soft">
                  <div className="flex items-start justify-between gap-2">
                    <span>
                      <span className="font-mono font-medium text-brand">{r.no}</span>
                      <span className="block text-xs text-muted">{day.format(new Date(r.createdAt))}{showBranch && ` · ${r.branch}`}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <Kind r={r} />
                      <StatusBadge status={r.status} />
                    </span>
                  </div>
                  <p className="mt-2 font-medium">{r.customer}</p>
                  <div className="mt-1 flex justify-between gap-2 text-sm">
                    <span className="text-muted">{r.mobile}</span>
                    <span className="tabular-nums">{formatINR(r.total)}</span>
                  </div>
                  {r.kind === "INVOICE" && r.status !== "CANCELLED" && (
                    <p className="mt-1 flex justify-between text-xs">
                      <span className="text-muted">Paid {formatINR(r.paid)}</span>
                      {r.balance > 0 ? <span className="font-medium text-amber-800">Balance {formatINR(r.balance)}</span> : <span className="text-emerald-700">✓ Fully paid</span>}
                    </p>
                  )}
                </Link>
                {/* Outside the link, so tapping Call / WhatsApp doesn't open the invoice. */}
                {r.kind === "INVOICE" && r.balance > 0 && r.status !== "CANCELLED" && (
                  <div className="flex justify-end border-t border-border bg-amber-50/60 px-4 py-2.5">
                    <Remind r={r} big />
                  </div>
                )}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface md:block">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-b border-border bg-brand-soft/50 text-left text-muted">
                <tr>
                  <th className="px-4 py-2.5">Number</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Customer</th>
                  {showBranch && <th className="px-4 py-2.5">Branch</th>}
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">Paid</th>
                  <th className="px-4 py-2.5 text-right">Balance</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.rows.map((r) => (
                  <tr key={`${r.kind}-${r.id}`} className="hover:bg-brand-soft/30">
                    <td className="px-4 py-2.5">
                      <Link href={href(r, base)} className="font-mono font-medium text-brand hover:underline">{r.no}</Link>
                      <span className="block text-xs text-muted">{day.format(new Date(r.createdAt))}</span>
                    </td>
                    <td className="px-4 py-2.5"><Kind r={r} /></td>
                    <td className="px-4 py-2.5">
                      {r.customer}
                      <span className="block text-xs text-muted">{r.mobile}</span>
                    </td>
                    {showBranch && <td className="px-4 py-2.5">{r.branch}</td>}
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(r.total)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-muted">{r.kind === "INVOICE" ? formatINR(r.paid) : "—"}</td>
                    <td className={`px-4 py-2.5 text-right tabular-nums ${r.balance > 0 ? "font-medium text-amber-800" : "text-muted"}`}>
                      {r.kind === "INVOICE" ? formatINR(r.balance) : "—"}
                    </td>
                    <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-2.5 text-right">{r.kind === "INVOICE" && r.balance > 0 && r.status !== "CANCELLED" && <Remind r={r} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

/** Call / WhatsApp reminder for a customer who still owes money. */
export function Remind({ r, big = false }: { r: Pick<BillingRow, "customer" | "mobile" | "balance" | "no">; big?: boolean }) {
  const wa = whatsappHref(r.mobile, `Hello ${r.customer}, a reminder from Abirami Home Furniture: ${formatINR(r.balance)} is pending on invoice ${r.no}. Thank you!`);
  // Phones get finger-sized buttons; the desktop table keeps them small.
  const btn = big
    ? "rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium hover:bg-brand-soft"
    : "rounded-md border border-border px-2 py-1 text-xs hover:bg-brand-soft";
  return (
    <span className="inline-flex gap-2">
      <a href={telHref(r.mobile)} className={btn}>📞 Call</a>
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={`${btn} text-emerald-800`}>WhatsApp</a>}
    </span>
  );
}
