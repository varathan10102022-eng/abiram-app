import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { CheckoutForm, type CheckoutPrefill } from "./checkout-form";
import { SellerCheckout } from "./seller-checkout";

export const metadata: Metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <Checkout />
    </Suspense>
  );
}

async function Checkout() {
  await connection();
  const user = await getCurrentUser();

  // A seller at the showroom: the cart becomes a quotation for a customer, with offer prices.
  if (user?.role === "SELLER") {
    return (
      <>
        <h1 className="mb-1 text-2xl font-semibold">Quotation for a customer</h1>
        <p className="mb-6 text-sm text-muted">
          Set the offer price, add the customer, and save. When the customer pays, the quotation becomes an invoice.
        </p>
        <SellerCheckout branchName={user.branchName ?? "your showroom"} />
      </>
    );
  }

  // Customers order from their account (staff other than sellers just see the form).
  if (!user) redirect("/login?next=/checkout");

  const branches = await db.branch.findMany({ where: { opened: true }, orderBy: { name: "asc" }, select: { id: true, name: true, address: true, phone: true } });
  // Signed-in customers don't retype their details.
  let prefill: CheckoutPrefill | null = null;
  if (user?.role === "CUSTOMER") {
    const c = await db.customer.findUnique({ where: { mobile: user.mobile }, select: { name: true, address: true, city: true, area: true } });
    prefill = { name: c?.name ?? user.name, mobile: user.mobile, address: c?.address ?? "", city: c?.city ?? "" };
    // Their sign-up details: town and nearby place help the showroom find them.
    if (!prefill.address && c?.area) prefill.address = c.area;
  }
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Checkout</h1>
      <p className="mb-6 text-sm text-muted">
        No payment now. We&apos;ll call you to confirm your order, the delivery date and the advance.
      </p>
      <CheckoutForm branches={branches} prefill={prefill} />
    </>
  );
}
