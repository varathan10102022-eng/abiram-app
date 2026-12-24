import Link from "next/link";
import type { listChallans } from "@/lib/challans";

type Row = Awaited<ReturnType<typeof listChallans>>[number];

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function ChallanList({ rows, basePath, ownBranchId }: { rows: Row[]; basePath: string; ownBranchId: string | null }) {
  if (rows.length === 0) {
    return <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">No delivery challans yet.</p>;
  }
  const status = (c: Row, needsAction: boolean) =>
    c.status === "RECEIVED" ? (
      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">
        Received {c.receivedAt ? date.format(c.receivedAt) : ""}
      </span>
    ) : (
      <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 ring-1 ring-inset ring-amber-200">
        In transit{needsAction ? " — mark received" : ""}
      </span>
    );

  return (
    <>
      {/* Phones: one tappable card per challan. */}
      <ul className="space-y-3 md:hidden">
        {rows.map((c) => {
          const incoming = ownBranchId !== null && c.toBranchId === ownBranchId;
          const needsAction = incoming && c.status === "IN_TRANSIT";
          return (
            <li key={c.id}>
              <Link
                href={`${basePath}/${c.id}`}
                className={`block rounded-xl border p-4 active:bg-brand-soft ${needsAction ? "border-amber-300 bg-amber-50/60" : "border-border bg-surface"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span>
                    <span className="font-mono font-medium text-brand">{c.challanNo}</span>
                    <span className="block text-xs text-muted">
                      {ownBranchId ? `${incoming ? "Incoming" : "Outgoing"} · ` : ""}
                      {date.format(c.createdAt)}
                    </span>
                  </span>
                  {status(c, needsAction)}
                </div>
                <p className="mt-2 text-sm">
                  {c.from} → {c.to}{" "}
                  <span className="text-muted">· {c.purpose === "SOLD_AT_BRANCH" ? "Sold at branch" : "Stock transfer"}</span>
                </p>
                <p className="mt-1 flex justify-between text-sm text-muted">
                  <span>
                    <span className="font-mono">{c.vehicleNo}</span> · {c.driverName}
                  </span>
                  <span className="text-foreground tabular-nums">
                    {c.pieces} pc · {inr.format(c.amount)}
                  </span>
                </p>
              </Link>
            </li>
          );
        })}
      </ul>

    <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface md:block">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="border-b border-border bg-brand-soft/50 text-left text-muted">
          <tr>
            <th className="px-3 py-2">Challan</th>
            <th className="px-3 py-2">Date</th>
            <th className="px-3 py-2">From → To</th>
            <th className="px-3 py-2">Vehicle / driver</th>
            <th className="px-3 py-2 text-right">Pieces</th>
            <th className="px-3 py-2 text-right">Amount</th>
            <th className="px-3 py-2">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((c) => {
            const incoming = ownBranchId !== null && c.toBranchId === ownBranchId;
            const needsAction = incoming && c.status === "IN_TRANSIT";
            return (
              <tr key={c.id} className={needsAction ? "bg-amber-50/60" : ""}>
                <td className="px-3 py-2">
                  <Link href={`${basePath}/${c.id}`} className="font-mono font-medium text-brand hover:underline">
                    {c.challanNo}
                  </Link>
                  {ownBranchId && (
                    <span className="block text-xs text-muted">{incoming ? "Incoming" : "Outgoing"}</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2">{date.format(c.createdAt)}</td>
                <td className="px-3 py-2">
                  {c.from} → {c.to}
                  <span className="block text-xs text-muted">{c.purpose === "SOLD_AT_BRANCH" ? "Sold at branch" : "Stock transfer"}</span>
                </td>
                <td className="px-3 py-2">
                  <span className="font-mono">{c.vehicleNo}</span>
                  <span className="block text-xs text-muted">{c.driverName}</span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{c.pieces}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{inr.format(c.amount)}</td>
                <td className="px-3 py-2">{status(c, needsAction)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}
