import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getChallan } from "@/lib/challans";
import { ChallanDocument } from "@/components/challan-document";

export const metadata: Metadata = { title: "Delivery challan" };

export default async function SellerChallanPage({ params, searchParams }: PageProps<"/seller/transfers/[id]">) {
  const user = await requireRole("SELLER");
  const [{ id }, { created }] = await Promise.all([params, searchParams]);
  const challan = await getChallan(id);
  // Only the two branches involved may see it.
  if (!challan || (challan.from.id !== user.branchId && challan.to.id !== user.branchId)) notFound();

  return (
    <>
      <div className="mb-4 print:hidden">
        <Link href="/seller/transfers" className="text-sm text-brand hover:underline">← Transfers</Link>
      </div>
      {created && (
        <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200 print:hidden">
          Challan <strong className="font-mono">{challan.challanNo}</strong> generated. The items have left your stock and are in
          transit to {challan.to.name}. Print it for the driver.
        </p>
      )}
      <ChallanDocument
        challan={challan}
        canEditPrices={challan.from.id === user.branchId}
        canReceive={challan.to.id === user.branchId}
      />
    </>
  );
}
