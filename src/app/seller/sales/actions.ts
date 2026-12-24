"use server";

import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { isValidMobile } from "@/lib/roles";
import { toNumber } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/payment-methods";
import { getDiscountPercent, priceLimits, rateProblem } from "@/lib/pricing";
import { invoiceCodeOf, nextNo } from "@/lib/doc-numbers";
import { GST_RATE, gstTotals } from "@/lib/gst";
import { canBeMade, invoiceBlockers, piecesMade, splitNotes } from "@/lib/make-check";

type Fail = { ok: false; error: string; lines?: Record<string, string>; fields?: Record<string, string> };

const cleanMobile = (s: string) => s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
const round2 = (n: number) => Math.round(n * 100) / 100;
const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** A problem found while saving (e.g. not enough stock) — rolls the whole sale back. */
class SaleError extends Error {}
/** Someone took the same stock a moment ago — try again with fresh numbers. */
class StockRace extends Error {}

// ───────────────────────── Payment received → invoice ─────────────────────────

const invoiceInput = z.object({
  payment: z.object({
    amount: z.number().finite().positive({ error: "Enter the amount received." }).max(100_000_000),
    method: z.enum(PAYMENT_METHODS),
    reference: z.string().trim().max(60),
  }),
  handOverNow: z.boolean(),
  gst: z.boolean().default(false), // add 18% GST on top
  deliveryDate: z.string().refine((s) => s === "" || /^\d{4}-\d{2}-\d{2}$/.test(s), { error: "Choose the delivery date." }),
});

export type InvoiceResult = { ok: true; id: string; invoiceNo: string; production: string[] } | Fail;

/**
 * Payment received on a quotation: it becomes an invoice. Pieces in stock come off the shelf, any
 * shortfall goes to the factory, the payment gets a receipt, and the invoice gets its number.
 */
export async function invoiceQuotation(quotationId: string, raw: unknown): Promise<InvoiceResult> {
  const user = await requireRole("SELLER");
  if (!user.branchId) return { ok: false, error: "Your account has no branch assigned. Ask the master admin." };
  const branchId = user.branchId;
  const parsed = invoiceInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const d = parsed.data;

  const q = await db.quotation.findUnique({
    where: { id: String(quotationId) },
    include: { items: { orderBy: { sortOrder: "asc" } }, booking: { select: { id: true } }, customer: { select: { isRestricted: true } }, customOrder: { select: { id: true } } },
  });
  if (!q || q.branchId !== branchId) return { ok: false, error: "Quotation not found." };
  if (q.status === "CANCELLED") return { ok: false, error: "This quotation is cancelled." };
  if (q.booking) return { ok: false, error: "This quotation already has an invoice." };
  if (q.customer.isRestricted) return { ok: false, error: "This customer is restricted. Ask the master admin before selling." };
  if (q.items.some((i) => !i.variantId)) return { ok: false, error: "A product on this quotation is no longer available." };

  // Pieces this showroom doesn't have: made-to-order needs production's Yes; bought-in needs a transfer first.
  const facts = await db.productVariant.findMany({
    where: { id: { in: q.items.map((i) => i.variantId!) } },
    select: { id: true, product: { select: { madeByUs: true } }, stock: { select: { branchId: true, quantity: true } } },
  });
  const fact = new Map(facts.map((v) => [v.id, v]));
  const blockers = invoiceBlockers(
    q.items.map((i) => ({
      name: i.productName ?? "Item",
      qty: i.quantity,
      stockHere: fact.get(i.variantId!)?.stock.find((s) => s.branchId === branchId)?.quantity ?? 0,
      makeable: canBeMade(fact.get(i.variantId!)?.product.madeByUs ?? false, fact.get(i.variantId!)?.stock ?? [], i.makeCheck),
      makeCheck: i.makeCheck,
    })),
  );
  if (blockers.length) return { ok: false, error: blockers.join(" ") };

  const gstPercent = d.gst ? GST_RATE : 0;
  const total = gstTotals(q.items.reduce((s, i) => s + toNumber(i.offerPrice) * i.quantity, 0), gstPercent).total;
  const paidNow = round2(d.payment.amount);
  if (paidNow > total) return { ok: false, error: `The payment is more than the invoice total (₹${total.toLocaleString("en-IN")}).` };

  const today = istToday();
  if (!d.handOverNow) {
    if (!d.deliveryDate) return { ok: false, error: "Choose the delivery date." };
    if (d.deliveryDate < today) return { ok: false, error: "The delivery date can't be in the past." };
  }
  const deliveryDate = d.handOverNow ? new Date() : new Date(`${d.deliveryDate}T00:00:00+05:30`);
  const customerName = q.customerName ?? "Customer";
  const branch = await db.branch.findUnique({ where: { id: branchId }, select: { name: true, invoiceCode: true } });
  const invoiceCode = branch ? invoiceCodeOf(branch) : undefined;

  for (let attempt = 0; ; attempt++) {
    try {
      const result = await db.$transaction(async (tx) => {
        const bookingNo = await nextNo(tx, "BK");
        const invoiceNo = await nextNo(tx, "INV", invoiceCode);

        // Take what the showroom has; the rest goes to the factory.
        // A custom order went to the factory when it was approved: use those orders, don't make the piece twice.
        const started = q.customOrder
          ? await tx.productionOrder.findMany({ where: { quotationId: q.id, bookingId: null }, select: { id: true, orderNo: true, variantId: true, status: true, quantity: true } })
          : [];
        type Plan = { item: (typeof q.items)[number]; fromStock: number; toProduction: number };
        const plan: Plan[] = [];
        for (const item of q.items) {
          const variantId = item.variantId!;
          const st = await tx.stock.findUnique({ where: { variantId_branchId: { variantId, branchId } } });
          const have = st?.quantity ?? 0;
          const take = Math.min(have, item.quantity);
          if (take > 0) {
            const u = await tx.stock.updateMany({ where: { id: st!.id, quantity: { gte: take } }, data: { quantity: { decrement: take } } });
            if (u.count === 0) throw new StockRace();
            await tx.stockMovement.create({
              data: {
                productId: item.productId, variantId, branchId, userId: user.id,
                quantityBefore: have, quantityAfter: have - take, change: -take, reason: "SOLD",
                note: `Invoice ${invoiceNo} (${customerName})`,
              },
            });
          }
          plan.push({ item, fromStock: take, toProduction: item.quantity - take });
        }
        // Still to be made (pieces a custom order already has ready can be handed over).
        const short = plan.filter((p) => p.toProduction > piecesMade(started, p.item.variantId));
        if (d.handOverNow && short.length) {
          const names = short.map((p) => `${p.item.productName ?? "item"} (${p.toProduction} short)`).join(", ");
          throw new SaleError(`Not enough stock to hand over now: ${names}. Choose a delivery date so the rest is made, or lower the quantity.`);
        }

        const status = short.length ? "IN_PRODUCTION" : d.handOverNow ? "DELIVERED" : started.length ? "READY_FOR_DELIVERY" : "CONFIRMED";
        const booking = await tx.booking.create({
          data: {
            bookingNo,
            invoiceNo,
            gstPercent,
            quotationId: q.id,
            customerId: q.customerId,
            sellerId: user.id,
            branchId,
            agreedAmount: new Prisma.Decimal(total),
            advancePaid: new Prisma.Decimal(paidNow),
            balanceDue: new Prisma.Decimal(round2(total - paidNow)),
            deliveryDate,
            status,
            source: "PROFORMA",
            notes: splitNotes(q.notes).own,
            handedOverAt: status === "DELIVERED" ? new Date() : null,
          },
        });

        const production: string[] = [];
        for (const [k, p] of plan.entries()) {
          const i = p.item;
          await tx.bookingItem.create({
            data: {
              bookingId: booking.id,
              productId: i.productId,
              variantId: i.variantId,
              quantity: i.quantity,
              unitPrice: i.offerPrice,
              originalPrice: i.originalPrice ?? i.offerPrice,
              fulfilment: p.toProduction > 0 && p.fromStock === 0 ? "PRODUCTION" : "STOCK",
              mrp: i.mrp,
              productName: i.productName,
              variantLabel: i.variantLabel,
              sku: i.sku,
              fromStock: p.fromStock,
              toProduction: p.toProduction,
              sortOrder: k,
            },
          });
          const running = started.filter((o) => o.variantId === i.variantId);
          if (p.toProduction > 0 && running.length > 0) {
            await tx.productionOrder.updateMany({ where: { id: { in: running.map((o) => o.id) } }, data: { bookingId: booking.id } });
          } else if (p.toProduction > 0) {
            const orderNo = await nextNo(tx, "PO");
            await tx.productionOrder.create({
              data: {
                orderNo,
                bookingId: booking.id,
                productId: i.productId,
                variantId: i.variantId,
                quantity: p.toProduction,
                specs: [i.variantLabel, `For ${invoiceNo} · ${customerName}`].filter(Boolean).join(" · "),
                targetDate: deliveryDate,
                // Production already said they can make it when the seller asked.
                ...(i.makeCheck === "YES" ? { status: "ACCEPTED" as const } : {}),
              },
            });
            production.push(orderNo);
          }
        }

        await tx.payment.create({
          data: {
            receiptNo: await nextNo(tx, "RC"),
            bookingId: booking.id,
            amount: new Prisma.Decimal(paidNow),
            method: d.payment.method,
            reference: d.payment.method === "CASH" ? null : d.payment.reference || null,
            note: paidNow < total ? "Advance" : null,
            receivedById: user.id,
          },
        });
        await tx.quotation.update({ where: { id: q.id }, data: { status: "ACCEPTED" } });

        if (production.length) {
          const staff = await tx.user.findMany({ where: { status: "ACTIVE", role: { in: ["PRODUCTION", "MASTER_ADMIN"] } }, select: { id: true, role: true } });
          await tx.notification.createMany({
            data: staff.map((u) => ({
              userId: u.id,
              title: `New production order${production.length > 1 ? "s" : ""} from ${invoiceNo}`,
              body: `${production.join(", ")} · ${user.branchName ?? ""} · ${customerName}`,
              link: u.role === "PRODUCTION" ? "/production" : `/admin/sales/${booking.id}`,
            })),
          });
        }
        return { id: booking.id, invoiceNo, production };
      });
      refresh();
      return { ok: true, ...result };
    } catch (e) {
      if (e instanceof SaleError) return { ok: false, error: e.message };
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      if (e instanceof StockRace && attempt < 4) continue;
      console.error("Creating invoice failed", e);
      return { ok: false, error: "Could not save the invoice. Please try again." };
    }
  }
}

// ───────────────────────── Edit an invoice ─────────────────────────

/**
 * Change the rates on an invoice. The rate when it was invoiced is kept as the "original" for
 * internal calculation; the printed invoice shows the current rates. Rates stay within the master
 * admin's limits, and the total can't drop below what the customer has already paid.
 */
export async function updateInvoicePrices(bookingId: string, prices: { itemId: string; price: number }[]): Promise<{ ok: true } | Fail> {
  const user = await requireRole("SELLER", "MASTER_ADMIN");
  const b = await db.booking.findUnique({
    where: { id: String(bookingId) },
    include: {
      items: { include: { product: { select: { mrp: true, sellingPrice: true, minSellingPrice: true } }, variant: { select: { mrp: true, sellingPrice: true, minSellingPrice: true } } } },
    },
  });
  if (!b) return { ok: false, error: "Invoice not found." };
  if (user.role === "SELLER" && b.branchId !== user.branchId) return { ok: false, error: "This invoice belongs to another branch." };
  if (b.status === "CANCELLED") return { ok: false, error: "A cancelled invoice can't be edited." };
  if (!Array.isArray(prices) || prices.length === 0) return { ok: true };

  const byId = new Map(b.items.map((i) => [i.id, i]));
  const percent = await getDiscountPercent();
  const errors: Record<string, string> = {};
  for (const p of prices) {
    const item = byId.get(String(p.itemId));
    if (!item) return { ok: false, error: "Item list is out of date. Reload the page." };
    const lim = priceLimits({ sellingPrice: item.variant?.sellingPrice ?? null, mrp: item.variant?.mrp ?? null, minSellingPrice: item.variant?.minSellingPrice ?? null, product: item.product }, percent);
    const problem = user.role === "MASTER_ADMIN" ? (Number(p.price) > 0 ? "" : "Enter a rate.") : rateProblem(Number(p.price), lim);
    if (problem) errors[item.id] = problem;
  }
  if (Object.keys(errors).length) return { ok: false, error: "Check the highlighted rates.", lines: errors };

  const newPrice = new Map(prices.map((p) => [String(p.itemId), Number(p.price)]));
  const total = gstTotals(b.items.reduce((s, i) => s + (newPrice.get(i.id) ?? toNumber(i.unitPrice)) * i.quantity, 0), b.gstPercent).total;
  const paid = toNumber(b.advancePaid);
  if (total < paid) {
    return { ok: false, error: `The invoice total (₹${total.toLocaleString("en-IN")}) can't be less than the ₹${paid.toLocaleString("en-IN")} already received.` };
  }
  await db.$transaction([
    ...prices.map((p) =>
      db.bookingItem.update({
        where: { id: String(p.itemId) },
        data: {
          unitPrice: new Prisma.Decimal(Number(p.price)),
          ...(byId.get(String(p.itemId))?.originalPrice == null ? { originalPrice: byId.get(String(p.itemId))!.unitPrice } : {}),
        },
      }),
    ),
    db.booking.update({
      where: { id: b.id },
      data: { agreedAmount: new Prisma.Decimal(total), balanceDue: new Prisma.Decimal(round2(total - paid)), pricesEditedAt: new Date() },
    }),
  ]);
  refresh();
  return { ok: true };
}

// ───────────────────────── Payments ─────────────────────────

const paymentInput = z.object({
  amount: z.number().finite().positive({ error: "Enter the amount received." }).max(100_000_000),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(60),
  note: z.string().trim().max(200),
});

/** Sellers (own showroom) and the master admin; the accountant only where `withAccountant` (recording payments). */
async function loadSale(id: string, withAccountant = false) {
  const user = await requireRole("SELLER", "MASTER_ADMIN", ...(withAccountant ? (["ACCOUNTANT"] as const) : []));
  const b = await db.booking.findUnique({
    where: { id: String(id) },
    include: { items: true, productionOrders: { select: { id: true, status: true } }, customer: { select: { name: true } } },
  });
  if (!b) return { error: "Sale not found." } as const;
  if (user.role === "SELLER" && b.branchId !== user.branchId) return { error: "This sale belongs to another branch." } as const;
  return { b, user } as const;
}

/** Records money received against a sale: part payment or the balance. Gives a receipt number. */
export async function recordPayment(bookingId: string, raw: unknown): Promise<{ ok: true; receiptNo: string; paymentId: string } | Fail> {
  const r = await loadSale(bookingId, true);
  if ("error" in r) return { ok: false, error: r.error ?? "Not allowed." };
  const { b, user } = r;
  if (b.status === "CANCELLED") return { ok: false, error: "This sale is cancelled." };
  const parsed = paymentInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the payment details." };
  const d = parsed.data;
  const amount = round2(d.amount);

  for (let attempt = 0; ; attempt++) {
    try {
      const pay = await db.$transaction(async (tx) => {
        // Only if the balance still covers it — guards against two people paying the same balance.
        const u = await tx.booking.updateMany({
          where: { id: b.id, status: { not: "CANCELLED" }, balanceDue: { gte: new Prisma.Decimal(amount) } },
          data: { advancePaid: { increment: new Prisma.Decimal(amount) }, balanceDue: { decrement: new Prisma.Decimal(amount) } },
        });
        if (u.count === 0) throw new SaleError("That's more than the balance due. Reload the page — a payment may have just been recorded.");
        return tx.payment.create({
          data: {
            receiptNo: await nextNo(tx, "RC"),
            bookingId: b.id,
            amount: new Prisma.Decimal(amount),
            method: d.method,
            reference: d.method === "CASH" ? null : d.reference || null,
            note: d.note || null,
            receivedById: user.id,
          },
        });
      });
      refresh();
      return { ok: true, receiptNo: pay.receiptNo, paymentId: pay.id };
    } catch (e) {
      if (e instanceof SaleError) return { ok: false, error: e.message };
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      console.error("Recording payment failed", e);
      return { ok: false, error: "Could not save the payment. Please try again." };
    }
  }
}

// ───────────────────────── Delivered / cancelled ─────────────────────────

type StatusResult = { ok: true } | Fail;

/** The customer has taken the goods. */
export async function markSaleDelivered(id: string): Promise<StatusResult> {
  const r = await loadSale(id);
  if ("error" in r) return { ok: false, error: r.error ?? "Not allowed." };
  const { b } = r;
  if (b.status === "IN_PRODUCTION") return { ok: false, error: "Some pieces are still being made. You can deliver once production finishes." };
  if (b.status !== "CONFIRMED" && b.status !== "READY_FOR_DELIVERY") return { ok: false, error: "This sale can't be marked delivered." };
  const moved = await db.booking.updateMany({
    where: { id: b.id, status: b.status },
    data: { status: "DELIVERED", handedOverAt: new Date() },
  });
  if (moved.count === 0) return { ok: false, error: "Someone else just updated this sale. Reload the page." };
  refresh();
  return { ok: true };
}

/**
 * Cancels a sale: pieces taken from stock go back, production is flagged. A seller can cancel only
 * while no money has been taken; after that the master admin does it and settles the refund.
 */
export async function cancelSale(id: string, reason: string): Promise<StatusResult> {
  const r = await loadSale(id);
  if ("error" in r) return { ok: false, error: r.error ?? "Not allowed." };
  const { b, user } = r;
  const note = String(reason ?? "").trim().slice(0, 300);
  if (note.length < 3) return { ok: false, error: "Write why the sale is cancelled." };
  if (b.status === "DELIVERED" || b.status === "CANCELLED") return { ok: false, error: "This sale can't be cancelled." };
  if (user.role === "SELLER" && toNumber(b.advancePaid) > 0) {
    return { ok: false, error: "Money has been received on this sale. Ask the master admin to cancel it and settle the refund." };
  }

  const moved = await db.$transaction(async (tx) => {
    const res = await tx.booking.updateMany({
      where: { id: b.id, status: b.status },
      data: { status: "CANCELLED", notes: [b.notes, `Cancelled: ${note}`].filter(Boolean).join("\n") },
    });
    if (res.count === 0) return false;

    for (const item of b.items) {
      if (item.fromStock <= 0 || !item.variantId) continue;
      const stock = await tx.stock.upsert({
        where: { variantId_branchId: { variantId: item.variantId, branchId: b.branchId } },
        update: { quantity: { increment: item.fromStock } },
        create: { productId: item.productId, variantId: item.variantId, branchId: b.branchId, quantity: item.fromStock },
      });
      await tx.stockMovement.create({
        data: {
          productId: item.productId, variantId: item.variantId, branchId: b.branchId, userId: user.id,
          quantityBefore: stock.quantity - item.fromStock, quantityAfter: stock.quantity, change: item.fromStock,
          reason: "OTHER", note: `Back in stock: sale ${b.bookingNo} cancelled`,
        },
      });
    }
    const open = b.productionOrders.filter((p) => p.status !== "COMPLETED").map((p) => p.id);
    if (open.length) {
      await tx.productionOrder.updateMany({ where: { id: { in: open } }, data: { status: "FLAGGED", flagReason: `Sale ${b.bookingNo} was cancelled` } });
      const staff = await tx.user.findMany({ where: { status: "ACTIVE", role: { in: ["PRODUCTION", "MASTER_ADMIN"] } }, select: { id: true, role: true } });
      await tx.notification.createMany({
        data: staff.map((u) => ({
          userId: u.id,
          title: `Sale ${b.bookingNo} cancelled`,
          body: `Stop work on its production order${open.length > 1 ? "s" : ""}. ${note}`,
          link: u.role === "PRODUCTION" ? "/production" : `/admin/sales/${b.id}`,
        })),
      });
    }
    return true;
  });
  if (!moved) return { ok: false, error: "Someone else just updated this sale. Reload the page." };
  refresh();
  return { ok: true };
}
