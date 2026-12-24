import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/format";

export const metadata: Metadata = { title: "Order placed", robots: { index: false } };

export default function OrderPage({ params }: PageProps<"/order/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

async function OrderDetail({ params }: { params: PageProps<"/order/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const order = await db.webOrder.findUnique({
    where: { id },
    include: { branch: { select: { name: true, phone: true } }, items: true },
  });
  if (!order) notFound();
  const masked = `${order.mobile.slice(0, 2)}xxxxxx${order.mobile.slice(-2)}`;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <p className="text-3xl" aria-hidden="true">✓</p>
        <h1 className="mt-2 text-2xl font-semibold text-emerald-900">
          {order.status === "CANCELLED" ? "Order cancelled" : "Thank you! Your order is placed."}
        </h1>
        <p className="mt-2 text-emerald-900">
          Order number <span className="font-mono font-semibold">{order.orderNo}</span>
        </p>
        {order.status !== "CANCELLED" && (
          <p className="mt-3 text-sm text-emerald-900">
            Our <b>{order.branch.name}</b> showroom will call you on <b>{masked}</b> to confirm the order, delivery
            date and advance payment.
            {order.branch.phone && <> You can also call them on {order.branch.phone}.</>}
          </p>
        )}
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-surface p-5">
        <h2 className="mb-3 font-semibold">Order details</h2>
        <ul className="divide-y divide-border">
          {order.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-4 py-2.5 text-sm">
              <span>
                {i.productName}
                {i.variantLabel && <span className="text-muted"> · {i.variantLabel}</span>}
                <span className="text-muted"> × {i.quantity}</span>
              </span>
              <span className="tabular-nums">{formatINR(Number(i.unitPrice) * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex justify-between border-t border-border pt-3 font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
        </div>
        <p className="mt-4 text-sm text-muted">
          Deliver to: {order.name}, {order.address}, {order.city}
          {order.pincode && ` ${order.pincode}`}
        </p>
      </div>

      <p className="mt-6 text-center">
        <Link href="/shop" className="rounded-lg border border-border px-5 py-2.5 text-sm hover:bg-brand-soft">
          Continue shopping
        </Link>
      </p>
    </div>
  );
}
