"use server";

import { gstTotals } from "@/lib/gst";
import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { variantLabel } from "@/lib/variants";
import { nextNo } from "@/lib/doc-numbers";
import { getDiscountPercent, priceLimits, rateProblem } from "@/lib/pricing";

const round2 = (n: number) => Math.round(n * 100) / 100;
type Fail = { ok: false; error: string; lines?: Record<string, string> };

/** Someone took the same stock a moment ago — try again with fresh numbers. */
class StockRace extends Error {}

async function loadInvoice(bookingId: string) {
  const user = await requireRole("SELLER", "MASTER_ADMIN");
  const b = await db.booking.findUnique({
    where: { id: String(bookingId) },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
      productionOrders: { select: { id: true, variantId: true, quantity: true, status: true, createdAt: true } },
      customer: { select: { name: true } },
    },
  });
  if (!b) return { error: "Invoice not found." } as const;
  if (user.role === "SELLER" && b.branchId !== user.branchId) return { error: "This invoice belongs to another branch." } as const;
  if (b.status === "CANCELLED") return { error: "A cancelled invoice can't be changed." } as const;
  if (b.status === "DELIVERED") return { error: "The goods are already handed over. Ask the master admin about an exchange." } as const;
  return { b, user } as const;
}

// ───────────────────────── Find a product to add ─────────────────────────

export type InvoiceProductOption = {
  variantId: string;
  name: string;
  label: string;
  sku: string;
  imageUrl: string | null;
  mrp: number;
  price: number;
  floor: number;
  stockHere: number;
};

/** Products the customer can switch to: by name or SKU, with price limits and stock at the invoice's showroom. */
export async function searchInvoiceProducts(bookingId: string, q: string): Promise<InvoiceProductOption[]> {
  const r = await loadInvoice(bookingId);
  if ("error" in r) return [];
  const s = String(q ?? "").trim().slice(0, 60);
  if (s.length < 2) return [];
  const sku = s.replace(/\s+/g, "-");
  const percent = await getDiscountPercent();
  const variants = await db.productVariant.findMany({
    where: {
      product: { status: "PUBLISHED", availability: "AVAILABLE", sellingPrice: { gt: 0 } },
      OR: [
        { sku: { contains: sku, mode: "insensitive" } },
        { product: { sku: { contains: sku, mode: "insensitive" } } },
        { product: { name: { contains: s, mode: "insensitive" } } },
      ],
    },
    take: 12,
    orderBy: [{ product: { name: "asc" } }, { sortOrder: "asc" }],
    include: {
      stock: { where: { branchId: r.b.branchId }, select: { quantity: true } },
      images: { where: { kind: "CATALOG" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
      product: {
        select: {
          name: true, mrp: true, sellingPrice: true, minSellingPrice: true,
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
          _count: { select: { variants: true } },
        },
      },
    },
  });
  return variants.map((v) => {
    const lim = priceLimits(v, percent);
    return {
      variantId: v.id,
      name: v.product.name,
      label: v.product._count.variants > 1 || v.sizeLabel || v.colorName !== "Standard" ? variantLabel(v) : "",
      sku: v.sku,
      imageUrl: v.images[0]?.url ?? v.product.images[0]?.url ?? null,
      mrp: lim.mrp,
      price: lim.sellingPrice,
      floor: lim.floor,
      stockHere: v.stock[0]?.quantity ?? 0,
    };
  });
}

// ───────────────────────── Change the products ─────────────────────────

const input = z
  .array(
    z.object({
      itemId: z.string().optional(), // a line already on the invoice
      variantId: z.string().optional(), // a new product
      qty: z.number().int().min(0).max(99),
      rate: z.number().finite().min(0).max(100_000_000).optional(), // new products only
    }),
  )
  .max(50);

/**
 * The customer changed their mind after the invoice: change quantities, remove products and add
 * others. Pieces no longer needed go back on the showroom's stock (or come off the factory's order);
 * new pieces come off the stock, and any shortfall is sent to the factory. The total is worked out
 * again; it can't drop below what the customer has already paid.
 */
export async function changeInvoiceItems(bookingId: string, raw: unknown): Promise<{ ok: true; message: string } | Fail> {
  const r = await loadInvoice(bookingId);
  if ("error" in r) return { ok: false, error: r.error ?? "Not allowed." };
  const { b, user } = r;
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please check the quantities and rates." };
  const lines = parsed.data;

  const byItem = new Map(b.items.map((i) => [i.id, i]));
  const keepQty = new Map<string, number>(b.items.map((i) => [i.id, i.quantity]));
  const added: { variantId: string; qty: number; rate: number }[] = [];
  for (const l of lines) {
    if (l.itemId) {
      if (!byItem.has(l.itemId)) return { ok: false, error: "The invoice changed meanwhile. Reload the page." };
      keepQty.set(l.itemId, l.qty);
    } else if (l.variantId && l.qty > 0) {
      added.push({ variantId: l.variantId, qty: l.qty, rate: l.rate ?? 0 });
    }
  }

  // New products: real, sellable, not already on the invoice, at an allowed rate.
  const percent = await getDiscountPercent();
  const variants = await db.productVariant.findMany({
    where: { id: { in: added.map((a) => a.variantId) }, product: { status: "PUBLISHED", availability: "AVAILABLE" } },
    include: { product: { select: { id: true, name: true, mrp: true, sellingPrice: true, minSellingPrice: true, _count: { select: { variants: true } } } } },
  });
  const variantOf = new Map(variants.map((v) => [v.id, v]));
  const lineErrors: Record<string, string> = {};
  const onInvoice = new Set(b.items.map((i) => i.variantId));
  for (const a of added) {
    const v = variantOf.get(a.variantId);
    if (!v) return { ok: false, error: "A product you added is no longer for sale. Remove it and try again." };
    if (onInvoice.has(a.variantId)) return { ok: false, error: `${v.product.name} is already on the invoice — change its quantity instead.` };
    if (added.filter((x) => x.variantId === a.variantId).length > 1) return { ok: false, error: `${v.product.name} is added twice.` };
    const problem = user.role === "MASTER_ADMIN" ? (a.rate > 0 ? "" : "Enter a rate.") : rateProblem(a.rate, priceLimits(v, percent));
    if (problem) lineErrors[a.variantId] = problem;
  }
  if (Object.keys(lineErrors).length) return { ok: false, error: "Check the highlighted rates.", lines: lineErrors };

  const total = gstTotals(
    b.items.reduce((s, i) => s + toNumber(i.unitPrice) * (keepQty.get(i.id) ?? 0), 0) + added.reduce((s, a) => s + a.rate * a.qty, 0),
    b.gstPercent,
  ).total;
  const pieces = [...keepQty.values()].reduce((n, q) => n + q, 0) + added.reduce((n, a) => n + a.qty, 0);
  if (pieces === 0) return { ok: false, error: "An invoice needs at least one product. To call off the sale, cancel it instead." };
  const paid = toNumber(b.advancePaid);
  if (total < paid) {
    return {
      ok: false,
      error: `The new total (₹${total.toLocaleString("en-IN")}) is less than the ₹${paid.toLocaleString("en-IN")} already received. Add products, or ask the master admin to settle a refund.`,
    };
  }
  const changed = added.length > 0 || b.items.some((i) => keepQty.get(i.id) !== i.quantity);
  if (!changed) return { ok: true, message: "Nothing changed." };

  const docNo = b.invoiceNo ?? b.bookingNo;
  const customerName = b.customer.name;
  const open = (s: string) => s !== "COMPLETED" && s !== "FLAGGED";

  for (let attempt = 0; ; attempt++) {
    try {
      const summary = await db.$transaction(async (tx) => {
        const newOrders: string[] = [];
        const productionChanges: string[] = [];

        /** Puts pieces back on the showroom's stock. */
        const restock = async (productId: string, variantId: string, qty: number, label: string) => {
          const st = await tx.stock.upsert({
            where: { variantId_branchId: { variantId, branchId: b.branchId } },
            update: { quantity: { increment: qty } },
            create: { productId, variantId, branchId: b.branchId, quantity: qty },
          });
          await tx.stockMovement.create({
            data: {
              productId, variantId, branchId: b.branchId, userId: user.id,
              quantityBefore: st.quantity - qty, quantityAfter: st.quantity, change: qty,
              reason: "OTHER", note: `Back in stock: ${label} changed on ${docNo} (${customerName})`,
            },
          });
        };

        /** Takes what the showroom has; returns how many still have to be made. */
        const takeStock = async (productId: string, variantId: string, qty: number) => {
          const st = await tx.stock.findUnique({ where: { variantId_branchId: { variantId, branchId: b.branchId } } });
          const have = st?.quantity ?? 0;
          const take = Math.min(have, qty);
          if (take > 0) {
            const u = await tx.stock.updateMany({ where: { id: st!.id, quantity: { gte: take } }, data: { quantity: { decrement: take } } });
            if (u.count === 0) throw new StockRace();
            await tx.stockMovement.create({
              data: {
                productId, variantId, branchId: b.branchId, userId: user.id,
                quantityBefore: have, quantityAfter: have - take, change: -take, reason: "SOLD",
                note: `Invoice ${docNo} (${customerName}) — products changed`,
              },
            });
          }
          return { take, short: qty - take };
        };

        /** A factory order for pieces the showroom doesn't have. */
        const orderMore = async (productId: string, variantId: string, qty: number, label: string | null) => {
          const orderNo = await nextNo(tx, "PO");
          await tx.productionOrder.create({
            data: {
              orderNo, bookingId: b.id, productId, variantId, quantity: qty,
              specs: [label, `For ${docNo} · ${customerName}`].filter(Boolean).join(" · "),
              targetDate: b.deliveryDate,
            },
          });
          newOrders.push(orderNo);
        };

        // Existing lines: fewer pieces, more pieces, or removed.
        for (const item of b.items) {
          const want = keepQty.get(item.id) ?? 0;
          let fromStock = item.fromStock;
          let toProduction = item.toProduction;
          const name = item.productName ?? "product";

          if (want < item.quantity) {
            let cut = item.quantity - want;
            // First the pieces not yet made: take them off the factory's open orders.
            const cutProd = Math.min(cut, toProduction);
            if (cutProd > 0 && item.variantId) {
              let left = cutProd;
              const orders = b.productionOrders
                .filter((p) => p.variantId === item.variantId && open(p.status))
                .sort((a, z2) => z2.createdAt.getTime() - a.createdAt.getTime());
              for (const o of orders) {
                if (left === 0) break;
                const less = Math.min(left, o.quantity);
                left -= less;
                await tx.productionOrder.update({
                  where: { id: o.id },
                  data:
                    o.quantity - less > 0
                      ? { quantity: o.quantity - less }
                      : { status: "FLAGGED", flagReason: `No longer needed: ${docNo} changed by the customer` },
                });
              }
              productionChanges.push(`${name}: ${cutProd} fewer to make`);
            }
            toProduction -= cutProd;
            cut -= cutProd;
            // Then pieces taken off the shelf go back on it.
            const back = Math.min(cut, fromStock);
            if (back > 0 && item.variantId) await restock(item.productId, item.variantId, back, name);
            fromStock -= back;
          } else if (want > item.quantity && item.variantId) {
            const { take, short } = await takeStock(item.productId, item.variantId, want - item.quantity);
            fromStock += take;
            if (short > 0) {
              await orderMore(item.productId, item.variantId, short, item.variantLabel);
              toProduction += short;
            }
          }

          if (want === 0) await tx.bookingItem.delete({ where: { id: item.id } });
          else if (want !== item.quantity) {
            await tx.bookingItem.update({
              where: { id: item.id },
              data: { quantity: want, fromStock, toProduction, fulfilment: toProduction > 0 && fromStock === 0 ? "PRODUCTION" : "STOCK" },
            });
          }
        }

        // New products.
        let sort = b.items.reduce((m, i) => Math.max(m, i.sortOrder), 0);
        for (const a of added) {
          const v = variantOf.get(a.variantId)!;
          const label = v.product._count.variants > 1 || v.sizeLabel || v.colorName !== "Standard" ? variantLabel(v) : null;
          const { take, short } = await takeStock(v.product.id, v.id, a.qty);
          if (short > 0) await orderMore(v.product.id, v.id, short, label);
          await tx.bookingItem.create({
            data: {
              bookingId: b.id, productId: v.product.id, variantId: v.id, quantity: a.qty,
              unitPrice: new Prisma.Decimal(a.rate), originalPrice: new Prisma.Decimal(a.rate),
              mrp: new Prisma.Decimal(toNumber(v.mrp ?? v.product.mrp)),
              productName: v.product.name, variantLabel: label, sku: v.sku,
              fromStock: take, toProduction: short,
              fulfilment: short > 0 && take === 0 ? "PRODUCTION" : "STOCK",
              sortOrder: ++sort,
            },
          });
        }

        // Still waiting on the factory?
        const stillMaking = await tx.productionOrder.count({ where: { bookingId: b.id, status: { notIn: ["COMPLETED", "FLAGGED"] } } });
        const status = stillMaking > 0 ? "IN_PRODUCTION" : b.status === "IN_PRODUCTION" ? "CONFIRMED" : b.status;
        await tx.booking.update({
          where: { id: b.id },
          data: { agreedAmount: new Prisma.Decimal(total), balanceDue: new Prisma.Decimal(round2(total - paid)), status },
        });

        if (newOrders.length || productionChanges.length) {
          const staff = await tx.user.findMany({ where: { status: "ACTIVE", role: { in: ["PRODUCTION", "MASTER_ADMIN"] } }, select: { id: true, role: true } });
          const body = [newOrders.length ? `New: ${newOrders.join(", ")}` : "", ...productionChanges].filter(Boolean).join(" · ");
          await tx.notification.createMany({
            data: staff.map((u) => ({
              userId: u.id,
              title: `${docNo}: customer changed products`,
              body: `${body} · ${customerName}`,
              link: u.role === "PRODUCTION" ? "/production" : `/admin/sales/${b.id}`,
            })),
          });
        }
        return { newOrders };
      });
      refresh();
      const made = summary.newOrders.length ? ` Sent to the factory: ${summary.newOrders.join(", ")}.` : "";
      return { ok: true, message: `✓ Products changed. New total ₹${total.toLocaleString("en-IN")}.${made}` };
    } catch (e) {
      if (e instanceof StockRace && attempt < 4) continue;
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      console.error("Changing invoice products failed", e);
      return { ok: false, error: "Could not save the change. Please try again." };
    }
  }
}
