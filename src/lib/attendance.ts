import "server-only";
import { db } from "./db";
import { ATTENDANCE_ROLES } from "./roles";

/** "2026-12-07" in Indian time. */
export const istDate = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** "09:42" in Indian time. */
export const istHHMM = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });

/** "21:00" -> "9:00 pm" (what people read); empty -> "". */
export function to12h(hhmm: string | null | undefined) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return "";
  const h = Number(hhmm.slice(0, 2));
  return `${h % 12 === 0 ? 12 : h % 12}:${hhmm.slice(3)} ${h < 12 ? "am" : "pm"}`;
}
/** "9:30 am – 9:00 pm", or just what is set; "" when neither. */
export const timingLabel = (start: string | null | undefined, end: string | null | undefined) =>
  start && end ? `${to12h(start)} – ${to12h(end)}` : start ? `from ${to12h(start)}` : end ? `until ${to12h(end)}` : "";
/** Left before their out-time. */
export const leftEarly = (outAt: Date | null, workEnd: string | null | undefined) => Boolean(outAt && workEnd && istHHMM(outAt) < workEnd);

/** Metres between two points (haversine). */
export function distanceMetres(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6_371_000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

/** A phone reading this rough can't tell whether someone is at the showroom. */
export const MAX_ACCURACY_M = 300;

/** Google Maps at the exact spot a phone reported. */
export const mapLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

export const humanDistance = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);

/** Hours between check-in and check-out, e.g. "8 h 15 m". */
export function workedLabel(inAt: Date, outAt: Date | null) {
  if (!outAt) return "";
  const mins = Math.max(0, Math.round((outAt.getTime() - inAt.getTime()) / 60_000));
  return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} m`;
}
export const workedMinutes = (inAt: Date, outAt: Date | null) => (outAt ? Math.max(0, Math.round((outAt.getTime() - inAt.getTime()) / 60_000)) : 0);

/** One staff member's month: "2026-12" → their days, newest first. */
export async function getMyAttendance(userId: string, month: string) {
  return db.attendance.findMany({
    where: { userId, date: { startsWith: month } },
    orderBy: { date: "desc" },
  });
}

/** Master admin: everyone's attendance for a month, per showroom. */
export async function getAttendanceSheet(month: string, branchId?: string) {
  const [branches, staff, days] = await Promise.all([
    db.branch.findMany({ where: { opened: true }, orderBy: { name: "asc" }, select: { id: true, name: true, workStart: true, latitude: true } }),
    db.user.findMany({
      where: { role: { in: [...ATTENDANCE_ROLES] }, status: "ACTIVE", ...(branchId ? { branchId } : {}) },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, branchId: true, workStart: true, workEnd: true },
    }),
    db.attendance.findMany({
      where: { date: { startsWith: month }, ...(branchId ? { branchId } : {}) },
      orderBy: [{ date: "desc" }, { checkInAt: "asc" }],
      include: { user: { select: { name: true, role: true, workEnd: true } }, branch: { select: { name: true } } },
    }),
  ]);
  return { branches, staff, days };
}

/** Morning reminder: staff who haven't marked present see a pop-up between these times (Indian time). */
export const PROMPT_FROM = "09:00";
export const PROMPT_TO = "11:00";

/**
 * Whether to remind this person to mark present now: an attendance role, inside the morning window,
 * not marked yet today, and their showroom's location is set (otherwise marking can't work).
 */
export async function attendanceReminder(user: { id: string; role: string; branchId: string | null }, now = new Date()) {
  if (!(ATTENDANCE_ROLES as readonly string[]).includes(user.role) || !user.branchId) return null;
  const time = istHHMM(now);
  if (time < PROMPT_FROM || time >= PROMPT_TO) return null;
  const date = istDate(now);
  const [marked, branch] = await Promise.all([
    db.attendance.findUnique({ where: { userId_date: { userId: user.id, date } }, select: { id: true } }),
    db.branch.findUnique({ where: { id: user.branchId }, select: { name: true, latitude: true } }),
  ]);
  if (marked || !branch || branch.latitude === null) return null;
  return { date, branchName: branch.name };
}
