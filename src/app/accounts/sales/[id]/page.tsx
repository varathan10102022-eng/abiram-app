import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getSale } from "@/lib/sales";
import { SaleDocument } from "@/components/sale-document";

export const metadata: Metadata = { title: "Invoice" };

/** The accountant can record payments and print; changes to the sale stay with sellers and the master admin. */
export default async function AccountsSalePage({ params }: PageProps<"/accounts/sales/[id]">) {
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  const sale = await getSale((await params).id);
  if (!sale) notFound();
  return <SaleDocument sale={sale} base="/accounts" created={false} role="ACCOUNTANT" />;
}
