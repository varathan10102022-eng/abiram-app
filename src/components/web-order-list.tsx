import Link from "next/link";
import { formatINR } from "@/lib/format";
import { WEB_ORDER_TABS, type WebOrderTab, type listWebOrders } from "@/lib/web-orders";
import { StatusBadge } from "./ui";

const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const TAB_LABEL: Record<WebOrderTab, string> = { NEW: "New", CONFIRMED: "Confirmed", COMPLETED: "Completed", CANCELLED: "Cancelled", ALL: "All" };

export function WebOrderList({
  data,
  tab,
  basePath,
  showBranch,
}: {
  data: Awaited<ReturnType<typeof listWebOrders>>;
  tab: WebOrderTab;
  basePath: string;
  showBranch: boolean;
}) {
  const all = Object.values(data.counts).reduce((a, b) => a + (b ?? 0), 0);
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {WEB_ORDER_TABS.map((t) => {
          const n = t === "ALL" ? all : (data.counts[t] ?? 0);
          return (
            <Link
              key={t}
              href={`${basePath}?tab=${t}`}
              className={`rounded-full border px-3.5 py-1.5 text-sm ${t === tab ? "border-brand bg-brand text-white" : "border-border bg-surface hover:bg-brand-soft"}`}
            >
              {TAB_LABEL[t]} <span className="opacity-70">{n}</span>
            </Link>
          );
        })}
      </div>

      {data.orders.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">No {tab === "ALL" ? "" : TAB_LABEL[tab].toLowerCase()} orders.</p>
      ) : (
        <>
        {/* Phones: one tappable card per order. */}
        <ul className="space-y-3 md:hidden">
          {data.orders.map((o) => (
            <li key={o.id}>
              <Link href={`${basePath}/${o.id}`} className="block rounded-xl border border-border bg-surface p-4 active:bg-brand-soft">
                <div className="flex items-start justify-between gap-2">
                  <span>
                    <span className="font-mono font-medium text-brand">{o.orderNo}</span>
                    <span className="block text-xs text-muted">{when.format(o.createdAt)}</span>
                  </span>
                  <StatusBadge status={o.status} />
                </div>
                <p className="mt-2 font-medium">{o.name}</p>
                <p className="flex justify-between gap-2 text-sm text-muted">
                  <span>
                    {o.mobile} · {o.city}
                    {showBranch && ` · ${o.branch}`}
                  </span>
                  <span className="whitespace-nowrap text-foreground tabular-nums">
                    {o.items} item{o.items === 1 ? "" : "s"} · {formatINR(o.total)}
                  </span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface md:block">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border bg-brand-soft/50 text-left text-muted">
              <tr>
                <th className="px-4 py-2.5">Order</th>
                <th className="px-4 py-2.5">Customer</th>
                {showBranch && <th className="px-4 py-2.5">Branch</th>}
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Placed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.orders.map((o) => (
                <tr key={o.id} className="hover:bg-brand-soft/30">
                  <td className="px-4 py-2.5">
                    <Link href={`${basePath}/${o.id}`} className="font-mono font-medium text-brand hover:underline">{o.orderNo}</Link>
                    <span className="block text-xs text-muted">{o.items} item{o.items === 1 ? "" : "s"}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    {o.name}
                    <span className="block text-xs text-muted">{o.mobile} · {o.city}</span>
                  </td>
                  {showBranch && <td className="px-4 py-2.5">{o.branch}</td>}
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(o.total)}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={o.status} /></td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-muted">{when.format(o.createdAt)}</td>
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
