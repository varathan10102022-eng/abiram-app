import { smallPhoto } from "@/lib/photo-small";
import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { db } from "@/lib/db";
import { SHOP_PRODUCT } from "@/lib/shop";

export const metadata: Metadata = {
  title: "Gallery",
  description: "Every piece we make and sell — for ideas. Ask at a showroom about anything you like.",
};

export default function GalleryPage({ searchParams }: PageProps<"/gallery">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <Gallery searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * All our products as a photo gallery, including ones that can't be ordered right now (bought-in
 * pieces that are out of stock). Each photo opens the product page.
 */
async function Gallery({ searchParams }: { searchParams: PageProps<"/gallery">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const active = typeof sp.category === "string" ? sp.category : "";
  const categories = await db.category.findMany({
    orderBy: { sortOrder: "asc" },
    select: {
      id: true, name: true, slug: true,
      products: {
        where: SHOP_PRODUCT,
        orderBy: { name: "asc" },
        select: {
          id: true, name: true, availability: true, madeByUs: true,
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
          stock: { where: { quantity: { gt: 0 } }, take: 1, select: { id: true } },
        },
      },
    },
  });
  const withProducts = categories.filter((c) => c.products.length > 0);
  const shown = withProducts.filter((c) => !active || c.slug === active);

  const status = (p: (typeof withProducts)[number]["products"][number]) =>
    p.availability !== "AVAILABLE"
      ? { text: "Not available now", tone: "bg-stone-700" }
      : p.stock.length > 0
        ? { text: "In stock", tone: "bg-emerald-600" }
        : p.madeByUs
          ? { text: "Made to order", tone: "bg-amber-600" }
          : { text: "Not available now", tone: "bg-stone-700" };

  return (
    <div>
      <h1 className="text-2xl font-semibold sm:text-3xl">Gallery</h1>
      <p className="mt-1 mb-5 max-w-2xl text-muted">
        Everything we make and sell, for ideas. Pieces marked “Not available now” can&apos;t be ordered online at the
        moment — ask at a <Link href="/showrooms" className="text-brand hover:underline">showroom</Link>.{" "}
        <Link href="/shop" className="text-brand hover:underline">Shop what you can order →</Link>
      </p>

      <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1" role="navigation" aria-label="Categories">
        <Chip href="/gallery" active={!active}>All</Chip>
        {withProducts.map((c) => (
          <Chip key={c.id} href={`/gallery?category=${c.slug}`} active={c.slug === active}>
            {c.name} <span className="opacity-60">{c.products.length}</span>
          </Chip>
        ))}
      </div>

      {shown.length === 0 && <p className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">Nothing here yet.</p>}

      <div className="space-y-10">
        {shown.map((c) => (
          <section key={c.id}>
            {!active && <h2 className="mb-3 text-xl font-semibold">{c.name}</h2>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {c.products.map((p) => {
                const s = status(p);
                return (
                  <Link key={p.id} href={`/products/${p.id}`} className="group overflow-hidden rounded-xl border border-border bg-surface">
                    <span className="relative block aspect-square overflow-hidden bg-brand-soft">
                      {p.images[0] && (
                        // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                        <img src={smallPhoto(p.images[0].url)} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]" />
                      )}
                      <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-semibold text-white shadow ${s.tone}`}>{s.text}</span>
                    </span>
                    <span className="block truncate px-3 py-2 text-sm font-medium group-hover:text-brand">{p.name}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm ${
        active ? "border-brand bg-brand text-white" : "border-border bg-surface hover:bg-brand-soft"
      }`}
    >
      {children}
    </Link>
  );
}
