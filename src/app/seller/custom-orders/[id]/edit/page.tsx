import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getCustomCategories, getCustomOrder } from "@/lib/custom-orders";
import { PageHeader } from "@/components/ui";
import { CustomOrderForm } from "../../custom-order-form";

export const metadata: Metadata = { title: "Correct custom order" };

export default async function EditCustomOrderPage({ params }: PageProps<"/seller/custom-orders/[id]/edit">) {
  const user = await requireRole("SELLER");
  const o = await getCustomOrder((await params).id);
  if (!o || o.branchId !== user.branchId) notFound();
  if (o.status !== "RETURNED") redirect(`/seller/custom-orders/${o.id}`);
  const categories = await getCustomCategories();
  const photos = (ps: typeof o.photos) => ps.map((p) => ({ uploadId: p.uploadId, url: p.url }));
  return (
    <div className="max-w-3xl">
      <PageHeader title={`Correct ${o.orderNo}`} actions={<Link href={`/seller/custom-orders/${o.id}`} className="text-sm text-brand hover:underline">← Back</Link>} />
      <p className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
        <span className="font-medium">{o.returnedBy} wrote:</span> {o.returnReason}
      </p>
      <CustomOrderForm
        orderId={o.id}
        categories={categories.map((c) => ({ id: c.id, name: c.name, sizes: c.subcategories.map((s) => s.name) }))}
        initial={{
          categoryId: o.categoryId, size: o.size, quantity: String(o.quantity), price: String(o.price), notes: o.notes ?? "",
          customerName: o.customerName, customerMobile: o.customerMobile, customerAddress: o.customerAddress ?? "",
          references: photos(o.references), measurements: photos(o.measurements),
        }}
      />
    </div>
  );
}
