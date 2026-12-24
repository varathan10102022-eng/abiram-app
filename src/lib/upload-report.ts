import "server-only";
import type { Role } from "@prisma/client";
import { db } from "./db";
import { fromYmd, todayYmd } from "./purchases";

export type UploadPeriod = "all" | "month" | "week" | "today";
export const UPLOAD_PERIOD_LABEL: Record<UploadPeriod, string> = { all: "All time", month: "This month", week: "Last 7 days", today: "Today" };

/** Uploader id used in the filter for products with no person recorded. */
const NOBODY = "none";

export function parseUploadFilters(sp: Record<string, string | string[] | undefined>) {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const p = one("period");
  const period: UploadPeriod = p === "month" || p === "week" || p === "today" ? p : "all";
  return { period, sellerId: one("seller") || null, waiting: one("show") === "waiting" };
}

/** Start of the period at midnight Indian time; null = from the beginning. */
function periodStart(period: UploadPeriod) {
  if (period === "all") return null;
  let from = todayYmd();
  if (period === "month") from = `${from.slice(0, 8)}01`;
  if (period === "week") {
    const d = fromYmd(from);
    d.setUTCDate(d.getUTCDate() - 6);
    from = d.toISOString().slice(0, 10);
  }
  return new Date(`${from}T00:00:00+05:30`);
}

/** Products waiting for the catalog admin right now (the same number as the catalog admin's queue). */
export const countWaiting = () => db.product.count({ where: { status: "PENDING_REVIEW" } });

/** Most products listed at once; the counts always cover all of them. */
export const UPLOAD_LIST_LIMIT = 100;

/**
 * What the sellers upload: products and photos per seller, per category and per product.
 * The period applies to the uploads; "waiting" is always the current queue, whatever the period.
 */
export async function getUploadReport(f: { period: UploadPeriod; sellerId: string | null; waiting: boolean }) {
  const from = periodStart(f.period);
  const [products, sellers] = await Promise.all([
    db.product.findMany({
      where: { customOrder: { is: null } }, // private products of custom orders aren't catalogue uploads
      orderBy: { createdAt: "desc" },
      select: {
        id: true, status: true, createdAt: true, submittedById: true,
        category: { select: { id: true, name: true } },
        // The seller's own photos; the catalog admin's edited ones are not uploads by the seller.
        _count: { select: { images: { where: { kind: "ORIGINAL" } } } },
      },
    }),
    // Working sellers are listed even with nothing uploaded; others only when they uploaded something.
    db.user.findMany({
      where: { OR: [{ role: "SELLER", status: "ACTIVE" }, { submittedProducts: { some: {} } }] },
      select: { id: true, name: true, role: true, branch: { select: { name: true } } },
    }),
  ]);

  type Row = { id: string; name: string; role: Role | null; showroom: string | null; products: number; photos: number; waiting: number };
  const rows = new Map<string, Row>(
    sellers.map((s) => [s.id, { id: s.id, name: s.name, role: s.role, showroom: s.branch?.name ?? null, products: 0, photos: 0, waiting: 0 }]),
  );
  const uploader = (p: { submittedById: string | null }) => p.submittedById ?? NOBODY;
  const inPeriod = (p: { createdAt: Date }) => !from || p.createdAt >= from;

  for (const p of products) {
    const id = uploader(p);
    let row = rows.get(id);
    if (!row) rows.set(id, (row = { id, name: "Not recorded", role: null, showroom: null, products: 0, photos: 0, waiting: 0 }));
    if (inPeriod(p)) {
      row.products++;
      row.photos += p._count.images;
    }
    if (p.status === "PENDING_REVIEW") row.waiting++;
  }

  // The chosen seller narrows the totals, categories and product list; the seller rows stay complete.
  const seller = f.sellerId ? (rows.get(f.sellerId) ?? null) : null;
  const mine = seller ? products.filter((p) => uploader(p) === seller.id) : products;
  const uploads = mine.filter(inPeriod);
  const queue = mine.filter((p) => p.status === "PENDING_REVIEW");

  const categories = new Map<string, { id: string; name: string; products: number; photos: number }>();
  for (const p of uploads) {
    const c = categories.get(p.category.id) ?? { ...p.category, products: 0, photos: 0 };
    c.products++;
    c.photos += p._count.images;
    categories.set(c.id, c);
  }

  // Waiting products: the one waiting longest first.
  const listed = f.waiting ? [...queue].reverse() : uploads;
  const ids = listed.slice(0, UPLOAD_LIST_LIMIT).map((p) => p.id);
  const details = await db.product.findMany({
    where: { id: { in: ids } },
    select: {
      id: true, name: true, sku: true,
      images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1, select: { url: true } },
      _count: { select: { variants: true } },
    },
  });
  const detail = new Map(details.map((d) => [d.id, d]));

  return {
    seller,
    sellers: [...rows.values()].sort((a, b) => b.products - a.products || b.waiting - a.waiting || a.name.localeCompare(b.name)),
    categories: [...categories.values()].sort((a, b) => b.products - a.products || a.name.localeCompare(b.name)),
    total: { products: uploads.length, photos: uploads.reduce((n, p) => n + p._count.images, 0), waiting: queue.length },
    listTotal: listed.length,
    list: listed.slice(0, UPLOAD_LIST_LIMIT).flatMap((p) => {
      const d = detail.get(p.id);
      if (!d) return [];
      return [{
        id: p.id, name: d.name, sku: d.sku, status: p.status, category: p.category.name, uploadedAt: p.createdAt,
        photos: p._count.images, colours: d._count.variants, imageUrl: d.images[0]?.url ?? null,
        uploader: rows.get(uploader(p))?.name ?? "Not recorded",
      }];
    }),
  };
}
