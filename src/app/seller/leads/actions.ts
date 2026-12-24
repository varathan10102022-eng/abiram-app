"use server";

import { refresh } from "next/cache";
import type { EnquiryStatus } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Result = { ok: true } | { ok: false; error: string };

const NEXT: Record<EnquiryStatus, EnquiryStatus[]> = {
  NEW: ["CONTACTED", "CONVERTED", "CLOSED"],
  CONTACTED: ["CONVERTED", "CLOSED"],
  QUOTED: ["CONVERTED", "CLOSED"],
  CONVERTED: [],
  CLOSED: ["CONTACTED"], // reopen
};

/** Seller (own branch) or master admin records what happened with a lead. */
export async function updateLead(id: string, status: EnquiryStatus, note: string): Promise<Result> {
  const user = await requireRole("SELLER", "MASTER_ADMIN");
  const text = String(note ?? "").trim().slice(0, 300);
  const lead = await db.enquiry.findUnique({ where: { id: String(id) }, select: { id: true, status: true, branchId: true } });
  if (!lead) return { ok: false, error: "Lead not found." };
  if (user.role === "SELLER" && lead.branchId !== user.branchId) return { ok: false, error: "This lead belongs to another branch." };
  if (!NEXT[lead.status]?.includes(status)) return { ok: false, error: "That step isn't possible for this lead any more. Reload the page." };

  const moved = await db.enquiry.updateMany({
    where: { id: lead.id, status: lead.status },
    data: { status, staffNote: text || undefined, handledById: user.id, handledAt: new Date() },
  });
  if (moved.count === 0) return { ok: false, error: "Someone else just updated this lead. Reload the page." };
  refresh();
  return { ok: true };
}
