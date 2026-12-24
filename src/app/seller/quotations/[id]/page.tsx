import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { getProforma } from "@/lib/proforma";
import { ProformaDocument } from "@/components/proforma-document";
import { CustomerContact } from "@/components/customer-contact";
import { MakeCheckPanel } from "@/components/make-check-panel";

export const metadata: Metadata = { title: "Quotation" };

export default async function SellerQuotationPage({ params, searchParams }: PageProps<"/seller/quotations/[id]">) {
  await connection();
  const user = await requireRole("SELLER");
  const pi = await getProforma((await params).id);
  if (!pi || pi.branch.id !== user.branchId) notFound();
  const created = (await searchParams).created === "1";
  const now = new Date();
  const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  // A week from now; a custom order: the day after the factory has it ready, if that is later.
  const ready = pi.customOrder ? Math.max(0, ...pi.productionOrders.filter((o) => o.status !== "COMPLETED").map((o) => new Date(o.targetDate).getTime() + 86_400_000)) : 0;
  // Pieces production said yes to: the day after the days they asked for.
  const makeDays = Math.max(0, ...pi.items.filter((i) => i.makeCheck === "YES" && i.qty > i.stockNow + i.made).map((i) => i.makeDays ?? 0));
  const defaultDelivery = new Date(Math.max(now.getTime() + Math.max(7, pi.customOrder ? 0 : makeDays + 1) * 86_400_000, ready)).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/seller/billing" className="text-sm text-brand hover:underline">← Billing</Link>
        <Link href="/" className="text-sm text-brand hover:underline">+ New quotation (pick products)</Link>
      </div>
      {created && (
        <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200 print:hidden">
          ✓ {pi.serialNo} created.{" "}
          {pi.stockNote ? (
            <>Send it to the customer. When they confirm, tap <strong>Customer confirmed → ask production the time</strong>.</>
          ) : (
            <>Print it for the customer — when they pay, tap <strong>Payment received → make invoice</strong>.</>
          )}
        </p>
      )}
      <CustomerContact pi={pi} />
      <MakeCheckPanel pi={pi} branchName={pi.branch.name} />
      <ProformaDocument pi={pi} canEdit canInvoice base="/seller" today={today} defaultDelivery={defaultDelivery} />
    </>
  );
}
