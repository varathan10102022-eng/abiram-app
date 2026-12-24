"use server";

import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isValidMobile } from "@/lib/roles";
import { getCartItems, type CartItemView } from "@/lib/shop";

/** Current names, prices and photos for the cart in the visitor's browser. */
export async function loadCart(variantIds: string[]): Promise<CartItemView[]> {
  if (!Array.isArray(variantIds)) return [];
  return getCartItems(variantIds.map(String));
}

const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, { error: `Enter your ${label}.` }).max(max, { error: `${label} is too long.` });

const checkoutInput = z.object({
  name: text(2, 80, "name"),
  mobile: z
    .string()
    .trim()
    .transform((s) => s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""))
    .refine(isValidMobile, { error: "Enter a 10-digit mobile number." }),
  address: text(5, 300, "address"),
  city: text(2, 60, "town / city"),
  pincode: z
    .string()
    .trim()
    .refine((s) => s === "" || /^\d{6}$/.test(s), { error: "PIN code is 6 digits." }),
  branchId: z.string().min(1, { error: "Choose the showroom nearest to you." }),
  notes: z.string().trim().max(500, { error: "Keep the note under 500 characters." }),
  website: z.string().max(0), // honeypot: real people leave this hidden field empty
  items: z
    .array(z.object({ variantId: z.string().min(1), qty: z.number().int().min(1).max(20) }))
    .min(1, { error: "Your cart is empty." })
    .max(50),
});

export type CheckoutResult =
  | { ok: true; orderId: string }
  | { ok: false; error: string; fields?: Record<string, string>; changed?: boolean };

export async function placeOrder(raw: unknown): Promise<CheckoutResult> {
  const parsed = checkoutInput.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "_form");
      fields[key] ??= issue.message;
    }
    if (fields.website) return { ok: false, error: "Could not place the order." };
    return { ok: false, error: fields.items ?? "Please check the highlighted fields.", fields };
  }
  const d = parsed.data;

  const branch = await db.branch.findUnique({ where: { id: d.branchId }, select: { id: true, name: true } });
  if (!branch) return { ok: false, error: "Choose the showroom nearest to you.", fields: { branchId: "Choose a showroom." } };

  // Prices come from the database, never from the browser.
  const qtyOf = new Map<string, number>();
  for (const i of d.items) qtyOf.set(i.variantId, Math.min(20, (qtyOf.get(i.variantId) ?? 0) + i.qty));
  const current = await getCartItems([...qtyOf.keys()]);
  if (current.length !== qtyOf.size) {
    return { ok: false, changed: true, error: "Some items are no longer available and were removed. Please check your cart." };
  }
  // Bought-in products can't be made to order: no more than what the showrooms have.
  const short = current.find((c) => c.stockOnly && (qtyOf.get(c.variantId) ?? 0) > c.inStock);
  if (short) {
    return {
      ok: false,
      changed: true,
      error: `Only ${short.inStock} ${short.name}${short.label ? ` (${short.label})` : ""} left. Please lower the quantity in your cart.`,
    };
  }
  const total = current.reduce((sum, c) => sum + c.price * (qtyOf.get(c.variantId) ?? 0), 0);

  for (let attempt = 0; ; attempt++) {
    try {
      const order = await db.$transaction(async (tx) => {
        const existing = await tx.customer.findUnique({ where: { mobile: d.mobile } });
        const customer = existing
          ? await tx.customer.update({
              where: { id: existing.id },
              // Keep what staff already know; fill in what's missing.
              data: { address: existing.address ?? d.address, city: existing.city ?? d.city },
            })
          : await tx.customer.create({ data: { name: d.name, mobile: d.mobile, address: d.address, city: d.city } });

        const orderNo = await nextOrderNo(tx);

        // Take what the chosen showroom has in stock now; the rest is made to order.
        const fromStock = new Map<string, number>();
        for (const c of current) {
          const want = qtyOf.get(c.variantId)!;
          const stock = await tx.stock.findUnique({ where: { variantId_branchId: { variantId: c.variantId, branchId: branch.id } } });
          const take = Math.min(want, stock?.quantity ?? 0);
          if (!stock || take <= 0) continue;
          // Only if nobody changed it meanwhile — otherwise the order is retried.
          const updated = await tx.stock.updateMany({
            where: { id: stock.id, quantity: stock.quantity },
            data: { quantity: { decrement: take } },
          });
          if (updated.count === 0) throw new StockRace();
          await tx.stockMovement.create({
            data: {
              productId: c.productId,
              variantId: c.variantId,
              branchId: branch.id,
              userId: null,
              quantityBefore: stock.quantity,
              quantityAfter: stock.quantity - take,
              change: -take,
              reason: "SOLD",
              note: `Website order ${orderNo} (${d.name})`,
            },
          });
          fromStock.set(c.variantId, take);
        }

        const created = await tx.webOrder.create({
          data: {
            orderNo,
            customerId: customer.id,
            branchId: branch.id,
            name: d.name,
            mobile: d.mobile,
            address: d.address,
            city: d.city,
            pincode: d.pincode || null,
            notes: d.notes || null,
            totalAmount: new Prisma.Decimal(total),
            items: {
              create: current.map((c) => ({
                productId: c.productId,
                variantId: c.variantId,
                productName: c.name,
                variantLabel: c.label,
                sku: c.sku,
                quantity: qtyOf.get(c.variantId)!,
                unitPrice: new Prisma.Decimal(c.price),
                fromStock: fromStock.get(c.variantId) ?? 0,
              })),
            },
          },
        });

        const staff = await tx.user.findMany({
          where: { status: "ACTIVE", OR: [{ role: "MASTER_ADMIN" }, { role: "SELLER", branchId: branch.id }] },
          select: { id: true, role: true },
        });
        if (staff.length) {
          await tx.notification.createMany({
            data: staff.map((u) => ({
              userId: u.id,
              title: `New website order ${created.orderNo}`,
              body: `${d.name} · ${d.mobile} · ${branch.name} · ₹${total.toLocaleString("en-IN")}${
                [...fromStock.values()].some((n) => n > 0) ? " · taken from stock" : ""
              }`,
              link: u.role === "MASTER_ADMIN" ? `/admin/orders/${created.id}` : `/seller/orders/${created.id}`,
            })),
          });
        }
        return created;
      });
      return { ok: true, orderId: order.id };
    } catch (e) {
      // Two orders took the same number, or the same last piece, at the same moment — try again.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      if (e instanceof StockRace && attempt < 4) continue;
      console.error("Placing website order failed", e);
      return { ok: false, error: "Could not place the order. Please try again." };
    }
  }
}

class StockRace extends Error {}

async function nextOrderNo(tx: Prisma.TransactionClient) {
  const year = new Date().getFullYear();
  const prefix = `WO-${year}-`;
  const last = await tx.webOrder.findFirst({ where: { orderNo: { startsWith: prefix } }, orderBy: { orderNo: "desc" }, select: { orderNo: true } });
  const n = last ? parseInt(last.orderNo.slice(prefix.length), 10) + 1 : 1;
  return `${prefix}${String(n).padStart(5, "0")}`;
}

/** Saves a signed-in customer's cart to their account. Lines for products no longer sold are skipped. */
export async function saveCart(lines: { variantId: string; qty: number }[]): Promise<void> {
  const user = await getCurrentUser();
  if (user?.role !== "CUSTOMER" || !Array.isArray(lines)) return;
  const clean = new Map<string, number>();
  for (const l of lines.slice(0, 50)) {
    if (typeof l?.variantId === "string" && Number.isInteger(l.qty) && l.qty > 0) clean.set(l.variantId, Math.min(l.qty, 20));
  }
  const existing = await db.productVariant.findMany({ where: { id: { in: [...clean.keys()] } }, select: { id: true } });
  await db.$transaction([
    db.cartItem.deleteMany({ where: { userId: user.id } }),
    db.cartItem.createMany({ data: existing.map((v) => ({ userId: user.id, variantId: v.id, qty: clean.get(v.id)! })) }),
  ]);
}
