"use client";

import { smallPhoto } from "@/lib/photo-small";
import { useState, useTransition } from "react";
import Link from "next/link";
import type { WebOrderStatus } from "@prisma/client";
import { formatINR } from "@/lib/format";
import { updateWebOrder } from "@/app/seller/orders/actions";
import type { WebOrderView } from "@/lib/web-orders";
import { StatusBadge } from "./ui";

const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function WebOrderDetail({ order, canAct }: { order: WebOrderView; canAct: boolean }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function act(status: WebOrderStatus, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setError("");
    startTransition(async () => {
      const res = await updateWebOrder(order.id, status, note);
      if (!res.ok) setError(res.error);
      else setNote("");
    });
  }

  const open = order.status === "NEW" || order.status === "CONFIRMED";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-6">
        <section className="rounded-2xl border border-border bg-surface p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-semibold">
              Order <span className="font-mono">{order.orderNo}</span>
            </h1>
            <StatusBadge status={order.status} />
          </div>
          <ul className="divide-y divide-border">
            {order.items.map((i) => (
              <li key={i.id} className="flex gap-3 py-3 text-sm">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-brand-soft">
                  {i.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={smallPhoto(i.imageUrl)} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/products/${i.productId}`} target="_blank" className="font-medium hover:text-brand">{i.name}</Link>
                  <p className="text-muted">
                    {i.label && `${i.label} · `}
                    <span className="break-all font-mono text-xs">{i.sku}</span>
                  </p>
                  <div className="mt-1 flex flex-wrap justify-between gap-x-3">
                    <span className="text-muted">
                      {i.qty} × {formatINR(i.price)}
                    </span>
                    <span className="font-medium tabular-nums">{formatINR(i.qty * i.price)}</span>
                  </div>
                  <p className={`mt-1 text-xs font-medium ${i.fromStock >= i.qty ? "text-emerald-700" : "text-amber-800"}`}>
                    {i.fromStock >= i.qty
                      ? `✓ Taken from ${order.branchName} stock`
                      : i.fromStock > 0
                        ? `${i.fromStock} from ${order.branchName} stock · ${i.qty - i.fromStock} to make`
                        : "Not in stock — make to order or transfer"}
                    {order.status === "CANCELLED" && i.fromStock > 0 && " (returned to stock)"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-border pt-3 text-lg font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatINR(order.total)}</span>
          </div>
        </section>

        {order.notes && (
          <section className="rounded-2xl border border-border bg-surface p-5">
            <h2 className="mb-1 text-sm font-medium text-muted">Customer&apos;s note</h2>
            <p className="whitespace-pre-line text-sm">{order.notes}</p>
          </section>
        )}
      </div>

      <aside className="h-fit space-y-4">
        <section className="space-y-1 rounded-2xl border border-border bg-surface p-5 text-sm">
          <h2 className="mb-2 font-semibold">Customer</h2>
          <p className="font-medium">{order.name}</p>
          <p>
            <a href={`tel:+91${order.mobile}`} className="text-brand hover:underline">{order.mobile}</a>
          </p>
          <p className="text-muted">
            {order.address}, {order.city}
            {order.pincode && ` ${order.pincode}`}
          </p>
          {order.previousOrders > 0 && (
            <p className="text-xs text-muted">{order.previousOrders} earlier website order{order.previousOrders === 1 ? "" : "s"}</p>
          )}
          <p className="pt-2 text-xs text-muted">
            Placed {when.format(order.createdAt)} · {order.branchName}
          </p>
        </section>

        {(order.handledBy || order.staffNote) && (
          <section className="rounded-2xl border border-border bg-surface p-5 text-sm">
            <h2 className="mb-1 font-semibold">Last update</h2>
            {order.handledBy && (
              <p className="text-muted">
                {order.handledBy}
                {order.handledAt && ` · ${when.format(order.handledAt)}`}
              </p>
            )}
            {order.staffNote && <p className="mt-1 whitespace-pre-line">{order.staffNote}</p>}
          </section>
        )}

        {canAct && open && (
          <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
            <h2 className="font-semibold">{order.status === "NEW" ? "Call the customer, then:" : "Next step"}</h2>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              placeholder="Note (delivery date, advance taken, reason for cancelling…)"
              className="min-h-20 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
            {order.status === "NEW" && (
              <button type="button" disabled={pending} onClick={() => act("CONFIRMED")} className="w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60">
                Confirmed with customer
              </button>
            )}
            {order.status === "CONFIRMED" && (
              <button type="button" disabled={pending} onClick={() => act("COMPLETED", "Mark this order as delivered / completed?")} className="w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-strong disabled:opacity-60">
                Delivered / completed
              </button>
            )}
            <button type="button" disabled={pending} onClick={() => act("CANCELLED", "Cancel this order?")} className="w-full rounded-lg border border-red-200 px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60">
              Cancel order
            </button>
            {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
            <p className="text-xs text-muted">Pieces in stock were set aside when the customer ordered. Cancelling puts them back in stock.</p>
          </section>
        )}
      </aside>
    </div>
  );
}
