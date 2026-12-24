import { smallPhoto } from "@/lib/photo-small";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { istDate } from "@/lib/attendance";
import { variantLabel } from "@/lib/variants";
import { MakeCheckAnswer } from "./make-check-answer";
import { OrderActions } from "./order-actions";
import { CustomOrderList } from "@/components/custom-order-details";
import { listCustomOrders } from "@/lib/custom-orders";
import { StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Pending orders" };

const DAY = 86_400_000;
/** Whole days from today to a date, in Indian time: 0 = today, negative = late. */
const daysTo = (d: Date) => Math.round((new Date(`${istDate(d)}T00:00:00Z`).getTime() - new Date(`${istDate()}T00:00:00Z`).getTime()) / DAY);
const when = (n: number) => (n < 0 ? `${-n} day${n === -1 ? "" : "s"} late` : n === 0 ? "due today" : n === 1 ? "tomorrow" : `in ${n} days`);

/** Production: orders to make, the earliest delivery date first. */
export default async function PendingOrdersPage() {
  await requireRole("PRODUCTION", "MASTER_ADMIN");

  const [checks, orders, done, custom] = await Promise.all([
    // Sellers asking "can you make it?" before they sell pieces the showroom doesn't have.
    db.quotationItem.findMany({
      where: { makeCheck: "ASKED", quotation: { status: { not: "CANCELLED" }, booking: null } },
      include: {
        product: {
          select: {
            name: true,
            productionDays: true,
            images: { where: { kind: "CATALOG" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1, select: { url: true } },
          },
        },
        variant: { select: { stock: { select: { branchId: true, quantity: true } } } },
        quotation: { select: { serialNo: true, branchId: true, branch: { select: { name: true } }, seller: { select: { name: true } } } },
      },
      orderBy: { makeAskedAt: "asc" },
    }),
    db.productionOrder.findMany({
      where: { status: { not: "COMPLETED" } },
      include: {
        product: { select: { name: true, category: { select: { name: true } }, images: { where: { kind: "CATALOG" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1, select: { url: true } } } },
        variant: { select: { colorName: true, sizeLabel: true } },
        booking: { select: { bookingNo: true, invoiceNo: true, branch: { select: { name: true } } } },
        quotation: { select: { serialNo: true, branch: { select: { name: true } } } },
      },
      // The earliest delivery date is the first card; the order taken first breaks ties.
      orderBy: [{ targetDate: "asc" }, { createdAt: "asc" }],
    }),
    db.productionOrder.findMany({
      where: { status: "COMPLETED" },
      include: { product: { select: { name: true } } },
      orderBy: { completedAt: "desc" },
      take: 8,
    }),
    listCustomOrders({ status: "PRODUCTION_REVIEW" }, { oldestFirst: true }),
  ]);

  const count = (s: string) => orders.filter((o) => o.status === s).length;
  const late = orders.filter((o) => daysTo(o.targetDate) < 0).length;
  const chip = (label: string, n: number, warn = false) => (
    <span className={`rounded-full border px-3 py-1 text-sm ${warn && n > 0 ? "border-amber-300 bg-amber-50 text-amber-900" : "border-border bg-surface text-muted"}`}>
      {label} <b className="tabular-nums">{n}</b>
    </span>
  );

  return (
    <>
      {custom.length > 0 && (
        <section id="custom-orders" className="mb-8 scroll-mt-24">
          <h2 className="text-lg font-semibold">
            Custom orders to approve <span className="text-amber-700">({custom.length})</span>
          </h2>
          <p className="mb-3 text-sm text-muted">New products for a customer. Check the photos and measurements, then say how many days you need.</p>
          <CustomOrderList orders={custom} base="/production/custom" empty="" />
        </section>
      )}

      {checks.length > 0 && (
        <section id="can-we-make-it" className="mb-8 scroll-mt-24">
          <h2 className="text-lg font-semibold">
            Can we make it? <span className="text-amber-700">({checks.length})</span>
          </h2>
          <p className="mb-3 text-sm text-muted">Showrooms asking before they sell. Answer Yes with the days needed, or No with the reason.</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {checks.map((c) => {
              const here = c.variant?.stock.find((s) => s.branchId === c.quotation.branchId)?.quantity ?? 0;
              const need = Math.max(1, c.quantity - Math.max(0, here));
              return (
                <li key={c.id} className="rounded-2xl border border-border bg-surface p-4">
                  <div className="flex gap-3">
                    {c.product.images[0] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={smallPhoto(c.product.images[0].url)} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                    )}
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold">{[c.productName ?? c.product.name, c.variantLabel].filter(Boolean).join(" – ")}</p>
                      <p className="mt-0.5">Make <b>{need}</b> piece{need > 1 ? "s" : ""}</p>
                      <p className="text-muted">
                        {c.quotation.branch.name} · {c.quotation.seller.name} · {c.quotation.serialNo}
                      </p>
                      {c.makeAskedAt && <p className="text-xs text-muted">Asked {formatDate(c.makeAskedAt)}</p>}
                    </div>
                  </div>
                  <div className="mt-3">
                    <MakeCheckAnswer itemId={c.id} defaultDays={c.product.productionDays ?? 15} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Pending orders</h1>
          <p className="text-sm text-muted">Earliest delivery first. Ready tells the showroom — the seller handles the delivery.</p>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {chip("New", count("PENDING_ACCEPTANCE"), true)}
        {chip("In progress", count("IN_PROGRESS") + count("ACCEPTED"))}
        {chip("Flagged", count("FLAGGED"), true)}
        {chip("Late", late, true)}
      </div>

      {orders.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">No pending orders. New ones appear here when a showroom sells something that has to be made.</p>
      ) : (
        <ol className="space-y-3">
          {orders.map((o, i) => {
            const n = daysTo(o.targetDate);
            const forWhat = o.booking ? `${o.booking.invoiceNo ?? o.booking.bookingNo}` : o.quotation ? o.quotation.serialNo : "";
            const showroom = o.booking?.branch.name ?? o.quotation?.branch.name ?? "";
            return (
              <li key={o.id} className={`rounded-2xl border bg-surface p-3 ${n < 0 ? "border-amber-300" : "border-border"}`}>
                <div className="flex gap-3">
                  <div className="flex w-9 shrink-0 flex-col items-center">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full text-base font-bold ${i === 0 ? "bg-brand text-white" : "bg-brand-soft text-brand"}`}>{i + 1}</span>
                  </div>
                  {o.product.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={smallPhoto(o.product.images[0].url)} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="h-20 w-20 shrink-0 rounded-lg bg-background" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold leading-snug">{o.product.name}</p>
                      <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-sm font-bold text-brand">× {o.quantity}</span>
                    </div>
                    <p className="text-xs text-muted">
                      {[o.product.category.name, o.variant ? variantLabel(o.variant) : ""].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {[showroom, forWhat].filter(Boolean).join(" · ")} · <span className="font-mono">{o.orderNo}</span>
                    </p>
                    {o.specs && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{o.specs}</p>}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className={`text-sm ${n < 0 ? "font-semibold text-amber-800" : "font-medium"}`}>
                    Delivery {formatDate(o.targetDate)} <span className={n < 0 ? "" : "font-normal text-muted"}>· {when(n)}</span>
                  </p>
                  <StatusBadge status={o.status} />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-200">
                    <div className="h-full bg-brand" style={{ width: `${o.progress}%` }} />
                  </div>
                  <span className="text-xs tabular-nums text-muted">{o.progress}%</span>
                </div>
                {o.status === "FLAGGED" && o.flagReason && <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-800">Problem: {o.flagReason}</p>}
                <div className="mt-3">
                  <OrderActions id={o.id} status={o.status as "PENDING_ACCEPTANCE" | "ACCEPTED" | "FLAGGED" | "IN_PROGRESS"} orderNo={o.orderNo} />
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {done.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-base font-semibold">Made recently</h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface text-sm">
            {done.map((o) => (
              <li key={o.id}>
                <Link href={`/production/${o.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-brand-soft/40">
                  <span className="min-w-0 truncate">
                    {o.product.name} <span className="text-muted">× {o.quantity}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{o.completedAt ? formatDate(o.completedAt) : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
