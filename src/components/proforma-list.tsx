import Link from "next/link";
import { formatINR } from "@/lib/format";
import type { listProformas } from "@/lib/proforma";
import { StatusBadge } from "./ui";

type Row = Awaited<ReturnType<typeof listProformas>>[number];
const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export function ProformaList({ rows, basePath, showBranch }: { rows: Row[]; basePath: string; showBranch: boolean }) {
  if (rows.length === 0) {
    return <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">No proforma invoices yet.</p>;
  }
  const status = (r: Row) => <StatusBadge status={r.expired ? "EXPIRED" : r.status} />;
  return (
    <>
      <ul className="space-y-3 md:hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`${basePath}/${r.id}`} className="block rounded-xl border border-border bg-surface p-4 active:bg-brand-soft">
              <div className="flex items-start justify-between gap-2">
                <span>
                  <span className="font-mono font-medium text-brand">{r.serialNo}</span>
                  <span className="block text-xs text-muted">{day.format(r.createdAt)}{showBranch && ` · ${r.branch}`}</span>
                </span>
                {status(r)}
              </div>
              <p className="mt-2 font-medium">{r.customer}</p>
              <p className="flex justify-between gap-2 text-sm text-muted">
                <span>
                  {r.mobile}
                  {r.production > 0 && <span className="text-amber-800"> · {r.production} to production</span>}
                </span>
                <span className="whitespace-nowrap text-foreground tabular-nums">{formatINR(r.total)}</span>
              </p>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface md:block">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-border bg-brand-soft/50 text-left text-muted">
            <tr>
              <th className="px-4 py-2.5">Proforma</th>
              <th className="px-4 py-2.5">Customer</th>
              {showBranch && <th className="px-4 py-2.5">Branch</th>}
              <th className="px-4 py-2.5">Sales person</th>
              <th className="px-4 py-2.5 text-right">Total</th>
              <th className="px-4 py-2.5">Production</th>
              <th className="px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-brand-soft/30">
                <td className="px-4 py-2.5">
                  <Link href={`${basePath}/${r.id}`} className="font-mono font-medium text-brand hover:underline">{r.serialNo}</Link>
                  <span className="block text-xs text-muted">{day.format(r.createdAt)}</span>
                </td>
                <td className="px-4 py-2.5">
                  {r.customer}
                  <span className="block text-xs text-muted">{r.mobile}</span>
                </td>
                {showBranch && <td className="px-4 py-2.5">{r.branch}</td>}
                <td className="px-4 py-2.5">{r.seller}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(r.total)}</td>
                <td className="px-4 py-2.5">{r.production > 0 ? <span className="text-amber-800">{r.production} order{r.production === 1 ? "" : "s"}</span> : <span className="text-muted">—</span>}</td>
                <td className="px-4 py-2.5">{status(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
