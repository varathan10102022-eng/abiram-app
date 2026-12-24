import { Suspense } from "react";
import { jpgPhotoUrl } from "@/lib/photo-jpg";
import type { Metadata } from "next";
import { after, connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { toNumber } from "@/lib/format";
import { SHOP_PRODUCT } from "@/lib/shop";
import { DEFAULT_PRODUCTION_DAYS } from "@/lib/made-to-order";
import { variantLabel } from "@/lib/variants";
import type { BuyOption } from "./buy-box";
import { ProductView } from "./product-view";

export async function generateMetadata({ params }: PageProps<"/products/[id]">): Promise<Metadata> {
  const { id } = await params;
  const p = await db.product.findFirst({
    where: { id, ...SHOP_PRODUCT },
    select: {
      name: true,
      sellingPrice: true,
      images: { where: { kind: "CATALOG" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1, select: { url: true } },
    },
  });
  if (!p) return { title: "Product" };
  // The link preview (WhatsApp, Facebook): the product's own photo, name and price.
  const price = `₹${Number(p.sellingPrice).toLocaleString("en-IN")}`;
  return {
    title: p.name,
    description: `${p.name} — ${price} at Abirami Home Furniture.`,
    openGraph: {
      title: `${p.name} — ${price}`,
      description: "Abirami Home Furniture · Onangudi and Aranthangi showrooms",
      ...(p.images[0] ? { images: [{ url: jpgPhotoUrl(p.images[0].url), alt: p.name }] } : {}),
    },
  };
}

export default function ProductPage({ params }: PageProps<"/products/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-brand-soft" />}>
      <ProductDetail params={params} />
    </Suspense>
  );
}

async function ProductDetail({ params }: { params: PageProps<"/products/[id]">["params"] }) {
  await connection(); // prices and stock change: always render fresh
  const { id } = await params;
  const p = await db.product.findFirst({
    where: { id, ...SHOP_PRODUCT },
    include: {
      category: true,
      images: { where: { kind: "CATALOG" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      variants: {
        orderBy: { sortOrder: "asc" },
        include: { stock: { include: { branch: { select: { name: true } } } } },
      },
    },
  });
  if (!p) notFound();

  // Signed-in customers: remember the visit for their "Recently viewed" carousel on the home page.
  const viewer = await getCurrentUser();
  if (viewer?.role === "CUSTOMER") {
    const userId = viewer.id;
    after(() =>
      db.productView
        .upsert({
          where: { userId_productId: { userId, productId: p.id } },
          create: { userId, productId: p.id },
          update: { viewedAt: new Date() },
        })
        .catch(() => {}),
    );
  }

  const options: BuyOption[] = p.variants.map((v) => ({
    variantId: v.id,
    colorName: v.colorName,
    colorHex: v.colorHex,
    sizeLabel: v.sizeLabel,
    label: variantLabel(v),
    price: toNumber(v.sellingPrice ?? p.sellingPrice),
    mrp: toNumber(v.mrp ?? p.mrp),
    inStockAt: v.stock.filter((s) => s.quantity > 0).map((s) => s.branch.name),
  }));
  const photos = p.images.map((i) => ({ id: i.id, url: i.url, variantId: i.variantId }));
  const details = [
    ["Category", p.category.name],
    ["Type", p.type],
    ["Size", p.size],
    ["Material", p.material],
    ["Product code", p.sku],
  ].filter((d): d is [string, string] => Boolean(d[1]));

  return (
    <>
      <nav className="mb-4 text-sm text-muted">
        <Link href="/" className="hover:text-foreground">Home</Link> /{" "}
        <Link href={`/shop?category=${p.category.slug}`} className="hover:text-foreground">{p.category.name}</Link>
      </nav>
      <ProductView id={p.id} name={p.name} photos={photos} options={options} soldOut={p.availability === "OUT_OF_STOCK"} makeDays={p.madeByUs ? (p.productionDays ?? DEFAULT_PRODUCTION_DAYS) : null}>
          {p.description && <p className="mt-6 whitespace-pre-line text-sm leading-relaxed text-muted">{p.description}</p>}
          <dl className="mt-6 divide-y divide-border rounded-xl border border-border bg-surface text-sm">
            {details.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-muted">
            No online payment needed. After you place the order, your chosen showroom calls you to confirm the
            details and delivery date.
          </p>
      </ProductView>
    </>
  );
}
