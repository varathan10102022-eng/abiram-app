"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { MIN_PASSWORD, hashPassword } from "@/lib/access-code";

/** Master admin sets a new password for a customer who forgot theirs (they call or WhatsApp the showroom). */
export async function setCustomerPassword(userId: string, password: string): Promise<{ ok: boolean; message: string }> {
  await requireRole("MASTER_ADMIN");
  if (typeof password !== "string" || password.length < MIN_PASSWORD || password.length > 64) {
    return { ok: false, message: `Use ${MIN_PASSWORD}–64 characters.` };
  }
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (user?.role !== "CUSTOMER") return { ok: false, message: "Customer account not found." };
  await db.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null },
  });
  refresh();
  return { ok: true, message: "New password set. Tell the customer in person or on a call." };
}
