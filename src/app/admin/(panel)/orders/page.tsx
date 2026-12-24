import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { listWebOrders, parseTab } from "@/lib/web-orders";
import { PageHeader } from "@/components/ui";
import { WebOrderList } from "@/components/web-order-list";

export const metadata: Metadata = { title: "Website orders" };

export default async function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requireRole("MASTER_ADMIN");
  const tab = parseTab((await searchParams).tab);
  const data = await listWebOrders(null, tab);
  return (
    <>
      <PageHeader title="Website orders" subtitle="Orders placed on the website, all branches." />
      <WebOrderList data={data} tab={tab} basePath="/admin/orders" showBranch />
    </>
  );
}
