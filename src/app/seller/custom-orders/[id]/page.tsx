import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getCustomOrder } from "@/lib/custom-orders";
import { CustomOrderDetails, CustomStatus } from "@/components/custom-order-details";
import { CancelCustomOrder } from "./cancel-button";

export const metadata: Metadata = { title: "Custom order" };

export default async function SellerCustomOrderPage({ params, searchParams }: PageProps<"/seller/custom-orders/[id]">) {
  const user = await requireRole("SELLER");
  const o = await getCustomOrder((await params).id);
  if (!o || o.branchId !== user.branchId) notFound();
  const sent = (await searchParams).sent === "1" && o.status === "PRODUCTION_REVIEW";
  const invoice = o.quotation?.booking;
  const primary = "inline-block rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-strong";

  return (
    <div className="max-w-3xl">
      <Link href="/seller/custom-orders" className="text-sm text-brand hover:underline">← Custom orders</Link>
      <div className="mb-5 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{o.name}</h1>
        <CustomStatus status={o.status} />
        <span className="font-mono text-sm text-muted">{o.orderNo}</span>
      </div>

      {sent && (
        <p className="mb-5 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
          ✓ Sent to the production in-charge. You&apos;ll get a notification when they answer.
        </p>
      )}
      {o.status === "APPROVED" && o.quotation && (
        <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          {invoice ? (
            <p className="mb-3">Invoice {invoice.invoiceNo ?? invoice.bookingNo} is made. Payments and delivery are on the invoice.</p>
          ) : o.quotation.status === "CANCELLED" ? (
            <p className="mb-3">The quotation was cancelled and the factory was told to check before continuing.</p>
          ) : (
            <p className="mb-3">Both approved, and the factory can start. Next: take the advance and make the invoice from quotation {o.quotation.serialNo}.</p>
          )}
          <Link href={invoice ? `/seller/sales/${invoice.id}` : `/seller/quotations/${o.quotation.id}`} className={primary}>
            {invoice ? "Open the invoice" : "Open the quotation"}
          </Link>
        </div>
      )}
      {o.status === "RETURNED" && (
        <p className="mb-5">
          <Link href={`/seller/custom-orders/${o.id}/edit`} className={primary}>Correct and send again</Link>
        </p>
      )}

      <CustomOrderDetails o={o} />
      {(o.status === "PRODUCTION_REVIEW" || o.status === "CATALOG_REVIEW" || o.status === "RETURNED") && <CancelCustomOrder id={o.id} orderNo={o.orderNo} />}
    </div>
  );
}
