"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, deleteSession, getCurrentUser } from "@/lib/auth";
import { checkOtp, issueOtp, loginMode } from "@/lib/otp";
import { LOCK_MINUTES, MAX_FAILED_LOGINS, verifyAccessCode, verifyPassword } from "@/lib/access-code";
import { LOGIN_PATH, ROLE_HOME, isValidMobile, safeNext, type Portal } from "@/lib/roles";

export type LoginState = {
  step: "mobile" | "otp" | "code";
  mobile?: string;
  error?: string;
  info?: string;
};

function blockedReason(status: string) {
  if (status === "PENDING") return "Your account is waiting for master admin approval.";
  if (status === "SUSPENDED") return "Your account is suspended. Please contact the master admin.";
  return null;
}

const portalOf = (formData: FormData): Portal => (formData.get("portal") === "staff" ? "staff" : "customer");

/** Each page only signs in its own kind of account. */
function wrongPortal(portal: Portal, role: string) {
  if (portal === "staff" && role === "CUSTOMER") return "This page is for shop staff only.";
  if (portal === "customer" && role !== "CUSTOMER") return "Shop staff: please use the staff sign-in page.";
  return null;
}

/** Customers always sign in with mobile number + password. Staff: password on the hosted site, OTP locally. */
export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  return loginMode() === "code" || portalOf(formData) === "customer" ? handleCodeLogin(formData) : handleOtpLogin(formData);
}

/**
 * Mobile number + password on one screen: customers set theirs at sign-up, staff get theirs from the
 * master admin. Older accounts that were given a PIN can still use it until a password is set.
 */
async function handleCodeLogin(formData: FormData): Promise<LoginState> {
  const mobile = String(formData.get("mobile") ?? "").replace(/\D/g, "").slice(-10);
  const code = String(formData.get("code") ?? "");
  const word = "password";
  if (!isValidMobile(mobile)) return { step: "code", mobile, error: "Enter a valid 10-digit mobile number." };
  if (code.length < 6) return { step: "code", mobile, error: `Enter your ${word}.` };

  const user = await db.user.findUnique({ where: { mobile } });
  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    return { step: "code", mobile, error: `Too many wrong tries. Please try again after ${LOCK_MINUTES} minutes.` };
  }

  // Same message (and about the same time) whether the number or the code is wrong.
  const ok = user?.passwordHash ? await verifyPassword(code, user.passwordHash) : await verifyAccessCode(code, user?.accessCodeHash ?? null);
  if (!user || !ok) {
    if (user) {
      const failed = user.failedLogins + 1;
      await db.user.update({
        where: { id: user.id },
        data: failed >= MAX_FAILED_LOGINS
          ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) }
          : { failedLogins: failed },
      });
    }
    return {
      step: "code",
      mobile,
      error: portalOf(formData) === "customer" && !user?.passwordHash
        ? "No account with a password for this number yet. Tap “Create account” below."
        : `Mobile number or ${word} is wrong.`,
    };
  }

  const blocked = blockedReason(user.status) ?? wrongPortal(portalOf(formData), user.role);
  if (blocked) return { step: "code", mobile, error: blocked };

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null } });
  await createSession(user.id, user.role);
  // Customers go back to the page they were on (e.g. the product they wanted to add to the cart).
  redirect(user.role === "CUSTOMER" ? (safeNext(formData.get("next")) ?? "/") : ROLE_HOME[user.role]);
}

/** OTP flow: local development (fixed dummy OTP) or real SMS once a provider is connected. */
async function handleOtpLogin(formData: FormData): Promise<LoginState> {
  const intent = String(formData.get("intent") ?? "send");
  const mobile = String(formData.get("mobile") ?? "").replace(/\D/g, "").slice(-10);

  if (!isValidMobile(mobile)) {
    return { step: "mobile", mobile, error: "Enter a valid 10-digit mobile number." };
  }

  const portal = portalOf(formData);
  const existing = await db.user.findUnique({ where: { mobile } });
  // The staff page never creates accounts: only numbers the master admin added as staff.
  if (portal === "staff" && !existing) return { step: "mobile", mobile, error: "This number isn't a staff account." };
  const blocked = existing && (blockedReason(existing.status) ?? wrongPortal(portal, existing.role));
  if (blocked) return { step: "mobile", mobile, error: blocked };

  if (intent === "send" || intent === "resend") {
    const res = await issueOtp(mobile);
    if (!res.ok) return { step: intent === "resend" ? "otp" : "mobile", mobile, error: res.error };
    return { step: "otp", mobile, info: `OTP sent to +91 ${mobile}.` };
  }

  // intent === "verify"
  const code = String(formData.get("otp") ?? "").trim();
  if (!/^\d{6}$/.test(code)) return { step: "otp", mobile, error: "Enter the 6-digit OTP." };

  const check = await checkOtp(mobile, code);
  if (!check.ok) return { step: "otp", mobile, error: check.error };

  // Unknown numbers sign up as customers. Staff accounts are created by the master admin.
  const user =
    existing ??
    (await db.user.create({
      data: {
        name: `Customer ${mobile.slice(-4)}`,
        mobile,
        role: "CUSTOMER",
        status: "ACTIVE",
        customer: {
          connectOrCreate: {
            where: { mobile },
            create: { name: `Customer ${mobile.slice(-4)}`, mobile },
          },
        },
      },
    }));

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id, user.role);
  redirect(ROLE_HOME[user.role]);
}

/**
 * Staff go to the staff sign-in, customers to the website's. The staff menu also sends portal=staff:
 * on a double tap or an expired login nobody is signed in any more, so the role alone can't tell.
 */
export async function logoutAction(form: FormData) {
  const user = await getCurrentUser();
  await deleteSession();
  const staff = user ? user.role !== "CUSTOMER" : form.get("portal") === "staff";
  redirect(staff ? LOGIN_PATH.staff : LOGIN_PATH.customer);
}
