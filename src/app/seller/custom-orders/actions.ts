"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { nextNo } from "@/lib/doc-numbers";
import { fieldErrors } from "@/lib/product-input";
import { customOrderInput } from "@/lib/custom-order-input";
import { notifyRoles } from "@/lib/custom-orders";

export type SaveCustomOrderResult = { errors: Record<string, string> };

/**
 * Seller: a new custom order (orderId = null), or one that was sent back and is now corrected.
 * Either way it goes to the production in-charge first.
 */
export async function saveCustomOrder(orderId: string | null, raw: unknown): Promise<SaveCustomOrderResult> {
  const user = await requireRole("SELLER");
  if (!user.branchId) return { errors: { _form: "Your account has no showroom set. Ask the master admin to set one on the Staff page." } };
  const branchId = user.branchId;
  const parsed = customOrderInput.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const d = parsed.data;

  const editing = orderId === null ? null : await db.customOrder.findUnique({ where: { id: String(orderId) }, select: { id: true, branchId: true, status: true } });
  if (orderId !== null) {
    if (!editing || editing.branchId !== branchId) return { errors: { _form: "Custom order not found." } };
    if (editing.status !== "RETURNED") return { errors: { _form: "This order can't be changed any more. Reload the page." } };
  }

  const [category, customer] = await Promise.all([
    db.category.findUnique({ where: { id: d.categoryId }, select: { name: true } }),
    db.customer.findUnique({ where: { mobile: d.customerMobile }, select: { isRestricted: true } }),
  ]);
  if (!category) return { errors: { categoryId: "Choose the product category." } };
  if (customer?.isRestricted) return { errors: { _form: "This customer is restricted. Ask the master admin before selling." } };

  // Photos must be this seller's own new uploads, or ones already on this order.
  const ids = [...d.references, ...d.measurements];
  if (new Set(ids).size !== ids.length) return { errors: { _form: "The same photo is used twice. Please upload each photo once." } };
  const uploads = await db.mediaUpload.findMany({
    where: {
      id: { in: ids },
      productImage: null,
      OR: [{ userId: user.id, customOrderPhoto: null }, ...(editing ? [{ customOrderPhoto: { orderId: editing.id } }] : [])],
    },
    select: { id: true, path: true },
  });
  if (uploads.length !== ids.length) return { errors: { _form: "Some photos are missing or expired. Please upload them again." } };
  const pathOf = new Map(uploads.map((u) => [u.id, u.path]));
  const photo = (kind: "REFERENCE" | "MEASUREMENT") => (uploadId: string, i: number) => ({ uploadId, url: `/media/${pathOf.get(uploadId)}`, kind, sortOrder: i });
  const photos = [...d.references.map(photo("REFERENCE")), ...d.measurements.map(photo("MEASUREMENT"))];

  const data = {
    customerName: d.customerName,
    customerMobile: d.customerMobile,
    customerAddress: d.customerAddress || null,
    categoryId: d.categoryId,
    size: d.size,
    name: `Custom ${category.name} – ${d.size}`,
    quantity: d.quantity,
    price: new Prisma.Decimal(d.price),
    notes: d.notes || null,
    status: "PRODUCTION_REVIEW" as const,
  };

  let id = "";
  for (let attempt = 0; id === ""; attempt++) {
    try {
      id = await db.$transaction(async (tx) => {
        let saved: { id: string; orderNo: string };
        if (editing) {
          // A correction starts again from the first approval.
          const moved = await tx.customOrder.updateMany({
            where: { id: editing.id, status: "RETURNED" },
            data: { ...data, productionBy: null, productionById: null, productionAt: null, productionDays: null, productionNote: null, returnedBy: null, returnReason: null },
          });
          if (moved.count === 0) throw new Error("changed");
          await tx.customOrderPhoto.deleteMany({ where: { orderId: editing.id } });
          await tx.customOrderPhoto.createMany({ data: photos.map((p) => ({ ...p, orderId: editing.id })) });
          saved = await tx.customOrder.findUniqueOrThrow({ where: { id: editing.id }, select: { id: true, orderNo: true } });
        } else {
          saved = await tx.customOrder.create({
            data: { ...data, orderNo: await nextNo(tx, "CO"), branchId, sellerId: user.id, photos: { create: photos } },
            select: { id: true, orderNo: true },
          });
        }
        await notifyRoles(tx, ["PRODUCTION", "MASTER_ADMIN"], user.id, {
          title: `Custom order ${saved.orderNo}: can we make it?`,
          body: `${data.name} × ${d.quantity} · ${user.branchName ?? ""} · ${d.customerName}`,
          link: `/production/custom/${saved.id}`,
        });
        return saved.id;
      });
    } catch (e) {
      // Another seller took the same number at the same moment — try the next one.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      console.error("Saving custom order failed", e);
      return { errors: { _form: "Could not save the order. Please try again." } };
    }
  }
  redirect(`/seller/custom-orders/${id}?sent=1`);
}

/** Seller: the customer dropped it before it was approved. */
export async function cancelCustomOrder(orderId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireRole("SELLER");
  const res = await db.customOrder.updateMany({
    where: { id: String(orderId), branchId: user.branchId ?? "", status: { in: ["PRODUCTION_REVIEW", "CATALOG_REVIEW", "RETURNED"] } },
    data: { status: "CANCELLED" },
  });
  if (res.count === 0) return { ok: false, error: "This order can't be cancelled here any more. Reload the page." };
  refresh();
  return { ok: true };
}
