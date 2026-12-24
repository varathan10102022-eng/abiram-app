"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { MIN_PASSWORD, hashPassword } from "@/lib/access-code";
import { isValidMobile, safeNext } from "@/lib/roles";

export type SignupState = { fields?: Record<string, string>; values?: Record<string, string> };

const text = (min: number, max: number, message: string) => z.string().trim().min(min, { error: message }).max(max, { error: "Too long." });

const input = z
  .object({
    name: text(2, 80, "Enter your name."),
    mobile: z
      .string()
      .transform((s) => s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""))
      .refine(isValidMobile, { error: "Enter a 10-digit mobile number." }),
    city: text(2, 60, "Enter your town / city."),
    area: text(2, 120, "Enter a nearby place or landmark."),
    password: z.string().min(MIN_PASSWORD, { error: `Use at least ${MIN_PASSWORD} characters.` }).max(64, { error: "Too long." }),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], error: "The two passwords don't match." });

/**
 * Website sign-up: name, WhatsApp number, town, nearby place and a password. A number already known
 * to the shop (from a showroom visit or an earlier OTP sign-in, but with no password yet) is linked
 * to the same customer record, so their earlier orders show in their account.
 */
export async function signupAction(_prev: SignupState, formData: FormData): Promise<SignupState> {
  const get = (k: string) => String(formData.get(k) ?? "");
  const values = { name: get("name"), mobile: get("mobile"), city: get("city"), area: get("area") };
  const parsed = input.safeParse({ ...values, password: get("password"), confirm: get("confirm") });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) fields[String(i.path[0])] ??= i.message;
    return { fields, values };
  }
  const d = parsed.data;

  const existing = await db.user.findUnique({ where: { mobile: d.mobile }, select: { id: true, role: true, status: true, passwordHash: true } });
  if (existing?.role && existing.role !== "CUSTOMER") {
    return { fields: { mobile: "This number belongs to a shop staff account." }, values };
  }
  if (existing?.passwordHash) {
    return { fields: { mobile: "This number already has an account. Sign in instead." }, values };
  }
  if (existing?.status === "SUSPENDED") {
    return { fields: { mobile: "This account is blocked. Please contact the showroom." }, values };
  }

  const passwordHash = await hashPassword(d.password);
  const profile = { name: d.name, city: d.city, area: d.area };
  const user = await db.$transaction(async (tx) => {
    const u = existing
      ? await tx.user.update({ where: { id: existing.id }, data: { name: d.name, passwordHash, status: "ACTIVE", failedLogins: 0, lockedUntil: null } })
      : await tx.user.create({ data: { name: d.name, mobile: d.mobile, role: "CUSTOMER", status: "ACTIVE", passwordHash } });
    await tx.customer.upsert({
      where: { mobile: d.mobile },
      create: { ...profile, mobile: d.mobile, userId: u.id },
      update: { ...profile, userId: u.id },
    });
    return tx.user.update({ where: { id: u.id }, data: { lastLoginAt: new Date() } });
  });

  await createSession(user.id, user.role);
  redirect(safeNext(formData.get("next")) ?? "/");
}
