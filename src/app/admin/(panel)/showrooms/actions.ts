"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

const input = z.object({
  id: z.string().min(1),
  opened: z.boolean(),
  address: z.string().trim().min(2, { error: "Enter the street address." }).max(200),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((s) => s === "" || /^[+\d][\d\s-]{6,}$/.test(s), { error: "Enter a phone number, e.g. 98765 43210." }),
  hours: z.string().trim().max(120),
  // Attendance: "12.3456, 78.9012" as copied from Google Maps; empty = not set.
  location: z
    .string()
    .trim()
    .max(60)
    .refine((s) => s === "" || parseLatLng(s) !== null, { error: "Paste it like 10.3797, 79.0271 (in Google Maps, long-press the shop and copy the numbers)." }),
  attendanceRadius: z.coerce.number().int().min(30, { error: "At least 30 m." }).max(2000, { error: "At most 2000 m." }),
  invoiceCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,5}$/, { error: "2 to 5 letters, e.g. ONG." }),
  workStart: z
    .string()
    .trim()
    .refine((s) => s === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(s), { error: "Pick a time." }),
  mapUrl: z
    .string()
    .trim()
    .max(500)
    .refine((s) => s === "" || /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps|share\.google\/)/.test(s), {
      error: "Paste a Google Maps link (Share → Copy link).",
    }),
});

function parseLatLng(s: string) {
  const m = s.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export type ShowroomResult = { ok: true } | { ok: false; fields: Record<string, string> };

/** Master admin edits what customers see for a showroom. */
export async function saveShowroom(raw: unknown): Promise<ShowroomResult> {
  await requireRole("MASTER_ADMIN");
  const parsed = input.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) fields[String(i.path[0])] ??= i.message;
    return { ok: false, fields };
  }
  const d = parsed.data;
  const point = d.location ? parseLatLng(d.location) : null;
  const clash = await db.branch.findFirst({ where: { invoiceCode: d.invoiceCode, id: { not: d.id } }, select: { name: true } });
  if (clash) return { ok: false, fields: { invoiceCode: `${clash.name} already uses ${d.invoiceCode}.` } };
  await db.branch.update({
    where: { id: d.id },
    data: {
      address: d.address,
      phone: d.phone || null,
      hours: d.hours || null,
      mapUrl: d.mapUrl || null,
      latitude: point?.lat ?? null,
      longitude: point?.lng ?? null,
      attendanceRadius: d.attendanceRadius,
      workStart: d.workStart || null,
      invoiceCode: d.invoiceCode,
      opened: d.opened,
    },
  });
  refresh();
  return { ok: true };
}
