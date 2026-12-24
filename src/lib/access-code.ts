// Personal PINs for the hosted site (OTP_MODE="code"): everyone signs in with their mobile number
// + a 6-digit PIN the shop owner hands out (e.g. 121212), instead of an SMS OTP. Stored hashed;
// 5 wrong tries lock the account for 15 minutes, so guessing a PIN isn't practical.
import { randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

/** A random 6-digit PIN, used when the owner doesn't choose one. */
export function newAccessCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export const isValidPin = (pin: string) => /^\d{6}$/.test(pin);

/** What people type: any case, with or without the dash or spaces. */
export function normalizeAccessCode(input: string) {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function hashAccessCode(code: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(normalizeAccessCode(code), salt, 32);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

// Used when the number has no code, so a wrong number takes as long as a wrong code.
const DECOY = "scrypt$00000000000000000000000000000000$" + "0".repeat(64);

export async function verifyAccessCode(code: string, stored: string | null): Promise<boolean> {
  const [kind, saltHex, hashHex] = (stored ?? DECOY).split("$");
  if (kind !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(normalizeAccessCode(code), Buffer.from(saltHex, "hex"), expected.length);
  return stored !== null && actual.length === expected.length && timingSafeEqual(actual, expected);
}

// ── Staff passwords (set by the master admin). Unlike PINs they are exact: case and symbols count.

export const MIN_PASSWORD = 6;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 32);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [kind, saltHex, hashHex] = (stored ?? DECOY).split("$");
  if (kind !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return stored !== null && actual.length === expected.length && timingSafeEqual(actual, expected);
}
