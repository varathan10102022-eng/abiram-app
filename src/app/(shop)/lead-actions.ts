"use server";

import type { EnquirySource, Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { isValidMobile } from "@/lib/roles";
import { VISIT_SLOTS } from "@/lib/showrooms";

export type LeadResult = { ok: true; branch: string } | { ok: false; error: string; fields?: Record<string, string> };

const mobile = z
  .string()
  .trim()
  .transform((s) => s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""))
  .refine(isValidMobile, { error: "Enter a 10-digit mobile number." });
const name = z.string().trim().min(2, { error: "Enter your name." }).max(80, { error: "Name is too long." });
const branchId = z.string().min(1, { error: "Choose a showroom." });
const honeypot = z.string().max(0); // real people leave this hidden field empty

const offerInput = z.object({ name, mobile, branchId, website: honeypot });

const visitInput = z.object({
  name,
  mobile,
  branchId,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Choose the day you'll visit." }),
  slot: z.enum(VISIT_SLOTS, { error: "Choose a time." }),
  note: z.string().trim().max(300, { error: "Keep the note under 300 characters." }),
  website: honeypot,
});

function fieldErrors(error: z.ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[String(issue.path[0] ?? "_form")] ??= issue.message;
  return fields;
}

/** "Unlock offers" pop-up: save the visitor as a lead for the showroom they picked. */
export async function joinOffers(raw: unknown): Promise<LeadResult> {
  const parsed = offerInput.safeParse(raw);
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error);
    if (fields.website) return { ok: false, error: "Could not save. Please try again." };
    return { ok: false, error: "Please check the highlighted fields.", fields };
  }
  const d = parsed.data;
  return saveLead({ ...d, source: "OFFER_POPUP", message: "Wants offers and new arrivals" });
}

/** "Book a visit" on the showrooms page. */
export async function bookVisit(raw: unknown): Promise<LeadResult> {
  const parsed = visitInput.safeParse(raw);
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error);
    if (fields.website) return { ok: false, error: "Could not save. Please try again." };
    return { ok: false, error: "Please check the highlighted fields.", fields };
  }
  const d = parsed.data;
  const day = new Date(`${d.date}T00:00:00Z`);
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) + "T00:00:00Z");
  const days = Math.round((day.getTime() - today.getTime()) / 86_400_000);
  if (!(days >= 0 && days <= 60)) {
    return { ok: false, error: "Please check the highlighted fields.", fields: { date: "Choose a day within the next 2 months." } };
  }
  return saveLead({
    name: d.name, mobile: d.mobile, branchId: d.branchId, source: "SHOWROOM_VISIT",
    message: d.note || null, visitDate: day, visitSlot: d.slot,
  });
}

async function saveLead(d: {
  name: string; mobile: string; branchId: string; source: EnquirySource;
  message: string | null; visitDate?: Date; visitSlot?: string;
}): Promise<LeadResult> {
  const branch = await db.branch.findUnique({ where: { id: d.branchId }, select: { id: true, name: true } });
  if (!branch) return { ok: false, error: "Choose a showroom.", fields: { branchId: "Choose a showroom." } };

  // The same person sending the same form twice in a day is one lead, not two.
  const since = new Date(Date.now() - 24 * 3600_000);
  const repeat = await db.enquiry.findFirst({
    where: { guestMobile: d.mobile, source: d.source, branchId: branch.id, createdAt: { gte: since }, status: "NEW" },
    select: { id: true },
  });

  try {
    await db.$transaction(async (tx) => {
      const customer = await tx.customer.findUnique({ where: { mobile: d.mobile }, select: { id: true } });
      const data: Prisma.EnquiryUncheckedCreateInput = {
        customerId: customer?.id ?? null,
        guestName: d.name,
        guestMobile: d.mobile,
        branchId: branch.id,
        channel: "WEBSITE",
        source: d.source,
        message: d.message,
        visitDate: d.visitDate ?? null,
        visitSlot: d.visitSlot ?? null,
      };
      if (repeat) {
        await tx.enquiry.update({ where: { id: repeat.id }, data });
        return;
      }
      const lead = await tx.enquiry.create({ data });
      const staff = await tx.user.findMany({
        where: { status: "ACTIVE", OR: [{ role: "MASTER_ADMIN" }, { role: "SELLER", branchId: branch.id }] },
        select: { id: true, role: true },
      });
      const visit = d.visitDate
        ? ` · visiting ${d.visitDate.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}, ${d.visitSlot?.split(" (")[0].toLowerCase()}`
        : "";
      if (staff.length) {
        await tx.notification.createMany({
          data: staff.map((u) => ({
            userId: u.id,
            title: d.source === "SHOWROOM_VISIT" ? "Showroom visit booked" : "New lead from the offers pop-up",
            body: `${d.name} · ${d.mobile} · ${branch.name}${visit}`,
            link: u.role === "MASTER_ADMIN" ? `/admin/leads?focus=${lead.id}` : `/seller/leads?focus=${lead.id}`,
          })),
        });
      }
    });
    return { ok: true, branch: branch.name };
  } catch (e) {
    console.error("Saving website lead failed", e);
    return { ok: false, error: "Could not save. Please try again." };
  }
}
