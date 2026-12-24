import { smallPhoto } from "@/lib/photo-small";
import type { CustomOrderRow, CustomOrderView } from "@/lib/custom-orders";
import Link from "next/link";
import { CUSTOM_STATUS, type CustomOrderStatusName } from "@/lib/custom-order-input";
import { formatDate, formatINR } from "@/lib/format";

export function CustomStatus({ status }: { status: CustomOrderStatusName }) {
  const s = CUSTOM_STATUS[status];
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${s.tone}`}>{s.label}</span>;
}

/** Where the order is: sent → production → catalog admin → factory → made. */
function Steps({ o }: { o: CustomOrderView }) {
  const made = o.production?.status === "COMPLETED";
  const approved = o.status === "APPROVED";
  const steps: { label: string; done: boolean; now: boolean; note: string }[] = [
    { label: "Sent by seller", done: true, now: false, note: `${o.seller.name} · ${formatDate(o.createdAt)}` },
    {
      label: "Production in-charge",
      done: o.productionAt !== null,
      now: o.status === "PRODUCTION_REVIEW",
      note: o.productionAt ? `${o.productionBy} · needs ${o.productionDays} day${o.productionDays === 1 ? "" : "s"}${o.productionNote ? ` · “${o.productionNote}”` : ""}` : "Checks if we can make it",
    },
    {
      label: "Catalog admin",
      done: approved,
      now: o.status === "CATALOG_REVIEW",
      note: approved && o.catalogAt ? `${o.catalogBy} · ${formatDate(o.catalogAt)}` : "Checks the details and photos",
    },
    {
      label: "Factory",
      done: made,
      now: approved && !made,
      note: !o.production ? "Starts after both approve" : made ? "Made and ready" : `${o.production.orderNo} · ${o.production.progress}% · ready by ${formatDate(o.production.targetDate)}`,
    },
  ];
  return (
    <ol className="grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-4" aria-label="Progress">
      {steps.map((s, i) => (
        <li key={s.label} className="flex gap-3 sm:block" aria-current={s.now ? "step" : undefined}>
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
              s.done ? "bg-emerald-600 text-white" : s.now ? "bg-brand text-white" : "bg-stone-200 text-stone-600"
            }`}
          >
            {s.done ? "✓" : i + 1}
          </span>
          <span className="min-w-0 sm:mt-2 sm:block">
            <span className={`block text-sm font-medium ${s.done || s.now ? "" : "text-muted"}`}>{s.label}</span>
            <span className="block text-xs text-muted">{s.note}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function CustomPhotos({ title, photos }: { title: string; photos: { id: string; url: string }[] }) {
  return (
    <section>
      <h2 className="mb-2 text-base font-semibold">{title}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((p, i) => (
          <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-border bg-white hover:border-brand">
            {/* eslint-disable-next-line @next/next/no-img-element -- photos served from /media */}
            <img src={p.url} alt={`${title} ${i + 1}`} className="aspect-square w-full object-contain" />
          </a>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted">Tap a photo to see it full size.</p>
    </section>
  );
}

/** Everything about a custom order — the same for the seller, production and the catalog admin. */
export function CustomOrderDetails({ o }: { o: CustomOrderView }) {
  const rows: [string, string][] = [
    ["Category", o.category],
    ["Size", o.size],
    ["Quantity", `${o.quantity} pc`],
    ["Agreed price", `${formatINR(o.price)}${o.quantity > 1 ? ` each · ${formatINR(o.price * o.quantity)} total` : ""}`],
    ["Customer", `${o.customerName} · ${o.customerMobile}`],
    ...(o.customerAddress ? [["Address", o.customerAddress] as [string, string]] : []),
    ["Showroom", `${o.branch.name} · ${o.seller.name}`],
  ];
  return (
    <div className="space-y-6">
      {o.status === "RETURNED" && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
          <span className="font-medium">Sent back by {o.returnedBy}:</span> {o.returnReason}
        </p>
      )}
      {o.status !== "CANCELLED" && o.status !== "RETURNED" && <Steps o={o} />}
      <dl className="divide-y divide-border rounded-2xl border border-border bg-surface text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
        {o.notes && (
          <div className="px-4 py-2.5">
            <dt className="text-muted">Details</dt>
            <dd className="mt-1 whitespace-pre-line">{o.notes}</dd>
          </div>
        )}
      </dl>
      <CustomPhotos title="Customer's reference" photos={o.references} />
      <CustomPhotos title="Signed measurement sheet" photos={o.measurements} />
    </div>
  );
}

/** Custom orders as cards; each opens at `${base}/<id>`. */
export function CustomOrderList({ orders, base, empty, showBranch = true }: { orders: CustomOrderRow[]; base: string; empty: string; showBranch?: boolean }) {
  if (orders.length === 0) return <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">{empty}</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {orders.map((o) => (
        <li key={o.id}>
          <Link href={`${base}/${o.id}`} className="flex h-full gap-3 rounded-2xl border border-border bg-surface p-3 hover:border-brand">
            {o.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
              <img src={smallPhoto(o.imageUrl)} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
            )}
            <span className="min-w-0 flex-1">
              <span className="flex items-start justify-between gap-2">
                <span className="font-semibold leading-snug">{o.name}</span>
                <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-sm font-bold text-brand">× {o.quantity}</span>
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                <span className="font-mono">{o.orderNo}</span> · {o.customerName}
                {showBranch && ` · ${o.branch}`} · {formatDate(o.createdAt)}
              </span>
              <span className="mt-1.5 flex flex-wrap items-center gap-2">
                <CustomStatus status={o.status} />
                {o.making && (
                  <span className="text-xs text-muted">
                    {o.making.status === "COMPLETED" ? "Made and ready" : o.making.status === "FLAGGED" ? "Factory reported a problem" : `Factory ${o.making.progress}%`}
                  </span>
                )}
              </span>
              {o.status === "RETURNED" && o.returnReason && <span className="mt-1 block text-xs text-red-800">{o.returnReason}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
