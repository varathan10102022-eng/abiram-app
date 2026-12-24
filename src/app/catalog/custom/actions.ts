"use server";

import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { nextNo } from "@/lib/doc-numbers";
import { formatDate, toNumber } from "@/lib/format";
import { notifyRoles } from "@/lib/custom-orders";

type Result = { ok: true } | { ok: false; error: string };

/** Already answered by someone else, or changed by the seller. */
class Moved extends Error {}

const QUOTE_VALID_DAYS = 90; // the piece is being made, so the quotation shouldn't lapse meanwhile

/**
 * Catalog admin's approval, the last one. In one go it makes: a private product (ARCHIVED, so no store,
 * stock or catalogue screen lists it), the customer's quotation at the agreed price, and the production
 * order, which starts straight away. The invoice made later uses that same production order.
 */
export async function approveCustomOrder(orderId: string, rawName: string): Promise<Result> {
  const user = await requireRole("CATALOG_ADMIN", "MASTER_ADMIN");
  const name = String(rawName ?? "").trim().slice(0, 120);
  if (name.length < 3) return { ok: false, error: "Enter the product name." };

  for (let attempt = 0; ; attempt++) {
    try {
      await db.$transaction(
        async (tx) => {
          const moved = await tx.customOrder.updateMany({
            where: { id: String(orderId), status: "CATALOG_REVIEW" },
            data: { status: "APPROVED", name, catalogBy: user.name, catalogAt: new Date() },
          });
          if (moved.count === 0) throw new Moved();
          const o = await tx.customOrder.findUniqueOrThrow({
            where: { id: String(orderId) },
            include: { photos: { where: { kind: "REFERENCE" }, orderBy: { sortOrder: "asc" } }, branch: { select: { name: true } } },
          });
          const days = o.productionDays ?? 1;
          const target = new Date(Date.now() + days * 86_400_000);

          const product = await tx.product.create({
            data: {
              sku: o.orderNo,
              name,
              categoryId: o.categoryId,
              size: o.size,
              description: o.notes,
              mrp: o.price,
              sellingPrice: o.price,
              status: "ARCHIVED",
              madeByUs: true,
              productionDays: days,
              variants: { create: { sku: `${o.orderNo}-1`, colorName: "Standard" } },
              images: { create: o.photos.map((p, i) => ({ url: p.url, kind: "CATALOG" as const, isPrimary: i === 0, sortOrder: i })) },
            },
            include: { variants: { select: { id: true, sku: true } } },
          });
          const variant = product.variants[0];

          const customer = await tx.customer.upsert({
            where: { mobile: o.customerMobile },
            update: { name: o.customerName, ...(o.customerAddress ? { address: o.customerAddress } : {}) },
            create: { name: o.customerName, mobile: o.customerMobile, address: o.customerAddress },
          });
          const quotation = await tx.quotation.create({
            data: {
              serialNo: await nextNo(tx, "QT"),
              customerId: customer.id,
              sellerId: o.sellerId,
              branchId: o.branchId,
              validUntil: new Date(Date.now() + QUOTE_VALID_DAYS * 86_400_000),
              status: "SENT",
              totalAmount: new Prisma.Decimal(Math.round(toNumber(o.price) * o.quantity * 100) / 100),
              notes: `Custom order ${o.orderNo}`,
              customerName: o.customerName,
              customerMobile: o.customerMobile,
              customerAddress: o.customerAddress,
              items: {
                create: {
                  productId: product.id,
                  variantId: variant.id,
                  quantity: o.quantity,
                  mrp: o.price,
                  offerPrice: o.price,
                  originalPrice: o.price,
                  productName: name,
                  variantLabel: "",
                  sku: o.orderNo,
                  toProduction: o.quantity,
                  makeCheck: "YES",
                  makeAskedAt: o.createdAt,
                  makeAnsweredAt: o.productionAt,
                  makeAnsweredBy: o.productionBy,
                  makeDays: days,
                  makeNote: o.productionNote,
                },
              },
            },
          });
          const order = await tx.productionOrder.create({
            data: {
              orderNo: await nextNo(tx, "PO"),
              quotationId: quotation.id,
              productId: product.id,
              variantId: variant.id,
              quantity: o.quantity,
              specs: [`Custom order ${o.orderNo} · ${o.size}`, o.notes, "Make to the signed measurement sheet."].filter(Boolean).join("\n"),
              targetDate: target,
              status: "ACCEPTED", // production already said yes
              assignedToId: o.productionById,
            },
          });
          await tx.customOrder.update({ where: { id: o.id }, data: { productId: product.id, quotationId: quotation.id } });

          const body = `${name} × ${o.quantity} · ${o.branch.name} · ready by ${formatDate(target)}`;
          await tx.notification.create({
            data: {
              userId: o.sellerId,
              title: `✓ Custom order ${o.orderNo} is approved`,
              body: `${body} · take the advance and make the invoice`,
              link: `/seller/custom-orders/${o.id}`,
            },
          });
          await notifyRoles(tx, ["PRODUCTION", "MASTER_ADMIN"], user.id, { title: `Start making ${order.orderNo} (custom order)`, body, link: `/production/${order.id}` });
        },
        { timeout: 20_000 },
      );
      refresh();
      return { ok: true };
    } catch (e) {
      if (e instanceof Moved) return { ok: false, error: "This order was already answered or changed. Reload the page." };
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      console.error("Approving custom order failed", e);
      return { ok: false, error: "Could not approve the order. Please try again." };
    }
  }
}

/** Catalog admin: back to the seller with what to correct. */
export async function returnCustomOrder(orderId: string, rawReason: string): Promise<Result> {
  const user = await requireRole("CATALOG_ADMIN", "MASTER_ADMIN");
  const reason = String(rawReason ?? "").trim().slice(0, 300);
  if (reason.length < 3) return { ok: false, error: "Write what the seller should correct." };
  const done = await db.$transaction(async (tx) => {
    const moved = await tx.customOrder.updateMany({
      where: { id: String(orderId), status: "CATALOG_REVIEW" },
      data: { status: "RETURNED", returnedBy: user.name, returnReason: reason },
    });
    if (moved.count === 0) return false;
    const o = await tx.customOrder.findUniqueOrThrow({ where: { id: String(orderId) } });
    await tx.notification.create({
      data: { userId: o.sellerId, title: `${o.orderNo} was sent back by the catalog admin`, body: `${o.name} · ${reason}`, link: `/seller/custom-orders/${o.id}` },
    });
    return true;
  });
  if (!done) return { ok: false, error: "This order was already answered or changed. Reload the page." };
  refresh();
  return { ok: true };
}
