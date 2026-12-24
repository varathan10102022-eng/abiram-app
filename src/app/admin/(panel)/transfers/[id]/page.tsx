import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getChallan } from "@/lib/challans";
import { ChallanDocument } from "@/components/challan-document";

export const metadata: Metadata = { title: "Delivery challan" };

export default async function AdminChallanPage({ params }: PageProps<"/admin/transfers/[id]">) {
  await requireRole("MASTER_ADMIN");
  const { id } = await params;
  const challan = await getChallan(id);
  if (!challan) notFound();

  return (
    <>
      <div className="mb-4 print:hidden">
        <Link href="/admin/transfers" className="text-sm text-brand hover:underline">← Transfers</Link>
      </div>
      <ChallanDocument challan={challan} canEditPrices canReceive={false} />
    </>
  );
}
