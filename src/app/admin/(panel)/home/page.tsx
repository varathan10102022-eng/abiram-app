import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { SHOP_PRODUCT } from "@/lib/shop";
import { getHomeBlocks } from "@/lib/home-blocks";
import { PageHeader } from "@/components/ui";
import { LayoutEditor } from "./layout-editor";
import { OffersEditor, type OfferRow } from "./offers-editor";
import { PicksEditor, type PickOption } from "./picks-editor";

export const metadata: Metadata = { title: "Home page" };

const TABS = [
  { id: "layout", label: "Layout & text" },
  { id: "banners", label: "Offer banners" },
  { id: "products", label: "Product rows" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const ist = (d: Date | null) => (d ? d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "");

export default async function AdminHomePage({ searchParams }: PageProps<"/admin/home">) {
  await requireRole("MASTER_ADMIN");
  const t = (await searchParams).tab;
  const tab: Tab = TABS.some((x) => x.id === t) ? (t as Tab) : "layout";

  return (
    <>
      <PageHeader
        title="Home page"
        subtitle={
          <>
            Everything on the{" "}
            <Link href="/" target="_blank" className="text-brand hover:underline">website home page ↗</Link>. Changes show as soon as
            you save. Also: <Link href="/admin/categories" className="text-brand hover:underline">Category photos &amp; sizes</Link> ·{" "}
            <Link href="/admin/showrooms" className="text-brand hover:underline">Showrooms</Link> ·{" "}
            <Link href="/admin/photos" className="text-brand hover:underline">Photo storage</Link>
          </>
        }
      />
      <nav className="mb-6 flex flex-wrap gap-2" aria-label="Home page settings">
        {TABS.map((x) => (
          <Link
            key={x.id}
            href={`/admin/home?tab=${x.id}`}
            aria-current={x.id === tab ? "page" : undefined}
            className={`rounded-full border px-4 py-2 text-sm ${x.id === tab ? "border-brand bg-brand text-white" : "border-border bg-surface hover:bg-brand-soft"}`}
          >
            {x.label}
          </Link>
        ))}
      </nav>
      {tab === "layout" && <LayoutTab />}
      {tab === "banners" && <BannersTab />}
      {tab === "products" && <ProductsTab />}
    </>
  );
}

async function LayoutTab() {
  return <LayoutEditor blocks={await getHomeBlocks()} />;
}

async function BannersTab() {
  const offers = await db.offer.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  const now = new Date();
  const rows: OfferRow[] = offers.map((o) => ({
    id: o.id,
    title: o.title,
    subtitle: o.subtitle ?? "",
    buttonText: o.buttonText ?? "",
    linkUrl: o.linkUrl ?? "",
    imageUrl: o.imageUrl ?? "",
    startsOn: ist(o.startsAt),
    endsOn: ist(o.endsAt),
    isActive: o.isActive,
    state: !o.isActive ? "off" : o.startsAt && o.startsAt > now ? "scheduled" : o.endsAt && o.endsAt < now ? "ended" : "live",
  }));
  return <OffersEditor offers={rows} />;
}

async function ProductsTab() {
  const [blocks, picks, products] = await Promise.all([
    getHomeBlocks(),
    db.homePick.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, section: true, productId: true } }),
    db.product.findMany({
      where: SHOP_PRODUCT,
      orderBy: { name: "asc" },
      select: {
        id: true, name: true, sku: true, sellingPrice: true,
        category: { select: { name: true } },
        images: { where: { isPrimary: true }, take: 1, select: { url: true } },
      },
    }),
  ]);
  const catalog: PickOption[] = products.map((p) => ({
    id: p.id, name: p.name, sku: p.sku, category: p.category.name, price: toNumber(p.sellingPrice), imageUrl: p.images[0]?.url ?? null,
  }));
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {(["TOP", "LOVED"] as const).map((s) => {
        const block = blocks.find((b) => b.key === s)!;
        return (
          <PicksEditor
            key={s}
            section={s}
            block={block}
            auto={s === "TOP" ? "best-selling and biggest discounts" : "most enquired and quoted, then newest"}
            picks={picks.filter((p) => p.section === s).map((p) => ({ id: p.id, productId: p.productId }))}
            catalog={catalog}
          />
        );
      })}
    </div>
  );
}
