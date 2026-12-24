"use server";

import { refresh } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { toNumber } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/payment-methods";
import { fromYmd, todayYmd } from "@/lib/purchases";

type Fields = Record<string, string>;
export type FormResult = { ok: true; message: string; id?: string } | { ok: false; error?: string; fields?: Fields };

const round2 = (n: number) => Math.round(n * 100) / 100;
const ymdText = (label: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: `Choose the ${label}.` });
const fieldsOf = (e: z.ZodError) => {
  const f: Fields = {};
  for (const i of e.issues) f[String(i.path[0])] ??= i.message;
  return f;
};
const staff = () => requireRole("ACCOUNTANT", "MASTER_ADMIN");

// ───────────────────────── Vendors ─────────────────────────

const vendorInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, { error: "Enter the vendor's name." }).max(100),
  phone: z.string().trim().max(20),
  address: z.string().trim().max(300),
  notes: z.string().trim().max(500),
});

export async function saveVendor(raw: unknown): Promise<FormResult> {
  await staff();
  const parsed = vendorInput.safeParse(raw);
  if (!parsed.success) return { ok: false, fields: fieldsOf(parsed.error) };
  const d = parsed.data;
  const same = await db.vendor.findFirst({ where: { name: { equals: d.name, mode: "insensitive" } }, select: { id: true } });
  if (same && same.id !== d.id) return { ok: false, fields: { name: "A vendor with this name already exists." } };
  const data = { name: d.name, phone: d.phone || null, address: d.address || null, notes: d.notes || null };
  const v = d.id ? await db.vendor.update({ where: { id: d.id }, data }) : await db.vendor.create({ data });
  refresh();
  return { ok: true, message: d.id ? "Vendor saved." : `Added ${v.name}.`, id: v.id };
}

// ───────────────────────── Bills ─────────────────────────

const billInput = z.object({
  id: z.string().optional(),
  vendorId: z.string(),
  newVendor: z.string().trim().max(100), // typed instead of picking one: created with the bill
  billNo: z.string().trim().min(1, { error: "Enter the bill number." }).max(60),
  billDate: ymdText("bill date"),
  dueDate: z.string().refine((s) => s === "" || /^\d{4}-\d{2}-\d{2}$/.test(s), { error: "Choose the due date." }),
  amount: z.number({ error: "Enter the bill amount." }).finite().positive({ error: "Enter the bill amount." }).max(1_000_000_000),
  branchId: z.string(),
  note: z.string().trim().max(500),
  photoUrl: z.string().max(500),
});

/** Adds or edits a vendor's bill. Edited amounts can't go below what's already been paid on it. */
export async function saveBill(raw: unknown): Promise<FormResult> {
  const user = await staff();
  const parsed = billInput.safeParse(raw);
  if (!parsed.success) return { ok: false, fields: fieldsOf(parsed.error) };
  const d = parsed.data;
  const fields: Fields = {};
  if (!d.vendorId && d.newVendor.length < 2) fields.vendorId = "Pick the vendor, or type a new vendor's name.";
  if (d.billDate > todayYmd()) fields.billDate = "The bill date can't be in the future.";
  if (d.dueDate && d.dueDate < d.billDate) fields.dueDate = "The due date can't be before the bill date.";
  if (d.branchId && !(await db.branch.findUnique({ where: { id: d.branchId }, select: { id: true } }))) fields.branchId = "Pick a showroom.";
  if (Object.keys(fields).length) return { ok: false, fields };

  let vendorId = d.vendorId;
  if (!vendorId) {
    const existing = await db.vendor.findFirst({ where: { name: { equals: d.newVendor, mode: "insensitive" } }, select: { id: true } });
    vendorId = existing?.id ?? (await db.vendor.create({ data: { name: d.newVendor } })).id;
  }

  const old = d.id ? await db.purchaseBill.findUnique({ where: { id: d.id }, select: { paid: true, vendorId: true } }) : null;
  if (d.id && !old) return { ok: false, error: "This bill was deleted. Reload the page." };
  if (old && toNumber(old.paid) > 0 && old.vendorId !== vendorId) {
    return { ok: false, fields: { vendorId: "Payments are recorded on this bill, so its vendor can't change. Undo the payments first." } };
  }
  if (old && round2(d.amount) < toNumber(old.paid)) {
    return { ok: false, fields: { amount: `₹${toNumber(old.paid).toLocaleString("en-IN")} is already paid on this bill — the amount can't be less.` } };
  }
  const clash = await db.purchaseBill.findUnique({ where: { vendorId_billNo: { vendorId, billNo: d.billNo } }, select: { id: true } });
  if (clash && clash.id !== d.id) return { ok: false, fields: { billNo: "This vendor's bill with this number is already entered." } };

  const data = {
    vendorId,
    billNo: d.billNo,
    billDate: fromYmd(d.billDate),
    dueDate: d.dueDate ? fromYmd(d.dueDate) : null,
    amount: new Prisma.Decimal(round2(d.amount)),
    branchId: d.branchId || null,
    note: d.note || null,
    photoUrl: d.photoUrl || null,
  };
  const bill = d.id
    ? await db.purchaseBill.update({ where: { id: d.id }, data })
    : await db.purchaseBill.create({ data: { ...data, createdById: user.id } });
  refresh();
  return { ok: true, message: d.id ? "Bill saved." : `Bill ${bill.billNo} added.`, id: bill.id };
}

/** Removes a bill entered by mistake — only while nothing has been paid on it. */
export async function deleteBill(id: string): Promise<FormResult> {
  await staff();
  const b = await db.purchaseBill.findUnique({ where: { id: String(id) }, select: { paid: true, billNo: true } });
  if (!b) return { ok: false, error: "Bill not found." };
  if (toNumber(b.paid) > 0) return { ok: false, error: "Payments are recorded on this bill. Undo them first, then delete." };
  await db.purchaseBill.delete({ where: { id: String(id) } });
  refresh();
  return { ok: true, message: `Bill ${b.billNo} deleted.` };
}

// ───────────────────────── Paying a vendor ─────────────────────────

const paymentInput = z.object({
  vendorId: z.string().min(1),
  billId: z.string(), // empty = oldest open bills first
  amount: z.number({ error: "Enter the amount paid." }).finite().positive({ error: "Enter the amount paid." }).max(1_000_000_000),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(80),
  note: z.string().trim().max(300),
  paidOn: ymdText("payment date"),
});

/**
 * Money paid to a vendor. It clears their oldest open bills first (by bill date) and part-pays
 * the last one — or goes to one chosen bill. It can't be more than what's owed.
 */
export async function recordVendorPayment(raw: unknown): Promise<FormResult> {
  const user = await staff();
  const parsed = paymentInput.safeParse(raw);
  if (!parsed.success) return { ok: false, fields: fieldsOf(parsed.error) };
  const d = parsed.data;
  if (d.paidOn > todayYmd()) return { ok: false, fields: { paidOn: "The payment date can't be in the future." } };
  const amount = round2(d.amount);

  try {
    const result = await db.$transaction(async (tx) => {
      const open = await tx.purchaseBill.findMany({
        where: { vendorId: d.vendorId, paid: { lt: tx.purchaseBill.fields.amount }, ...(d.billId ? { id: d.billId } : {}) },
        orderBy: [{ billDate: "asc" }, { createdAt: "asc" }],
        select: { id: true, billNo: true, amount: true, paid: true },
      });
      const owed = round2(open.reduce((s, b) => s + toNumber(b.amount) - toNumber(b.paid), 0));
      if (owed <= 0) throw new Error(d.billId ? "This bill is already fully paid." : "Nothing is owed to this vendor.");
      if (amount > owed) {
        throw new Error(`That's more than ${d.billId ? "this bill's balance" : "the total owed"} (₹${owed.toLocaleString("en-IN")}).`);
      }

      const payment = await tx.vendorPayment.create({
        data: {
          vendorId: d.vendorId, amount: new Prisma.Decimal(amount), method: d.method,
          reference: d.method === "CASH" ? null : d.reference || null, note: d.note || null,
          paidOn: fromYmd(d.paidOn), recordedById: user.id,
        },
      });
      let left = amount;
      const cleared: string[] = [];
      for (const b of open) {
        if (left <= 0) break;
        const due = round2(toNumber(b.amount) - toNumber(b.paid));
        const take = Math.min(due, left);
        left = round2(left - take);
        await tx.vendorPaymentAllocation.create({ data: { paymentId: payment.id, billId: b.id, amount: new Prisma.Decimal(take) } });
        await tx.purchaseBill.update({ where: { id: b.id }, data: { paid: { increment: new Prisma.Decimal(take) } } });
        cleared.push(take === due ? `${b.billNo} (fully paid)` : `${b.billNo} (₹${take.toLocaleString("en-IN")} of ₹${due.toLocaleString("en-IN")})`);
      }
      return cleared;
    });
    refresh();
    return { ok: true, message: `✓ Payment of ₹${amount.toLocaleString("en-IN")} recorded: ${result.join(", ")}.` };
  } catch (e) {
    if (e instanceof Error && !(e instanceof Prisma.PrismaClientKnownRequestError)) return { ok: false, error: e.message };
    console.error("Vendor payment failed", e);
    return { ok: false, error: "Could not save the payment. Please try again." };
  }
}

/** Undoes a payment entered by mistake: its amounts come off the bills it paid. */
export async function deleteVendorPayment(id: string): Promise<FormResult> {
  await staff();
  const p = await db.vendorPayment.findUnique({ where: { id: String(id) }, include: { allocations: true } });
  if (!p) return { ok: false, error: "Payment not found." };
  await db.$transaction([
    ...p.allocations.map((a) => db.purchaseBill.update({ where: { id: a.billId }, data: { paid: { decrement: a.amount } } })),
    db.vendorPayment.delete({ where: { id: p.id } }),
  ]);
  refresh();
  return { ok: true, message: `Payment of ₹${toNumber(p.amount).toLocaleString("en-IN")} undone.` };
}
