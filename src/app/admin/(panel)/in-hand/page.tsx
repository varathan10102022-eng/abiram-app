import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { formatINR, formatDate } from "@/lib/format";
import { getOrdersInHand } from "@/lib/owner-reports";

export const metadata: Metadata = { title: "Orders in hand" };

type Order = Awaited<ReturnType<typeof getOrdersInHand>>["orders"][number];

// Most important first. Orders that are ready and only waiting for the customer go to the bottom.
const GROUPS = [
  { status: "IN_PRODUCTION", title: "In production", hint: "Being made in the factory", tone: "bg-amber-100 text-amber-900" },
  { status: "CONFIRMED", title: "Confirmed", hint: "Order taken, not started or not ready yet", tone: "bg-sky-100 text-sky-900" },
  { status: "READY_FOR_DELIVERY", title: "Ready, not yet delivered", hint: "Waiting for the customer to take it", tone: "bg-stone-200 text-stone-700" },
] as const;

/** Owner: orders taken but not yet with the customer, per showroom — and how much is still to collect on each. */
export default async function OrdersInHandPage({ searchParams }: PageProps<"/admin/in-hand">) {
  await connection();
  await requireRole("MASTER_ADMIN");
  const sp = await searchParams;
  const branchId = typeof sp.branch === "string" && sp.branch ? sp.branch : null;
  const d = await getOrdersInHand(branchId);
  const chosen = branchId ? d.showrooms.find((s) => s.id === branchId) : null;
  const t = chosen ?? d.total;

  const pill = (href: string, active: boolean, label: string, count: number) => (
    <Link
      key={href}
      href={href}
      scroll={false}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[13px] ${active ? "border-brand bg-brand text-white" : "border-border bg-surface hover:bg-brand-soft"}`}
    >
      {label}
      <span className={`rounded-full px-1.5 text-xs font-semibold tabular-nums ${active ? "bg-white/25" : "bg-background text-muted"}`}>{count}</span>
    </Link>
  );

  const card = (o: Order, dim: boolean) => (
    <li key={o.id}>
      <Link href={`/admin/sales/${o.id}`} className={`flex items-stretch gap-3 rounded-xl border bg-surface p-3 hover:bg-brand-soft/40 ${dim ? "border-border opacity-80" : "border-border"}`}>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{o.customer}</p>
          <p className="truncate text-sm text-muted">{o.what}</p>
          <p className="mt-1 text-xs text-muted">
            <span className="font-mono">{o.no}</span>
            {!branchId && ` · ${o.showroom}`}
          </p>
          <p className={`text-xs ${o.late ? "font-medium text-red-700" : "text-muted"}`}>
            Delivery {formatDate(o.delivery)}
            {o.late && " · late"}
          </p>
        </div>
        {/* What the owner needs: how much is still to be collected on this invoice. */}
        <div className={`flex w-28 shrink-0 flex-col items-end justify-center rounded-lg px-2 py-1.5 text-right ${o.balance > 0 ? "bg-amber-50" : "bg-emerald-50"}`}>
          {o.balance > 0 ? (
            <>
              <span className="text-[11px] leading-tight text-amber-900">To collect</span>
              <span className="text-lg font-bold leading-tight tabular-nums text-amber-900">{formatINR(o.balance)}</span>
            </>
          ) : (
            <span className="text-sm font-semibold text-emerald-800">Fully paid</span>
          )}
          <span className="text-[11px] leading-tight text-muted">of {formatINR(o.value)}</span>
        </div>
      </Link>
    </li>
  );

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        {pill("/admin/in-hand", !branchId, "All", d.total.count)}
        {d.showrooms.map((s) => pill(`/admin/in-hand?branch=${s.id}`, branchId === s.id, s.name, s.count))}
      </div>

      <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3">
        <div>
          <p className="text-sm font-medium text-amber-900">Still to collect · {chosen ? chosen.name : "all showrooms"}</p>
          <p className="text-xs text-amber-900/70">
            {t.count} order{t.count === 1 ? "" : "s"} worth {formatINR(t.value)}
          </p>
        </div>
        <p className="text-2xl font-bold tabular-nums text-amber-900">{formatINR(t.balance)}</p>
      </div>

      {d.orders.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">No orders in hand.</p>
      ) : (
        <div className="space-y-6">
          {GROUPS.map((g) => {
            const list = d.orders.filter((o) => o.status === g.status);
            if (list.length === 0) return null;
            const toCollect = list.reduce((n, o) => n + o.balance, 0);
            return (
              <section key={g.status}>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-base font-semibold">
                    {g.title}
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${g.tone}`}>{list.length}</span>
                  </h2>
                  <span className="text-xs text-muted">{toCollect > 0 ? `${formatINR(toCollect)} to collect` : "all paid"}</span>
                </div>
                <ul className="space-y-2">{list.map((o) => card(o, g.status === "READY_FOR_DELIVERY"))}</ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
