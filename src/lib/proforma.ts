import "server-only";
import { db } from "./db";
import { canBeMade, piecesMade, splitNotes } from "./make-check";
import { toNumber } from "./format";
import { variantLabel } from "./variants";

export type CatalogOption = {
  variantId: string;
  productId: string;
  name: string;
  label: string; // colour / size, "" when the product has one option
  sku: string;
  category: string;
  imageUrl: string | null;
  mrp: number;
  sellingPrice: number;
  minPrice: number | null; // floor set by the master admin
  stockHere: number; // at the seller's branch
  stockElsewhere: number;
};

/** Everything a seller can quote: published products, one row per colour / size, with live stock. */
export async function getProformaCatalog(branchId: string): Promise<CatalogOption[]> {
  const variants = await db.productVariant.findMany({
    where: { product: { status: "PUBLISHED" } },
    include: {
      stock: { select: { branchId: true, quantity: true } },
      images: { where: { kind: "CATALOG" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
      product: {
        select: {
          id: true, name: true, mrp: true, sellingPrice: true, minSellingPrice: true,
          category: { select: { name: true } },
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
          _count: { select: { variants: true } },
        },
      },
    },
    orderBy: [{ product: { category: { sortOrder: "asc" } } }, { product: { name: "asc" } }, { sortOrder: "asc" }],
  });
  return variants.map((v) => {
    const here = v.stock.find((s) => s.branchId === branchId)?.quantity ?? 0;
    const all = v.stock.reduce((n, s) => n + s.quantity, 0);
    const p = v.product;
    return {
      variantId: v.id,
      productId: p.id,
      name: p.name,
      label: p._count.variants > 1 || v.sizeLabel || v.colorName !== "Standard" ? variantLabel(v) : "",
      sku: v.sku,
      category: p.category.name,
      imageUrl: v.images[0]?.url ?? p.images[0]?.url ?? null,
      mrp: toNumber(v.mrp ?? p.mrp),
      sellingPrice: toNumber(v.sellingPrice ?? p.sellingPrice),
      minPrice: p.minSellingPrice === null ? null : toNumber(p.minSellingPrice),
      stockHere: here,
      stockElsewhere: all - here,
    };
  });
}

export async function getProforma(id: string) {
  const q = await db.quotation.findUnique({
    where: { id },
    include: {
      branch: { select: { id: true, name: true, address: true, phone: true } },
      seller: { select: { name: true, mobile: true } },
      customer: { select: { name: true, mobile: true, address: true, city: true } },
      items: {
        orderBy: { sortOrder: "asc" },
        include: {
          product: {
            select: {
              name: true,
              minSellingPrice: true,
              madeByUs: true,
              productionDays: true,
              images: { where: { isPrimary: true }, take: 1, select: { url: true } },
            },
          },
          variant: {
            select: {
              sku: true,
              colorName: true,
              sizeLabel: true,
              stock: { select: { branchId: true, quantity: true } },
              images: { where: { kind: "CATALOG" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
            },
          },
        },
      },
      booking: { select: { id: true, invoiceNo: true } },
      productionOrders: {
        orderBy: { orderNo: "asc" },
        select: { id: true, orderNo: true, status: true, quantity: true, targetDate: true, variantId: true, product: { select: { name: true } } },
      },
      customOrder: { select: { id: true, orderNo: true } },
    },
  });
  if (!q) return null;
  const items = q.items.map((i) => ({
    id: i.id,
    productId: i.productId,
    imageUrl: i.variant?.images[0]?.url ?? i.product.images[0]?.url ?? null,
    name: i.productName ?? i.product.name,
    label: i.variantLabel ?? (i.variant ? variantLabel(i.variant) : ""),
    sku: i.sku ?? i.variant?.sku ?? "",
    qty: i.quantity,
    mrp: toNumber(i.mrp),
    price: toNumber(i.offerPrice),
    originalPrice: i.originalPrice === null ? toNumber(i.offerPrice) : toNumber(i.originalPrice),
    stockNow: i.variant?.stock.find((st) => st.branchId === q.branch.id)?.quantity ?? 0,
    minPrice: i.product.minSellingPrice === null ? null : toNumber(i.product.minSellingPrice),
    /** Pieces already made in the factory for this quotation. */
    made: piecesMade(q.productionOrders, i.variantId),
    fromStock: i.fromStock,
    toProduction: i.toProduction,
    madeByUs: i.product.madeByUs,
    /** Production can be asked to make it. */
    makeable: canBeMade(i.product.madeByUs, i.variant?.stock ?? [], i.makeCheck),
    productionDays: i.product.productionDays,
    makeCheck: i.makeCheck,
    makeDays: i.makeDays,
    makeNote: i.makeNote,
    makeAnsweredBy: i.makeAnsweredBy,
  }));
  return {
    id: q.id,
    serialNo: q.serialNo,
    status: q.status,
    createdAt: q.createdAt.toISOString(),
    validUntil: q.validUntil.toISOString(),
    pricesEditedAt: q.pricesEditedAt?.toISOString() ?? null,
    notes: splitNotes(q.notes).own,
    /** "Not in stock, production time after your confirmation" — null when it was in stock. */
    stockNote: splitNotes(q.notes).stock,
    branch: q.branch,
    seller: q.seller,
    customer: {
      name: q.customerName ?? q.customer.name,
      mobile: q.customerMobile ?? q.customer.mobile,
      address: q.customerAddress ?? [q.customer.address, q.customer.city].filter(Boolean).join(", "),
    },
    items,
    invoice: q.booking ? { id: q.booking.id, invoiceNo: q.booking.invoiceNo ?? "" } : null,
    total: toNumber(q.totalAmount),
    customOrder: q.customOrder,
    productionOrders: q.productionOrders.map((p) => ({
      id: p.id, orderNo: p.orderNo, status: p.status, quantity: p.quantity, name: p.product.name, targetDate: p.targetDate.toISOString(),
    })),
  };
}
export type ProformaView = NonNullable<Awaited<ReturnType<typeof getProforma>>>;

/** Proformas for a branch (null = all). */
export async function listProformas(branchId: string | null) {
  const rows = await db.quotation.findMany({
    where: branchId ? { branchId } : {},
    include: {
      customer: { select: { name: true, mobile: true } },
      branch: { select: { name: true } },
      seller: { select: { name: true } },
      _count: { select: { items: true, productionOrders: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return rows.map((q) => ({
    id: q.id,
    serialNo: q.serialNo,
    customer: q.customerName ?? q.customer.name,
    mobile: q.customerMobile ?? q.customer.mobile,
    branch: q.branch.name,
    seller: q.seller.name,
    total: toNumber(q.totalAmount),
    items: q._count.items,
    production: q._count.productionOrders,
    status: q.status,
    createdAt: q.createdAt,
    expired: q.status === "SENT" && q.validUntil < new Date(),
  }));
}
