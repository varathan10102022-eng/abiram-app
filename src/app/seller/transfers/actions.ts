"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { variantLabel } from "@/lib/variants";

export type ChallanActionResult = { ok: true } | { ok: false; error: string };

class StockShortError extends Error {}

const createInput = z.object({
  toBranchId: z.string().min(1, { error: "Choose the branch to send to." }),
  purpose: z.enum(["SOLD_AT_BRANCH", "STOCK_TRANSFER"]),
  vehicleNo: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase().replace(/\s+/g, " "))
    .pipe(z.string().min(4, { error: "Enter the vehicle number." }).max(20)),
  driverName: z.string().trim().min(2, { error: "Enter the driver's name." }).max(60),
  driverPhone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, "").slice(-10))
    .refine((v) => v === "" || /^[6-9]\d{9}$/.test(v), { error: "Enter a valid 10-digit mobile number." })
    .optional(),
  driverDetails: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(300).optional(),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.number().int().min(1, { error: "Quantity must be at least 1." }).max(10_000),
        unitPrice: z.number().min(0, { error: "Price can't be negative." }).max(10_000_000),
      }),
    )
    .min(1, { error: "Add at least one product." })
    .max(100),
});

/** Creates a delivery challan: items leave the sender's stock now and are in transit. */
export async function createChallan(raw: unknown): Promise<ChallanActionResult> {
  const user = await requireRole("SELLER");
  if (!user.branchId) return { ok: false, error: "Your account has no branch assigned." };
  const fromBranchId = user.branchId;

  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const d = parsed.data;
  if (d.toBranchId === fromBranchId) return { ok: false, error: "Choose a different branch to send to." };
  if (new Set(d.items.map((i) => i.variantId)).size !== d.items.length) {
    return { ok: false, error: "The same product colour is listed twice. Combine them into one line." };
  }
  const toBranch = await db.branch.findUnique({ where: { id: d.toBranchId } });
  if (!toBranch) return { ok: false, error: "Choose the branch to send to." };

  const variants = await db.productVariant.findMany({
    where: { id: { in: d.items.map((i) => i.variantId) }, product: { status: "PUBLISHED" } },
    include: { product: { select: { id: true, name: true } } },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  if (byId.size !== d.items.length) return { ok: false, error: "Some products are no longer in the catalog. Reload the page." };

  let challanId = "";
  try {
    for (let attempt = 0; attempt < 5 && !challanId; attempt++) {
      try {
        challanId = await db.$transaction(async (tx) => {
          const challan = await tx.deliveryChallan.create({
            data: {
              challanNo: await nextChallanNo(tx),
              fromBranchId,
              toBranchId: d.toBranchId,
              purpose: d.purpose,
              vehicleNo: d.vehicleNo,
              driverName: d.driverName,
              driverPhone: d.driverPhone || null,
              driverDetails: d.driverDetails || null,
              notes: d.notes || null,
              createdById: user.id,
              items: {
                create: d.items.map((item, i) => {
                  const v = byId.get(item.variantId)!;
                  return {
                    productId: v.product.id,
                    variantId: v.id,
                    productName: v.product.name,
                    colorName: variantLabel(v), // snapshot includes the size
                    sku: v.sku,
                    quantity: item.quantity,
                    unitPrice: new Prisma.Decimal(item.unitPrice),
                    sortOrder: i,
                  };
                }),
              },
            },
          });

          for (const item of d.items) {
            const v = byId.get(item.variantId)!;
            const current = await tx.stock.findUnique({ where: { variantId_branchId: { variantId: v.id, branchId: fromBranchId } } });
            // Conditional decrement: fails if someone else took the stock meanwhile.
            const res = await tx.stock.updateMany({
              where: { variantId: v.id, branchId: fromBranchId, quantity: { gte: item.quantity } },
              data: { quantity: { decrement: item.quantity } },
            });
            if (res.count !== 1) {
              throw new StockShortError(`${v.sku}: only ${current?.quantity ?? 0} in stock, can't send ${item.quantity}.`);
            }
            await tx.stockMovement.create({
              data: {
                productId: v.product.id,
                variantId: v.id,
                branchId: fromBranchId,
                userId: user.id,
                quantityBefore: current!.quantity,
                quantityAfter: current!.quantity - item.quantity,
                change: -item.quantity,
                reason: "TRANSFER_OUT",
                note: `${challan.challanNo} to ${toBranch.name}`,
                challanId: challan.id,
              },
            });
          }

          const receivers = await tx.user.findMany({
            where: { branchId: d.toBranchId, role: "SELLER", status: "ACTIVE" },
            select: { id: true },
          });
          if (receivers.length) {
            await tx.notification.createMany({
              data: receivers.map((r) => ({
                userId: r.id,
                title: `Incoming delivery ${challan.challanNo}`,
                body: `${d.items.reduce((a, i) => a + i.quantity, 0)} piece(s) from ${user.branchName} · vehicle ${d.vehicleNo}`,
                link: `/seller/transfers/${challan.id}`,
              })),
            });
          }
          return challan.id;
        });
      } catch (e) {
        // Two challans numbered at the same moment — try the next number.
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
        throw e;
      }
    }
  } catch (e) {
    if (e instanceof StockShortError) return { ok: false, error: e.message };
    console.error("Creating delivery challan failed", e);
    return { ok: false, error: "Could not create the challan. Please try again." };
  }

  redirect(`/seller/transfers/${challanId}?created=1`);
}

/** Receiving branch confirms arrival: items are added to their stock. */
export async function receiveChallan(challanId: string): Promise<ChallanActionResult> {
  const user = await requireRole("SELLER");
  const challan = await db.deliveryChallan.findUnique({ where: { id: challanId }, include: { items: true } });
  if (!challan) return { ok: false, error: "Challan not found." };
  if (challan.toBranchId !== user.branchId) return { ok: false, error: "Only the receiving branch can mark this as received." };
  if (challan.status !== "IN_TRANSIT") return { ok: false, error: "This challan was already received." };

  try {
    await db.$transaction(async (tx) => {
      // Guard against two people pressing "received" at once.
      const claimed = await tx.deliveryChallan.updateMany({
        where: { id: challan.id, status: "IN_TRANSIT" },
        data: { status: "RECEIVED", receivedById: user.id, receivedAt: new Date() },
      });
      if (claimed.count !== 1) throw new StockShortError("This challan was already received.");

      for (const item of challan.items) {
        const current = await tx.stock.findUnique({
          where: { variantId_branchId: { variantId: item.variantId, branchId: challan.toBranchId } },
        });
        const before = current?.quantity ?? 0;
        await tx.stock.upsert({
          where: { variantId_branchId: { variantId: item.variantId, branchId: challan.toBranchId } },
          update: { quantity: { increment: item.quantity } },
          create: { productId: item.productId, variantId: item.variantId, branchId: challan.toBranchId, quantity: item.quantity },
        });
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            variantId: item.variantId,
            branchId: challan.toBranchId,
            userId: user.id,
            quantityBefore: before,
            quantityAfter: before + item.quantity,
            change: item.quantity,
            reason: "TRANSFER_IN",
            note: `${challan.challanNo} received`,
            challanId: challan.id,
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: challan.createdById,
          title: `${challan.challanNo} received`,
          body: `Received by ${user.name}${user.branchName ? ` (${user.branchName})` : ""}.`,
          link: `/seller/transfers/${challan.id}`,
        },
      });
    });
  } catch (e) {
    if (e instanceof StockShortError) return { ok: false, error: e.message };
    console.error("Receiving challan failed", e);
    return { ok: false, error: "Could not mark as received. Please try again." };
  }

  refresh();
  return { ok: true };
}

const priceInput = z
  .array(z.object({ itemId: z.string().min(1), unitPrice: z.number().min(0).max(10_000_000) }))
  .min(1)
  .max(100);

/** After generation only the prices may change (document only — not stock or product prices). */
export async function updateChallanPrices(challanId: string, raw: unknown): Promise<ChallanActionResult> {
  const user = await requireRole("SELLER", "MASTER_ADMIN");
  const challan = await db.deliveryChallan.findUnique({ where: { id: challanId }, include: { items: { select: { id: true } } } });
  if (!challan) return { ok: false, error: "Challan not found." };
  if (user.role === "SELLER" && challan.fromBranchId !== user.branchId) {
    return { ok: false, error: "Only the sending branch can change prices." };
  }

  const parsed = priceInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Enter valid prices (0 or more)." };
  const own = new Set(challan.items.map((i) => i.id));
  if (parsed.data.some((p) => !own.has(p.itemId))) return { ok: false, error: "Item list is out of date. Reload the page." };

  await db.$transaction(
    parsed.data.map((p) =>
      db.deliveryChallanItem.update({ where: { id: p.itemId }, data: { unitPrice: new Prisma.Decimal(p.unitPrice) } }),
    ),
  );
  await db.deliveryChallan.update({ where: { id: challanId }, data: { updatedAt: new Date() } });
  refresh();
  return { ok: true };
}

/** DC-2026-00001 style, numbered per calendar year. */
async function nextChallanNo(tx: Prisma.TransactionClient) {
  const prefix = `DC-${new Date().getFullYear()}-`;
  const last = await tx.deliveryChallan.findFirst({
    where: { challanNo: { startsWith: prefix } },
    orderBy: { challanNo: "desc" },
    select: { challanNo: true },
  });
  const n = last ? parseInt(last.challanNo.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(n + 1).padStart(5, "0")}`;
}
