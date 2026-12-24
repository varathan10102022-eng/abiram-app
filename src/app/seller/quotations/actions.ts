"use server";

import { ORDERABLE_VARIANT, OUT_OF_STOCK_VARIANT } from "@/lib/shop";
import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { isValidMobile } from "@/lib/roles";
import { toNumber } from "@/lib/format";
import { variantLabel } from "@/lib/variants";
import { getDiscountPercent, priceLimits, rateProblem } from "@/lib/pricing";
import { nextNo } from "@/lib/doc-numbers";
import { stockNote } from "@/lib/make-check";

type Fail = { ok: false; error: string; lines?: Record<string, string> };

const cleanMobile = (s: string) => s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
const round2 = (n: number) => Math.round(n * 100) / 100;
const VALID_DAYS = 15;

/** Fill in a returning customer's details from their mobile number. */
export async function findCustomer(mobile: string) {
  await requireRole("SELLER", "MASTER_ADMIN");
  const m = cleanMobile(String(mobile ?? ""));
  if (!isValidMobile(m)) return null;
  const c = await db.customer.findUnique({ where: { mobile: m }, select: { name: true, address: true, city: true, isRestricted: true } });
  return c ? { name: c.name, address: [c.address, c.city].filter(Boolean).join(", "), restricted: c.isRestricted } : null;
}

// ───────────────────────── The seller's cart, for checkout ─────────────────────────

export type SellerCartRow = {
  variantId: string;
  productId: string;
  name: string;
  label: string;
  sku: string;
  imageUrl: string | null;
  mrp: number;
  price: number; // the shop's selling price
  floor: number; // lowest rate the seller may give
  stockHere: number;
  stockElsewhere: number;
};

/** Current prices, discount limits and stock for what's in the seller's cart (or picked from the out-of-stock list). */
export async function loadSellerCart(variantIds: string[], outOfStock = false): Promise<{ rows: SellerCartRow[]; percent: number }> {
  const user = await requireRole("SELLER");
  const ids = [...new Set((Array.isArray(variantIds) ? variantIds : []).map(String))].slice(0, 50);
  const percent = await getDiscountPercent();
  if (!user.branchId || ids.length === 0) return { rows: [], percent };
  const variants = await db.productVariant.findMany({
    where: {
      id: { in: ids },
      ...(outOfStock === true ? OUT_OF_STOCK_VARIANT : { product: { status: "PUBLISHED", availability: "AVAILABLE", sellingPrice: { gt: 0 } }, ...ORDERABLE_VARIANT }),
    },
    include: {
      stock: { select: { branchId: true, quantity: true } },
      images: { where: { kind: "CATALOG" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
      product: {
        select: {
          id: true, name: true, mrp: true, sellingPrice: true, minSellingPrice: true,
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
          _count: { select: { variants: true } },
        },
      },
    },
  });
  const rows = variants.map((v): SellerCartRow => {
    const lim = priceLimits(v, percent);
    const here = v.stock.find((s) => s.branchId === user.branchId)?.quantity ?? 0;
    return {
      variantId: v.id,
      productId: v.product.id,
      name: v.product.name,
      label: v.product._count.variants > 1 || v.sizeLabel || v.colorName !== "Standard" ? variantLabel(v) : "",
      sku: v.sku,
      imageUrl: v.images[0]?.url ?? v.product.images[0]?.url ?? null,
      mrp: lim.mrp,
      price: lim.sellingPrice,
      floor: lim.floor,
      stockHere: here,
      stockElsewhere: v.stock.reduce((n, s) => n + s.quantity, 0) - here,
    };
  });
  return { rows, percent };
}

// ───────────────────────── Create a quotation ─────────────────────────

const quotationInput = z.object({
  customer: z.object({
    name: z.string().trim().min(2, { error: "Enter the customer's name." }).max(80),
    mobile: z.string().transform(cleanMobile).refine(isValidMobile, { error: "Enter a 10-digit mobile number." }),
    address: z.string().trim().max(300),
  }),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        qty: z.number().int().min(1).max(99),
        rate: z.number().finite().positive({ error: "Enter the rate." }).max(100_000_000),
      }),
    )
    .min(1, { error: "Your cart is empty." })
    .max(50),
  notes: z.string().trim().max(500),
  outOfStock: z.boolean().default(false), // picked from the out-of-stock list: only products no showroom has
});

export type CreateQuotationResult = { ok: true; id: string; serialNo: string } | Fail;

/** Checkout for a seller: saves the cart as a quotation with the rates the seller agreed. */
export async function createQuotation(raw: unknown): Promise<CreateQuotationResult> {
  const user = await requireRole("SELLER");
  if (!user.branchId) return { ok: false, error: "Your account has no branch assigned. Ask the master admin." };
  const parsed = quotationInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const d = parsed.data;
  const branchId = user.branchId;

  // Merge repeated lines for the same item.
  const lines = new Map<string, (typeof d.items)[number]>();
  for (const i of d.items) {
    const prev = lines.get(i.variantId);
    lines.set(i.variantId, prev ? { ...i, qty: Math.min(99, prev.qty + i.qty) } : i);
  }
  const variants = await db.productVariant.findMany({
    where: {
      id: { in: [...lines.keys()] },
      ...(d.outOfStock ? OUT_OF_STOCK_VARIANT : { product: { status: "PUBLISHED", availability: "AVAILABLE" }, ...ORDERABLE_VARIANT }),
    },
    include: {
      stock: { select: { branchId: true, quantity: true } },
      product: {
        select: { id: true, name: true, mrp: true, sellingPrice: true, minSellingPrice: true, madeByUs: true, _count: { select: { variants: true } } },
      },
    },
  });
  if (variants.length !== lines.size && d.outOfStock) return { ok: false, error: "A product came into stock or is no longer sold. Go back and pick again." };
  if (variants.length !== lines.size) return { ok: false, error: "Some products are out of stock or no longer sold. Remove them from the cart." };
  // Bought-in products can't be made: no more than all showrooms have together.
  for (const v of variants) {
    const all = v.stock.reduce((n, s) => n + Math.max(0, s.quantity), 0);
    if (!d.outOfStock && !v.product.madeByUs && lines.get(v.id)!.qty > all) {
      return { ok: false, error: `Only ${all} ${v.product.name} (${variantLabel(v)}) in stock across showrooms — it isn't made by us, so lower the quantity.` };
    }
  }

  // Every rate must be inside what the master admin allows.
  const percent = await getDiscountPercent();
  const errors: Record<string, string> = {};
  for (const v of variants) {
    const problem = rateProblem(lines.get(v.id)!.rate, priceLimits(v, percent));
    if (problem) errors[v.id] = problem;
  }
  if (Object.keys(errors).length) return { ok: false, error: "Check the highlighted rates.", lines: errors };

  const existing = await db.customer.findUnique({ where: { mobile: d.customer.mobile } });
  if (existing?.isRestricted) return { ok: false, error: "This customer is restricted. Ask the master admin before selling." };

  const ordered = d.items.map((i) => i.variantId).filter((id, k, all) => all.indexOf(id) === k);
  const byId = new Map(variants.map((v) => [v.id, v]));
  const total = round2(ordered.reduce((s, id) => s + lines.get(id)!.rate * lines.get(id)!.qty, 0));
  // Products no showroom has: the quotation says so.
  const none = ordered.map((id) => byId.get(id)!).filter((v) => v.stock.every((s) => s.quantity <= 0));
  const names = [...new Set(none.map((v) => v.product.name))];
  const notes = [none.length ? stockNote(none.length === ordered.length ? null : names) : "", d.notes].filter(Boolean).join("\n");
  const validUntil = new Date(Date.now() + VALID_DAYS * 86_400_000);

  for (let attempt = 0; ; attempt++) {
    try {
      const result = await db.$transaction(async (tx) => {
        const customer = existing
          ? await tx.customer.update({
              where: { id: existing.id },
              data: { name: d.customer.name, ...(d.customer.address ? { address: d.customer.address } : {}) },
            })
          : await tx.customer.create({ data: { name: d.customer.name, mobile: d.customer.mobile, address: d.customer.address || null } });

        const serialNo = await nextNo(tx, "QT");
        const q = await tx.quotation.create({
          data: {
            serialNo,
            customerId: customer.id,
            sellerId: user.id,
            branchId,
            validUntil,
            status: "SENT",
            totalAmount: new Prisma.Decimal(total),
            notes: notes || null,
            customerName: d.customer.name,
            customerMobile: d.customer.mobile,
            customerAddress: d.customer.address || null,
          },
        });
        for (const [k, id] of ordered.entries()) {
          const v = byId.get(id)!;
          const line = lines.get(id)!;
          const inStock = v.stock.find((s) => s.branchId === branchId)?.quantity ?? 0;
          const fromStock = Math.min(inStock, line.qty);
          await tx.quotationItem.create({
            data: {
              quotationId: q.id,
              productId: v.product.id,
              variantId: v.id,
              quantity: line.qty,
              mrp: new Prisma.Decimal(toNumber(v.mrp ?? v.product.mrp)),
              offerPrice: new Prisma.Decimal(line.rate),
              originalPrice: new Prisma.Decimal(line.rate),
              productName: v.product.name,
              variantLabel: v.product._count.variants > 1 || v.sizeLabel || v.colorName !== "Standard" ? variantLabel(v) : "",
              sku: v.sku,
              fromStock,
              toProduction: line.qty - fromStock,
              sortOrder: k,
            },
          });
        }
        return { id: q.id, serialNo };
      });
      refresh();
      return { ok: true, ...result };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      console.error("Creating quotation failed", e);
      return { ok: false, error: "Could not save the quotation. Please try again." };
    }
  }
}

// ───────────────────────── Edit / cancel ─────────────────────────

async function loadForEdit(id: string) {
  const user = await requireRole("SELLER", "MASTER_ADMIN");
  const q = await db.quotation.findUnique({ where: { id: String(id) }, select: { id: true, branchId: true, status: true, booking: { select: { id: true } } } });
  if (!q) return { error: "Quotation not found." } as const;
  if (user.role === "SELLER" && q.branchId !== user.branchId) return { error: "This quotation belongs to another branch." } as const;
  return { q, user } as const;
}

/**
 * Change the rates on a quotation; the print follows. The rate agreed at checkout is kept as the
 * "original" for internal calculation. Rates stay within the master admin's limits.
 */
export async function updateProformaPrices(id: string, prices: { itemId: string; offerPrice: number }[]): Promise<{ ok: true } | Fail> {
  const r = await loadForEdit(id);
  if ("error" in r) return { ok: false, error: r.error ?? "Not allowed." };
  if (r.q.status === "CANCELLED") return { ok: false, error: "A cancelled quotation can't be edited." };
  if (r.q.booking) return { ok: false, error: "This quotation has become an invoice. Edit the invoice instead." };
  if (!Array.isArray(prices) || prices.length === 0) return { ok: true };

  const items = await db.quotationItem.findMany({
    where: { quotationId: r.q.id },
    include: { product: { select: { mrp: true, sellingPrice: true, minSellingPrice: true } }, variant: { select: { mrp: true, sellingPrice: true, minSellingPrice: true } } },
  });
  const byId = new Map(items.map((i) => [i.id, i]));
  const percent = await getDiscountPercent();
  const errors: Record<string, string> = {};
  for (const p of prices) {
    const item = byId.get(String(p.itemId));
    if (!item) return { ok: false, error: "Item list is out of date. Reload the page." };
    const lim = priceLimits({ sellingPrice: item.variant?.sellingPrice ?? null, mrp: item.variant?.mrp ?? null, minSellingPrice: item.variant?.minSellingPrice ?? null, product: item.product }, percent);
    const problem = r.user.role === "MASTER_ADMIN" ? (Number(p.offerPrice) > 0 ? "" : "Enter a rate.") : rateProblem(Number(p.offerPrice), lim);
    if (problem) errors[item.id] = problem;
  }
  if (Object.keys(errors).length) return { ok: false, error: "Check the highlighted rates.", lines: errors };

  const newPrice = new Map(prices.map((p) => [String(p.itemId), Number(p.offerPrice)]));
  const total = round2(items.reduce((s, i) => s + (newPrice.get(i.id) ?? toNumber(i.offerPrice)) * i.quantity, 0));
  await db.$transaction([
    ...prices.map((p) =>
      db.quotationItem.update({
        where: { id: String(p.itemId) },
        data: {
          offerPrice: new Prisma.Decimal(Number(p.offerPrice)),
          // Quotations made before original prices were kept: the first edit saves the old rate as the original.
          ...(byId.get(String(p.itemId))?.originalPrice == null ? { originalPrice: byId.get(String(p.itemId))!.offerPrice } : {}),
        },
      }),
    ),
    db.quotation.update({ where: { id: r.q.id }, data: { totalAmount: new Prisma.Decimal(total), pricesEditedAt: new Date() } }),
  ]);
  refresh();
  return { ok: true };
}

/** Customer accepted, or the quotation is cancelled (open production orders are flagged to stop). */
export async function setProformaStatus(id: string, status: "ACCEPTED" | "CANCELLED"): Promise<{ ok: true } | Fail> {
  const r = await loadForEdit(id);
  if ("error" in r) return { ok: false, error: r.error ?? "Not allowed." };
  if (status !== "ACCEPTED" && status !== "CANCELLED") return { ok: false, error: "Unknown status." };
  if (r.q.status === "CANCELLED") return { ok: false, error: "Already cancelled." };
  if (r.q.booking) return { ok: false, error: "This quotation has become an invoice — cancel the invoice instead." };
  if (status === "ACCEPTED" && r.q.status === "ACCEPTED") return { ok: true };

  await db.$transaction(async (tx) => {
    await tx.quotation.update({ where: { id: r.q.id }, data: { status } });
    if (status === "CANCELLED") {
      await tx.productionOrder.updateMany({
        where: { quotationId: r.q.id, status: { in: ["PENDING_ACCEPTANCE", "ACCEPTED", "IN_PROGRESS"] } },
        data: { status: "FLAGGED", flagReason: "Quotation cancelled by the branch — check before continuing." },
      });
    }
  });
  refresh();
  return { ok: true };
}
