import "server-only";
import { db } from "./db";
import { toNumber } from "./format";
import { fromYmd, todayYmd } from "./purchases";

/** Open showrooms, for the owner's showroom filters. */
export const openShowrooms = () => db.branch.findMany({ where: { opened: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });

const OPEN = ["CONFIRMED", "IN_PRODUCTION", "READY_FOR_DELIVERY"] as const;

/**
 * Orders in hand: invoices made but the goods not yet with the customer (confirmed, being made or
 * ready to deliver) — per showroom, and the list for one showroom or all of them.
 */
export async function getOrdersInHand(branchId: string | null) {
  const now = new Date();
  const [branches, perBranch, orders] = await Promise.all([
    openShowrooms(),
    db.booking.groupBy({
      by: ["branchId"],
      where: { status: { in: [...OPEN] } },
      _count: true,
      _sum: { agreedAmount: true, balanceDue: true },
    }),
    db.booking.findMany({
      where: { status: { in: [...OPEN] }, ...(branchId ? { branchId } : {}) },
      orderBy: { deliveryDate: "asc" },
      select: {
        id: true, invoiceNo: true, bookingNo: true, status: true, agreedAmount: true, balanceDue: true, deliveryDate: true, createdAt: true,
        customer: { select: { name: true, mobile: true } },
        branch: { select: { name: true } },
        items: { orderBy: { id: "asc" }, select: { quantity: true, product: { select: { category: { select: { name: true } } } } } },
      },
    }),
  ]);
  const sums = new Map(perBranch.map((g) => [g.branchId, { count: g._count, value: toNumber(g._sum.agreedAmount), balance: toNumber(g._sum.balanceDue) }]));
  const zero = { count: 0, value: 0, balance: 0 };
  const showrooms = branches.map((b) => ({ ...b, ...(sums.get(b.id) ?? zero) }));
  const total = [...sums.values()].reduce((t, s) => ({ count: t.count + s.count, value: t.value + s.value, balance: t.balance + s.balance }), zero);
  return {
    showrooms,
    total,
    orders: orders.map((o) => ({
      id: o.id,
      no: o.invoiceNo ?? o.bookingNo,
      status: o.status,
      customer: o.customer.name,
      mobile: o.customer.mobile,
      showroom: o.branch.name,
      // Categories only (e.g. "Cots × 2, Sofas"): enough to know what is being made, without the product names.
      what: [...o.items.reduce((m, i) => m.set(i.product.category.name, (m.get(i.product.category.name) ?? 0) + i.quantity), new Map<string, number>())]
        .map(([name, qty]) => `${name}${qty > 1 ? ` × ${qty}` : ""}`)
        .join(", "),
      value: toNumber(o.agreedAmount),
      balance: toNumber(o.balanceDue),
      delivery: o.deliveryDate,
      late: o.deliveryDate < now,
      since: o.createdAt,
    })),
  };
}

export type QuotePeriod = "month" | "3months" | "year";
export const QUOTE_PERIOD_LABEL: Record<QuotePeriod, string> = { month: "This month", "3months": "Last 3 months", year: "This year" };

export function parseQuoteFilters(sp: Record<string, string | string[] | undefined>) {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const p = one("period");
  const period: QuotePeriod = p === "3months" || p === "year" ? p : "month";
  return { period, branchId: one("branch") || null, categoryId: one("category") || null };
}

function periodStart(period: QuotePeriod) {
  const today = todayYmd();
  if (period === "year") return `${today.slice(0, 4)}-01-01`;
  if (period === "3months") {
    const d = fromYmd(`${today.slice(0, 8)}01`);
    d.setUTCMonth(d.getUTCMonth() - 2);
    return d.toISOString().slice(0, 10);
  }
  return `${today.slice(0, 8)}01`;
}

/**
 * Most quoted products: how often each product went into a quotation (cancelled and draft ones
 * left out), the pieces and value quoted, and how many of those quotations became sales.
 * Filter by showroom and category; also totals per category.
 */
export async function getMostQuoted(f: { period: QuotePeriod; branchId: string | null; categoryId: string | null }) {
  const from = periodStart(f.period);
  const quotation = {
    status: { notIn: ["CANCELLED" as const, "DRAFT" as const] },
    createdAt: { gte: new Date(`${from}T00:00:00+05:30`) },
    ...(f.branchId ? { branchId: f.branchId } : {}),
  };
  const [items, categories] = await Promise.all([
    db.quotationItem.findMany({
      where: { quotation, ...(f.categoryId ? { product: { categoryId: f.categoryId } } : {}) },
      select: {
        quotationId: true, quantity: true, offerPrice: true,
        quotation: { select: { booking: { select: { id: true } } } },
        product: {
          select: {
            id: true, name: true, sku: true,
            category: { select: { id: true, name: true } },
            images: { where: { kind: "CATALOG" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
          },
        },
      },
    }),
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);

  type Row = { id: string; name: string; sku: string; category: string; imageUrl: string | null; quotes: Set<string>; sold: Set<string>; pieces: number; value: number };
  const products = new Map<string, Row>();
  const byCategory = new Map<string, { id: string; name: string; quotes: Set<string>; pieces: number }>();
  const allQuotes = new Set<string>();
  for (const i of items) {
    const p = i.product;
    const row = products.get(p.id) ?? products.set(p.id, { id: p.id, name: p.name, sku: p.sku, category: p.category.name, imageUrl: p.images[0]?.url ?? null, quotes: new Set(), sold: new Set(), pieces: 0, value: 0 }).get(p.id)!;
    row.quotes.add(i.quotationId);
    if (i.quotation.booking) row.sold.add(i.quotationId);
    row.pieces += i.quantity;
    row.value += toNumber(i.offerPrice) * i.quantity;
    const c = byCategory.get(p.category.id) ?? byCategory.set(p.category.id, { id: p.category.id, name: p.category.name, quotes: new Set(), pieces: 0 }).get(p.category.id)!;
    c.quotes.add(i.quotationId);
    c.pieces += i.quantity;
    allQuotes.add(i.quotationId);
  }

  const top = [...products.values()]
    .map((r) => ({ id: r.id, name: r.name, sku: r.sku, category: r.category, imageUrl: r.imageUrl, quotes: r.quotes.size, sold: r.sold.size, pieces: r.pieces, value: r.value }))
    .sort((a, b) => b.quotes - a.quotes || b.pieces - a.pieces || b.value - a.value);
  const cats = [...byCategory.values()].map((c) => ({ id: c.id, name: c.name, quotes: c.quotes.size, pieces: c.pieces })).sort((a, b) => b.quotes - a.quotes || b.pieces - a.pieces);
  return { from, quotations: allQuotes.size, top, categories: cats, allCategories: categories };
}
