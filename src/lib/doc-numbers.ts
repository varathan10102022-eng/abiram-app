import "server-only";
import type { Prisma } from "@prisma/client";

/** Letters that start a showroom's invoice numbers: its own code, else the first three letters of its name. */
export const invoiceCodeOf = (b: { invoiceCode: string | null; name: string }) =>
  b.invoiceCode || b.name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "INV";

/**
 * Next document number of a kind for this year, e.g. RC-2026-00012. Invoices are numbered per
 * showroom: pass its code (ONG-2026-00012). Use inside the saving transaction.
 */
export async function nextNo(tx: Prisma.TransactionClient, prefix: "BK" | "INV" | "RC" | "PO" | "QT" | "CO", branchCode?: string) {
  const p = `${prefix === "INV" && branchCode ? branchCode : prefix}-${new Date().getFullYear()}-`;
  const last =
    prefix === "BK"
      ? (await tx.booking.findFirst({ where: { bookingNo: { startsWith: p } }, orderBy: { bookingNo: "desc" }, select: { bookingNo: true } }))?.bookingNo
      : prefix === "INV"
        ? (await tx.booking.findFirst({ where: { invoiceNo: { startsWith: p } }, orderBy: { invoiceNo: "desc" }, select: { invoiceNo: true } }))?.invoiceNo
        : prefix === "RC"
        ? (await tx.payment.findFirst({ where: { receiptNo: { startsWith: p } }, orderBy: { receiptNo: "desc" }, select: { receiptNo: true } }))?.receiptNo
        : prefix === "QT"
        ? (await tx.quotation.findFirst({ where: { serialNo: { startsWith: p } }, orderBy: { serialNo: "desc" }, select: { serialNo: true } }))?.serialNo
        : prefix === "CO"
        ? (await tx.customOrder.findFirst({ where: { orderNo: { startsWith: p } }, orderBy: { orderNo: "desc" }, select: { orderNo: true } }))?.orderNo
        : (await tx.productionOrder.findFirst({ where: { orderNo: { startsWith: p } }, orderBy: { orderNo: "desc" }, select: { orderNo: true } }))?.orderNo;
  const n = last ? parseInt(last.slice(p.length), 10) + 1 : 1;
  return `${p}${String(n).padStart(5, "0")}`;
}
