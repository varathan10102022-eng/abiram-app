import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { db } from "@/lib/db";
import { getShowrooms } from "@/lib/shop";
import { SiteHeader } from "@/components/shop/site-header";
import { OfferPopup } from "@/components/shop/offer-popup";
import { BrandLogo } from "@/components/brand-logo";
import { getCurrentUser } from "@/lib/auth";

/** Public website: home, product pages, cart, checkout, showrooms and order confirmation. */
export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>

      <footer className="mt-8 bg-brand-strong px-4 py-10 text-center text-sm text-white/75">
        <BrandLogo variant="mark" className="mx-auto h-16 w-16 rounded-full bg-[#f6efe9] p-1" />
        <p className="mt-3 font-serif text-lg tracking-[0.2em] text-white">ABIRAMI</p>
        <p className="text-xs tracking-[0.3em] text-accent">HOME FURNITURE</p>
        <p className="mt-4">Manufacturer & retailer · Made to order in our own factory</p>
        <p className="mt-1">
          Showrooms at Onangudi and Aranthangi ·{" "}
          <Link href="/showrooms" className="text-accent-soft underline-offset-2 hover:underline">Visit us / get directions</Link>
        </p>
      </footer>

      <Suspense>
        <Popup />
      </Suspense>
    </div>
  );
}

async function Popup() {
  await connection();
  // Staff using the store (e.g. a seller building a quotation) don't get the offers sign-up.
  const viewer = await getCurrentUser();
  if (viewer && viewer.role !== "CUSTOMER") return null;
  const now = new Date();
  const [showrooms, offer] = await Promise.all([
    getShowrooms(),
    db.offer.findFirst({
      where: { isActive: true, OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      orderBy: { sortOrder: "asc" },
      select: { title: true, subtitle: true },
    }),
  ]);
  return <OfferPopup showrooms={showrooms.map((s) => ({ id: s.id, name: s.name }))} offer={offer} />;
}
