import "server-only";
import type { EnquiryStatus } from "@prisma/client";
import { db } from "./db";

export const LEAD_TABS = ["NEW", "CONTACTED", "CONVERTED", "CLOSED", "ALL"] as const;
export type LeadTab = (typeof LEAD_TABS)[number];

export function parseLeadTab(v: unknown): LeadTab {
  return LEAD_TABS.includes(v as LeadTab) ? (v as LeadTab) : "NEW";
}

/** Website leads (offer pop-up, showroom visits, enquiries) for a branch; null = all branches. */
export async function listLeads(branchId: string | null, tab: LeadTab) {
  const scope = branchId ? { branchId } : {};
  const [rows, counts] = await Promise.all([
    db.enquiry.findMany({
      where: { ...scope, ...(tab === "ALL" ? {} : { status: tab as EnquiryStatus }) },
      include: {
        branch: { select: { name: true } },
        customer: { select: { name: true, mobile: true } },
        product: { select: { id: true, name: true } },
        handledBy: { select: { name: true } },
      },
      // Visits coming up first, then newest.
      orderBy: [{ visitDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      take: 300,
    }),
    db.enquiry.groupBy({ by: ["status"], where: scope, _count: true }),
  ]);
  return {
    leads: rows.map((e) => ({
      id: e.id,
      name: e.guestName ?? e.customer?.name ?? "—",
      mobile: e.guestMobile ?? e.customer?.mobile ?? "",
      branch: e.branch?.name ?? "—",
      source: e.source,
      channel: e.channel,
      product: e.product,
      message: e.message,
      visitDate: e.visitDate?.toISOString().slice(0, 10) ?? null,
      visitSlot: e.visitSlot,
      status: e.status,
      staffNote: e.staffNote,
      handledBy: e.handledBy?.name ?? null,
      handledAt: e.handledAt?.toISOString() ?? null,
      createdAt: e.createdAt.toISOString(),
    })),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) as Partial<Record<EnquiryStatus, number>>,
  };
}
export type LeadView = Awaited<ReturnType<typeof listLeads>>["leads"][number];

export async function countNewLeads(branchId: string | null) {
  return db.enquiry.count({ where: { status: "NEW", ...(branchId ? { branchId } : {}) } });
}
