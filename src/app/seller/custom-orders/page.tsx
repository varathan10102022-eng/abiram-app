import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { listCustomOrders } from "@/lib/custom-orders";
import { PageHeader } from "@/components/ui";
import { CustomOrderList } from "@/components/custom-order-details";

export const metadata: Metadata = { title: "Custom orders" };

/** The showroom's custom orders: products we don't have yet, made for one customer. */
export default async function SellerCustomOrdersPage() {
  const user = await requireRole("SELLER");
  if (!user.branchId) return <p className="text-sm text-red-700">Your account has no showroom set. Ask the master admin to set one on the Staff page.</p>;
  return (
    <>
      <PageHeader
        title="Custom orders"
        subtitle="Products we don't have, made for a customer. Production approves first, then the catalog admin."
        actions={
          <Link href="/seller/custom-orders/new" className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
            + New custom order
          </Link>
        }
      />
      <CustomOrderList orders={await listCustomOrders({ branchId: user.branchId })} base="/seller/custom-orders" empty="No custom orders yet." showBranch={false} />
    </>
  );
}
