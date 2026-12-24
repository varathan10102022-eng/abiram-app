"use server";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { ATTENDANCE_ROLES } from "@/lib/roles";
import { db } from "@/lib/db";
import { MAX_ACCURACY_M, distanceMetres, humanDistance, istDate, istHHMM } from "@/lib/attendance";

const input = z.object({
  kind: z.enum(["in", "out"]),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100_000),
});

/** Identifies this phone (browser) for attendance. Kept for 5 years; clearing the browser's data makes a new one. */
const DEVICE_COOKIE = "abf_device";

async function thisDevice() {
  const jar = await cookies();
  const existing = jar.get(DEVICE_COOKIE)?.value;
  if (existing && /^[a-f0-9]{32}$/.test(existing)) return existing;
  const id = randomBytes(16).toString("hex");
  jar.set(DEVICE_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365 * 5,
  });
  return id;
}

/**
 * One phone per person: the first phone someone marks attendance from becomes theirs. Their
 * attendance can't be marked from another phone, and their phone can't mark anyone else's.
 */
async function checkDevice(userId: string, registered: string | null): Promise<string | null> {
  const device = await thisDevice();
  if (registered) {
    return registered === device
      ? null
      : "Your attendance is registered to another phone. Mark it from your own phone, or ask the master admin to reset your phone (Admin → Staff) if you changed phones.";
  }
  const owner = await db.user.findFirst({ where: { attendanceDeviceId: device }, select: { id: true, name: true } });
  if (owner && owner.id !== userId) {
    return `This phone is registered for ${owner.name}'s attendance. Each person must mark attendance from their own phone.`;
  }
  await db.user.update({ where: { id: userId }, data: { attendanceDeviceId: device } });
  return null;
}

export type MarkResult = { ok: true; message: string } | { ok: false; error: string };

/**
 * Marks the signed-in seller or accountant present (in) or leaving (out) — only when the phone's location is
 * within the showroom's radius. The location, distance and accuracy are kept with the entry.
 */
export async function markAttendance(raw: unknown): Promise<MarkResult> {
  const user = await requireRole(...ATTENDANCE_ROLES);
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Couldn't read your location. Try again." };
  const { kind, lat, lng } = parsed.data;
  const accuracy = Math.round(parsed.data.accuracy);

  if (!user.branchId) return { ok: false, error: "Your account has no showroom assigned. Ask the master admin." };
  const branch = await db.branch.findUnique({
    where: { id: user.branchId },
    select: { name: true, latitude: true, longitude: true, attendanceRadius: true, workStart: true },
  });
  if (!branch || branch.latitude === null || branch.longitude === null) {
    return { ok: false, error: "The showroom's location isn't set yet. Ask the master admin to set it (Admin → Showrooms)." };
  }
  if (accuracy > MAX_ACCURACY_M) {
    return { ok: false, error: `Your location is too rough (±${humanDistance(accuracy)}). Turn on GPS / Location (high accuracy), step near a window and try again.` };
  }

  const distance = distanceMetres(lat, lng, branch.latitude, branch.longitude);
  if (distance > branch.attendanceRadius) {
    return { ok: false, error: `You're ${humanDistance(distance)} from ${branch.name} showroom. Attendance can only be marked at the showroom.` };
  }

  const me = await db.user.findUnique({ where: { id: user.id }, select: { attendanceDeviceId: true, workStart: true } });
  const wrongPhone = await checkDevice(user.id, me?.attendanceDeviceId ?? null);
  if (wrongPhone) return { ok: false, error: wrongPhone };

  const now = new Date();
  const date = istDate(now);
  const today = await db.attendance.findUnique({ where: { userId_date: { userId: user.id, date } } });

  if (kind === "in") {
    if (today) return { ok: false, error: `You're already marked present today at ${istHHMM(today.checkInAt)}.` };
    // Their own in-time (set by the master admin) wins; otherwise the showroom's start time.
    const start = me?.workStart || branch.workStart;
    const late = Boolean(start && istHHMM(now) > start);
    await db.attendance.create({
      data: {
        userId: user.id, branchId: user.branchId, date, checkInAt: now,
        checkInLat: lat, checkInLng: lng, checkInDistance: distance, checkInAccuracy: accuracy, late,
      },
    });
    refresh();
    return { ok: true, message: `Marked present at ${istHHMM(now)}${late ? " (late)" : ""}.` };
  }

  if (!today) return { ok: false, error: "Mark present first — there's no check-in for today." };
  // Marking leaving again simply moves the leaving time (e.g. stayed back after marking).
  await db.attendance.update({
    where: { id: today.id },
    data: { checkOutAt: now, checkOutLat: lat, checkOutLng: lng, checkOutDistance: distance, checkOutAccuracy: accuracy },
  });
  refresh();
  return { ok: true, message: `Leaving marked at ${istHHMM(now)}.` };
}
