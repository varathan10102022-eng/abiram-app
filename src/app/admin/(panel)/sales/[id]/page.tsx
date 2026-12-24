import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getSale } from "@/lib/sales";
import { SaleDocument } from "@/components/sale-document";

export const metadata: Metadata = { title: "Sale" };

export default async function AdminSalePage({ params }: PageProps<"/admin/sales/[id]">) {
  await requireRole("MASTER_ADMIN");
  const sale = await getSale((await params).id);
  if (!sale) notFound();
  return <SaleDocument sale={sale} base="/admin" created={false} role="MASTER_ADMIN" />;
}
