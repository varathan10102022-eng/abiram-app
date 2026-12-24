import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { toNumber } from "./format";

/** One custom order with everything the seller, production and catalog screens show. */
export async function getCustomOrder(id: string) {
  const o = await db.customOrder.findUnique({
    where: { id: String(id) },
    include: {
      branch: { select: { name: true } },
      seller: { select: { name: true, mobile: true } },
      category: { select: { name: true } },
      photos: { orderBy: { sortOrder: "asc" }, select: { id: true, uploadId: true, url: true, kind: true } },
      quotation: {
        select: {
          id: true, serialNo: true, status: true,
          booking: { select: { id: true, invoiceNo: true, bookingNo: true } },
          productionOrders: { orderBy: { createdAt: "asc" }, select: { id: true, orderNo: true, status: true, progress: true, targetDate: true, flagReason: true } },
        },
      },
    },
  });
  if (!o) return null;
  return {
    ...o,
    price: toNumber(o.price),
    category: o.category.name,
    references: o.photos.filter((p) => p.kind === "REFERENCE"),
    measurements: o.photos.filter((p) => p.kind === "MEASUREMENT"),
    production: o.quotation?.productionOrders[0] ?? null,
  };
}
export type CustomOrderView = NonNullable<Awaited<ReturnType<typeof getCustomOrder>>>;

export async function listCustomOrders(where: Prisma.CustomOrderWhereInput, opts: { take?: number; oldestFirst?: boolean } = {}) {
  const rows = await db.customOrder.findMany({
    where,
    orderBy: { createdAt: opts.oldestFirst ? "asc" : "desc" },
    take: opts.take ?? 100,
    select: {
      id: true, orderNo: true, name: true, size: true, quantity: true, price: true, status: true, customerName: true, returnReason: true, createdAt: true,
      branch: { select: { name: true } },
      category: { select: { name: true } },
      photos: { where: { kind: "REFERENCE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
      quotation: { select: { productionOrders: { orderBy: { createdAt: "asc" }, take: 1, select: { status: true, progress: true } } } },
    },
  });
  return rows.map((o) => ({
    ...o,
    price: toNumber(o.price),
    branch: o.branch.name,
    category: o.category.name,
    imageUrl: o.photos[0]?.url ?? null,
    making: o.quotation?.productionOrders[0] ?? null,
  }));
}
export type CustomOrderRow = Awaited<ReturnType<typeof listCustomOrders>>[number];

/** Categories with the sizes a seller can pick for each. */
export async function getCustomCategories() {
  return db.category.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true, subcategories: { orderBy: { sortOrder: "asc" }, select: { name: true } } },
  });
}

type Tx = Prisma.TransactionClient;

/** Tells every active person with these roles (except the one acting) about a custom order. */
export async function notifyRoles(
  tx: Tx,
  roles: ("PRODUCTION" | "CATALOG_ADMIN" | "MASTER_ADMIN")[],
  exceptUserId: string,
  note: { title: string; body: string; link: string },
) {
  const people = await tx.user.findMany({ where: { status: "ACTIVE", role: { in: roles }, id: { not: exceptUserId } }, select: { id: true } });
  if (people.length) await tx.notification.createMany({ data: people.map((u) => ({ userId: u.id, ...note })) });
}
