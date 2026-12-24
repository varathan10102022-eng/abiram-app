import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getWebOrder } from "@/lib/web-orders";
import { WebOrderDetail } from "@/components/web-order-detail";

export const metadata: Metadata = { title: "Website order" };

export default async function SellerOrderPage({ params }: PageProps<"/seller/orders/[id]">) {
  const user = await requireRole("SELLER");
  const order = await getWebOrder((await params).id);
  if (!order || order.branchId !== user.branchId) notFound();
  return (
    <>
      <div className="mb-4">
        <Link href="/seller/orders" className="text-sm text-brand hover:underline">← Website orders</Link>
      </div>
      <WebOrderDetail order={order} canAct />
    </>
  );
}
