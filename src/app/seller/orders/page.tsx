import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { listWebOrders, parseTab } from "@/lib/web-orders";
import { PageHeader } from "@/components/ui";
import { WebOrderList } from "@/components/web-order-list";

export const metadata: Metadata = { title: "Website orders" };

export default async function SellerOrdersPage({ searchParams }: PageProps<"/seller/orders">) {
  const user = await requireRole("SELLER");
  if (!user.branchId) return <p className="text-sm text-red-700">Your account has no branch assigned. Ask the master admin.</p>;
  const tab = parseTab((await searchParams).tab);
  const data = await listWebOrders(user.branchId, tab);
  return (
    <>
      <PageHeader title="Website orders" subtitle={`Orders placed on the website for ${user.branchName}. Call the customer, then confirm.`} />
      <WebOrderList data={data} tab={tab} basePath="/seller/orders" showBranch={false} />
    </>
  );
}
