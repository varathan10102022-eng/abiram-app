import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getSale } from "@/lib/sales";
import { SaleDocument } from "@/components/sale-document";

export const metadata: Metadata = { title: "Sale" };

export default async function SellerSalePage({ params, searchParams }: PageProps<"/seller/sales/[id]">) {
  const user = await requireRole("SELLER");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const sale = await getSale(id);
  if (!sale || sale.branch.id !== user.branchId) notFound();
  return <SaleDocument sale={sale} base="/seller" created={sp.created === "1"} role="SELLER" />;
}
