import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { db } from "@/lib/db";
import { ORDERABLE_PRODUCT, inStockRank } from "@/lib/shop";
import { groupByRoom, isRoom, roomName, roomOf, type RoomSlug } from "@/lib/rooms";
import { HOME_SECTIONS, getSectionProducts, sectionFromSlug } from "@/lib/home-sections";
import { getHomeBlock } from "@/lib/home-blocks";
import { PRODUCT_CARD_INCLUDE, ProductCard } from "@/components/shop/product-card";
import { CustomOrderCard } from "@/components/shop/custom-order-link";
import { ProductSearch } from "@/components/shop/product-search";

export const metadata: Metadata = {
  title: "Shop all furniture",
  description: "Sofas, cots, dining sets, wardrobes and more — by room and category.",
};

type SP = PageProps<"/shop">["searchParams"];

export default function ShopPage({ searchParams }: PageProps<"/shop">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading products…</p>}>
      <Catalog searchParams={searchParams} />
    </Suspense>
  );
}

async function Catalog({ searchParams }: { searchParams: SP }) {
  await connection();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const list = sectionFromSlug(one("list"));
  if (list) return <SectionList section={list} />;

  const activeSlug = one("category");
  const q = one("q").trim().slice(0, 60);
  // "sof0004" or "SOF 0004" finds SKU SOF-0004.
  const skuQ = q.replace(/^([a-z]{2,4})[\s-]*(\d+)/i, "$1-$2");

  const categories = await db.category.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      products: {
        where: {
          ...ORDERABLE_PRODUCT,
          // AND, so the search doesn't replace the orderable rule (both use OR).
          ...(q
            ? {
                AND: { OR: [
                  { name: { contains: q, mode: "insensitive" } },
                  { material: { contains: q, mode: "insensitive" } },
                  { type: { contains: q, mode: "insensitive" } },
                  { category: { name: { contains: q, mode: "insensitive" } } },
                  { sku: { contains: skuQ, mode: "insensitive" } },
                  { variants: { some: { sku: { contains: skuQ, mode: "insensitive" } } } },
                ] },
              }
            : {}),
        },
        include: PRODUCT_CARD_INCLUDE,
        orderBy: { name: "asc" },
      },
    },
  });
  // In-stock products first, so customers see what can be delivered now; made-to-order ones after.
  for (const c of categories) c.products.sort((a, b) => inStockRank(b) - inStockRank(a));
  const withProducts = categories.filter((c) => c.products.length > 0);
  const activeCategory = withProducts.find((c) => c.slug === activeSlug);
  // A chosen category decides the room; otherwise ?room=…
  const roomParam = one("room");
  const activeRoom: RoomSlug | "" = activeCategory ? roomOf(activeCategory) : isRoom(roomParam) ? roomParam : "";
  const rooms = groupByRoom(withProducts);
  const inRoom = activeRoom ? withProducts.filter((c) => roomOf(c) === activeRoom) : withProducts;
  const shown = activeCategory ? [activeCategory] : inRoom;
  const total = shown.reduce((n, c) => n + c.products.length, 0);
  const href = (to: { room?: string; category?: string }) => {
    const p = new URLSearchParams();
    if (to.category) p.set("category", to.category);
    else if (to.room) p.set("room", to.room);
    if (q) p.set("q", q);
    const s = p.toString();
    return `/shop${s ? `?${s}` : ""}`;
  };
  const count = (cs: typeof withProducts) => cs.reduce((n, c) => n + c.products.length, 0);
  const title = activeCategory?.name ?? (activeRoom ? roomName(activeRoom) : "All furniture");

  return (
    <div>
      <div className="mb-6 space-y-3">
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        <ProductSearch
          key={q}
          defaultValue={q}
          hidden={activeCategory ? { category: activeCategory.slug } : activeRoom ? { room: activeRoom } : {}}
          placeholder="Search sofas, cots, teak wood or SKU…"
        />
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="navigation" aria-label="Rooms">
          <Chip href={href({})} active={!activeRoom}>All rooms</Chip>
          {rooms.map((r) => (
            <Chip key={r.slug} href={href({ room: r.slug })} active={r.slug === activeRoom}>
              {r.name} <span className="opacity-60">{count(r.categories)}</span>
            </Chip>
          ))}
        </div>
        {activeRoom && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="navigation" aria-label="Categories">
            <SubChip href={href({ room: activeRoom })} active={!activeCategory}>All {roomName(activeRoom).toLowerCase()}</SubChip>
            {inRoom.map((c) => (
              <SubChip key={c.id} href={href({ category: c.slug })} active={c.slug === activeSlug}>
                {c.name} <span className="opacity-60">{c.products.length}</span>
              </SubChip>
            ))}
          </div>
        )}
        <p className="text-sm text-muted">
          {activeRoom && (
            <>
              <Link href={href({ room: activeRoom })} scroll={false} className="hover:text-brand">{roomName(activeRoom)}</Link>
              {activeCategory && <> › {activeCategory.name}</>} ·{" "}
            </>
          )}
          {total} product{total === 1 ? "" : "s"}
          {q && <> for “{q}”</>}
          {(q || activeRoom) && (
            <>
              {" "}· <Link href="/shop" className="text-brand hover:underline">Clear</Link>
            </>
          )}
        </p>
      </div>

      {shown.length === 0 && (
        <p className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">
          No products match. Try another word or <Link href="/shop" className="text-brand hover:underline">see everything</Link>.
        </p>
      )}

      <div className="space-y-10">
        {shown.map((c) => (
          <section key={c.id}>
            {!activeCategory && (
              <h2 className="mb-4 flex items-baseline justify-between gap-3 text-xl font-semibold">
                {c.name}
                <Link href={href({ category: c.slug })} className="text-sm font-medium text-brand hover:underline">
                  Only {c.name.toLowerCase()} →
                </Link>
              </h2>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {c.products.map((p) => <ProductCard key={p.id} p={p} />)}
            </div>
          </section>
        ))}
      </div>
      <CustomOrderCard />
    </div>
  );
}

async function SectionList({ section }: { section: keyof typeof HOME_SECTIONS }) {
  const s = HOME_SECTIONS[section];
  const block = await getHomeBlock(section);
  const products = await getSectionProducts(section, 24, [], block.autoFill);
  return (
    <div>
      <p className="text-sm text-muted">
        <Link href="/" className="hover:text-brand">Home</Link> › {block.title}
      </p>
      <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">{block.title}</h1>
      <p className="mb-6 text-muted">{block.subtitle}</p>
      {products.length === 0 && (
        <p className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">Nothing here yet.</p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => <ProductCard key={p.id} p={p} badge={s.badge} />)}
      </div>
      <p className="mt-8 text-center">
        <Link href="/shop" className="inline-block rounded-lg border border-border px-5 py-2.5 text-sm font-medium hover:bg-brand-soft">
          Browse all furniture →
        </Link>
      </p>
      <CustomOrderCard />
    </div>
  );
}

function SubChip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${
        active ? "bg-brand-soft font-medium text-brand ring-1 ring-brand/30" : "text-muted hover:bg-brand-soft hover:text-foreground"
      }`}
    >
      {children}
    </Link>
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
