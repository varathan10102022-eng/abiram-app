import "server-only";
import { randomInt } from "node:crypto";
import { db } from "./db";

const TTL_MINUTES = Number(process.env.OTP_TTL_MINUTES ?? 5);
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 30;

export const isDummyOtpMode = () => (process.env.OTP_MODE ?? "dummy") === "dummy" && !process.env.VERCEL;

/**
 * How people sign in:
 * - "dummy": OTP flow with a fixed code (local development only — never on a public site)
 * - "code":  staff type their personal access code (hosted trial); no customer sign-up
 * - "sms":   real OTP by SMS (provider not connected yet)
 */
export type LoginMode = "dummy" | "code" | "sms";
export function loginMode(): LoginMode {
  const m = process.env.OTP_MODE ?? "dummy";
  // Safety net: a site hosted on Vercel never accepts the shared dummy OTP, even if OTP_MODE is forgotten.
  if (m === "dummy" && process.env.VERCEL) return "code";
  return m === "code" ? "code" : m === "dummy" ? "dummy" : "sms";
}

/**
 * Creates an OTP row for the mobile number.
 * Dummy mode: the code is DUMMY_OTP (default 123456) and nothing is sent.
 * Real mode: plug an SMS provider (MSG91, Twilio, …) into sendSms() below.
 */
export async function issueOtp(mobile: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const last = await db.otpCode.findFirst({ where: { mobile }, orderBy: { createdAt: "desc" } });
  if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_SECONDS * 1000) {
    return { ok: false, error: `Please wait ${RESEND_COOLDOWN_SECONDS} seconds before asking for a new OTP.` };
  }

  const code = isDummyOtpMode()
    ? (process.env.DUMMY_OTP ?? "123456")
    : String(randomInt(0, 1_000_000)).padStart(6, "0");

  // Only the newest code is valid.
  await db.otpCode.updateMany({ where: { mobile, consumedAt: null }, data: { consumedAt: new Date() } });
  await db.otpCode.create({
    data: { mobile, code, expiresAt: new Date(Date.now() + TTL_MINUTES * 60_000) },
  });

  if (!isDummyOtpMode()) await sendSms(mobile, `Your login OTP is ${code}. Valid for ${TTL_MINUTES} minutes.`);
  return { ok: true };
}

export async function checkOtp(mobile: string, code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const otp = await db.otpCode.findFirst({
    where: { mobile, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.expiresAt < new Date()) return { ok: false, error: "OTP expired. Please request a new one." };
  if (otp.attempts >= MAX_ATTEMPTS) return { ok: false, error: "Too many wrong attempts. Please request a new OTP." };

  if (otp.code !== code) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return { ok: false, error: "Incorrect OTP." };
  }

  await db.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
  return { ok: true };
}

async function sendSms(mobile: string, message: string) {
  // TODO: integrate an SMS provider when moving off dummy mode.
  throw new Error(`SMS sending is not configured (OTP_MODE is not "dummy"). Tried to send to ${mobile}: ${message.length} chars`);
}
