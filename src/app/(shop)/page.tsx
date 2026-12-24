import { smallPhoto } from "@/lib/photo-small";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import type { HomeSection } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { toNumber } from "@/lib/format";
import { ORDERABLE_PRODUCT, SHOP_PRODUCT, getShowrooms } from "@/lib/shop";
import { groupByRoom } from "@/lib/rooms";
import { HOME_SECTIONS, getSectionProducts } from "@/lib/home-sections";
import { getHomeBlocks, type HomeBlockSettings } from "@/lib/home-blocks";
import { ShowroomCards } from "@/components/shop/showroom-cards";
import { HeroCarousel, type HeroSlide } from "@/components/shop/hero-carousel";
import { ProductCard } from "@/components/shop/product-card";
import { CustomOrderCard } from "@/components/shop/custom-order-link";
import { ProductSearch } from "@/components/shop/product-search";
import { ProductCarousel } from "@/components/shop/product-carousel";
import { PRODUCT_CARD_INCLUDE } from "@/components/shop/product-card";
import { Reveal } from "@/components/shop/reveal";

// The master admin decides which blocks show, in what order, and their wording (Admin → Home page).
export default function Home() {
  return (
    <>
      <h1 className="sr-only">Abirami Home Furniture — sofas, cots, dining sets and more</h1>
      <Suspense fallback={<div className="aspect-[16/10] animate-pulse rounded-2xl bg-brand-soft md:aspect-auto md:h-[340px]" />}>
        <Blocks />
      </Suspense>
    </>
  );
}

async function Blocks() {
  await connection(); // render at request time so offers, stock and admin changes are always current
  const [all, viewer] = await Promise.all([getHomeBlocks(), getCurrentUser()]);
  // Staff using the store (sellers at the counter): no offer carousel — a search box and plain product cards.
  const staff = Boolean(viewer && viewer.role !== "CUSTOMER");
  // …only the search and the categories: no offers, product rows, "Looking for something else?" or showrooms.
  const STAFF_HIDDEN = ["HERO", "TOP", "LOVED", "BROWSE", "SHOWROOMS"];
  const blocks = all.filter((b) => b.visible && !(staff && STAFF_HIDDEN.includes(b.key)));
  const top = blocks.find((b) => b.key === "TOP");
  // A customer's own "Recently viewed" row goes right after the offers (or first, if offers are hidden).
  const recentAt = viewer?.role === "CUSTOMER" ? blocks.findIndex((b) => b.key === "HERO") + 1 : -1;
  const recent = viewer?.role === "CUSTOMER" && (
    <Suspense key="recent" fallback={null}>
      <RecentlyViewed userId={viewer.id} />
    </Suspense>
  );
  return (
    <div className="space-y-12 sm:space-y-14">
      {staff && (
        <section aria-label="Find a product">
          <h2 className="mb-2 text-lg font-semibold">Find a product</h2>
          <ProductSearch placeholder="Product name or SKU, e.g. SOF-0004" />
          <p className="mt-1.5 text-xs text-muted">Tap the mic to say the name or SKU.</p>
        </section>
      )}
      {recentAt === 0 && recent}
      {blocks.map((b, i) => [
        <Suspense key={b.key} fallback={<div className="h-48 animate-pulse rounded-2xl bg-brand-soft" />}>
          {b.key === "HERO" && <Offers />}
          {b.key === "CATEGORIES" && <CategoryCards block={b} />}
          {b.key === "TOP" && <ProductRow section="TOP" block={b} grid={staff} />}
          {b.key === "LOVED" && <ProductRow section="LOVED" block={b} avoid={top} grid={staff} />}
          {b.key === "BROWSE" && <BrowseBanner block={b} />}
          {b.key === "SHOWROOMS" && <Showrooms block={b} />}
        </Suspense>,
        recentAt > 0 && i === recentAt - 1 && recent,
      ])}
      {staff && <CustomOrderCard />}
    </div>
  );
}

const GRID: Record<number, string> = {
  3: "md:grid-cols-3",
  4: "md:grid-cols-2 lg:grid-cols-4",
  6: "md:grid-cols-3",
  8: "md:grid-cols-2 lg:grid-cols-4",
};

/** "Top products" / "Most loved". Automatic fill never repeats what the Top row already shows. */
async function ProductRow({ section, block, avoid, grid = false }: { section: HomeSection; block: HomeBlockSettings; avoid?: HomeBlockSettings; grid?: boolean }) {
  const exclude = avoid ? (await getSectionProducts("TOP", avoid.itemCount, [], avoid.autoFill)).map((p) => p.id) : [];
  const products = await getSectionProducts(section, block.itemCount, exclude, block.autoFill);
  if (products.length === 0) return null;
  const s = HOME_SECTIONS[section];
  return (
    <section aria-labelledby={`row-${s.slug}`}>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h2 id={`row-${s.slug}`} className="text-xl font-semibold sm:text-2xl">{block.title}</h2>
          {block.subtitle && <p className="text-sm text-muted">{block.subtitle}</p>}
        </div>
        {block.buttonText && (
          <Link href={`/shop?list=${s.slug}`} className="shrink-0 rounded-lg border border-border px-3 py-2 text-sm font-medium text-brand hover:bg-brand-soft">
            {block.buttonText} →
          </Link>
        )}
      </div>
      {/* Phones: swipe sideways (staff: cards in a grid). md and up: a grid. */}
      <div
        className={
          grid
            ? `grid grid-cols-1 gap-4 pb-2 sm:grid-cols-2 ${GRID[block.itemCount] ?? GRID[3]}`
            : `-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-6 pt-1 [scrollbar-width:none] md:mx-0 md:grid md:overflow-visible md:px-0 ${GRID[block.itemCount] ?? GRID[3]}`
        }
      >
        {products.map((p, i) => (
          <Reveal key={p.id} index={i % 4} className={grid ? "" : "w-[80%] max-w-sm shrink-0 snap-start md:w-auto md:max-w-none"}>
            <ProductCard p={p} badge={s.badge} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/** Products this customer opened, newest first — only they see it. */
async function RecentlyViewed({ userId }: { userId: string }) {
  const views = await db.productView.findMany({
    where: { userId, product: SHOP_PRODUCT },
    orderBy: { viewedAt: "desc" },
    take: 12,
    include: { product: { include: PRODUCT_CARD_INCLUDE } },
  });
  if (views.length === 0) return null;
  return (
    <section aria-labelledby="row-recent">
      <div className="mb-4">
        <h2 id="row-recent" className="text-xl font-semibold sm:text-2xl">Recently viewed</h2>
        <p className="text-sm text-muted">Pick up where you left off</p>
      </div>
      <ProductCarousel label="Recently viewed products">
        {views.map((v) => (
          <ProductCard key={v.id} p={v.product} />
        ))}
      </ProductCarousel>
    </section>
  );
}

function BrowseBanner({ block }: { block: HomeBlockSettings }) {
  return (
    <Reveal className="rounded-2xl bg-brand-soft p-6 text-center sm:p-8">
      {block.title && <p className="text-lg font-semibold">{block.title}</p>}
      {block.subtitle && <p className="mt-1 text-sm text-muted">{block.subtitle}</p>}
      <Link href="/shop" className="mt-4 inline-block rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-strong">
        {block.buttonText || "Browse all furniture"}
      </Link>
    </Reveal>
  );
}

async function Showrooms({ block }: { block: HomeBlockSettings }) {
  const showrooms = await getShowrooms();
  if (showrooms.length === 0) return null;
  return (
    <section>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{block.title}</h2>
          {block.subtitle && <p className="text-sm text-muted">{block.subtitle}</p>}
        </div>
        {block.buttonText && (
          <Link href="/showrooms#book" className="shrink-0 text-sm font-medium text-brand hover:underline">{block.buttonText} →</Link>
        )}
      </div>
      <ShowroomCards showrooms={showrooms} compact />
    </section>
  );
}

/** Offer banners. An offer without its own picture borrows a product photo — from the category it mentions when it names one. */
async function Offers() {
  const now = new Date();
  const [offers, products] = await Promise.all([
    db.offer.findMany({
      where: { isActive: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
      orderBy: { sortOrder: "asc" },
    }),
    db.product.findMany({
      where: SHOP_PRODUCT,
      select: {
        name: true, mrp: true, sellingPrice: true,
        category: { select: { name: true, slug: true } },
        images: { where: { isPrimary: true }, take: 1, select: { url: true } },
      },
    }),
  ]);
  if (offers.length === 0) return null;

  // Best deals first, so borrowed photos show the most attractive pieces.
  const off = (p: (typeof products)[number]) => {
    const mrp = toNumber(p.mrp);
    return mrp > 0 ? (mrp - toNumber(p.sellingPrice)) / mrp : 0;
  };
  const ranked = products.filter((p) => p.images[0]).sort((a, b) => off(b) - off(a));
  const used = new Set<string>();
  const pick = (slug?: string) => {
    const p = ranked.find((r) => (!slug || r.category.slug === slug) && !used.has(r.images[0].url)) ?? ranked.find((r) => !used.has(r.images[0].url));
    if (p) used.add(p.images[0].url);
    return p;
  };
  const categories = [...new Map(products.map((p) => [p.category.slug, p.category])).values()];
  const mentioned = (text: string) => {
    const t = text.toLowerCase();
    // "sofas" matches "sofa", "dining sets" matches "dining", "cots" matches "cot"…
    return categories.find((c) => t.includes(c.name.toLowerCase().split(" ")[0].replace(/e?s$/, "")));
  };

  const slides: HeroSlide[] = offers.map((o) => {
    const cat = mentioned(`${o.title} ${o.subtitle ?? ""}`);
    const product = o.imageUrl ? null : pick(cat?.slug);
    return {
      id: o.id,
      title: o.title,
      subtitle: o.subtitle,
      imageUrl: o.imageUrl ?? product?.images[0]?.url ?? null,
      href: o.linkUrl ?? (cat ? `/shop?category=${cat.slug}` : "/shop"),
      cta: o.buttonText || (cat ? `Shop ${cat.name.toLowerCase()}` : "Shop now"),
      caption: product?.name,
    };
  });
  return <HeroCarousel slides={slides} />;
}

/** "Shop by category": one card per category with a photo, grouped in room order. */
async function CategoryCards({ block }: { block: HomeBlockSettings }) {
  const categories = await db.category.findMany({
    orderBy: { sortOrder: "asc" },
    select: {
      id: true, name: true, slug: true, room: true, imageUrl: true,
      _count: { select: { products: { where: ORDERABLE_PRODUCT } } },
      products: {
        where: ORDERABLE_PRODUCT,
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { images: { where: { isPrimary: true }, take: 1, select: { url: true } } },
      },
    },
  });
  const rooms = groupByRoom(categories.filter((c) => c._count.products > 0));
  if (rooms.length === 0) return null;

  return (
    <section>
      <div className="mb-4">
        <h2 className="text-xl font-semibold sm:text-2xl">{block.title}</h2>
        {block.subtitle && <p className="text-sm text-muted">{block.subtitle}</p>}
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {rooms.flatMap((r) => r.categories).map((c, i) => {
          const img = c.imageUrl ?? c.products[0]?.images[0]?.url;
          return (
            <Reveal key={c.id} index={i % 6}>
              <Link
                href={`/shop?category=${c.slug}`}
                className="card-shadow group block h-full overflow-hidden rounded-xl border border-border bg-surface"
              >
              <div className="aspect-square overflow-hidden bg-white">
                {img && (
                  // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                  <img src={smallPhoto(img)} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                )}
              </div>
              <div className="px-2 py-2 text-center">
                <p className="truncate text-sm font-medium group-hover:text-brand">{c.name}</p>
                <p className="text-xs text-muted">{c._count.products} item{c._count.products === 1 ? "" : "s"}</p>
              </div>
              </Link>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

