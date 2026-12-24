/**
 * Sets sign-in PINs for the hosted site (OTP_MODE="code"). PINs are stored only as hashes, so
 * this is the only place they are shown — note them down.
 *
 * Choose the PINs yourself (any account, customers too):
 *   npx tsx --conditions=react-server scripts/issue-access-codes.ts 9000000001=121212 9000000003=363636
 * Random PINs for every active staff member:
 *   npx tsx --conditions=react-server scripts/issue-access-codes.ts
 * Random PIN for one person / only staff who don't have one yet:
 *   npx tsx --conditions=react-server scripts/issue-access-codes.ts 9000000004
 *   npx tsx --conditions=react-server scripts/issue-access-codes.ts --missing
 *
 * Uses DATABASE_URL — point it at the cloud database (Neon direct string) for the live site.
 */
import { db } from "../src/lib/db";
import { hashAccessCode, isValidPin, newAccessCode } from "../src/lib/access-code";

async function main() {
  const args = process.argv.slice(2);
  const missingOnly = args.includes("--missing");
  const chosen = new Map<string, string>(); // mobile → PIN given on the command line
  const mobiles: string[] = [];
  for (const a of args.filter((x) => !x.startsWith("--"))) {
    const [mobile, pin] = a.split("=");
    if (!/^\d{10}$/.test(mobile)) throw new Error(`"${a}": use a 10-digit mobile number, e.g. 9000000001=121212`);
    if (pin !== undefined && !isValidPin(pin)) throw new Error(`"${a}": the PIN must be exactly 6 digits.`);
    mobiles.push(mobile);
    if (pin) chosen.set(mobile, pin);
  }

  const users = await db.user.findMany({
    where: {
      status: "ACTIVE",
      // Named numbers can be anyone (customers too); otherwise all staff.
      ...(mobiles.length ? { mobile: { in: mobiles } } : { role: { not: "CUSTOMER" } }),
      ...(missingOnly ? { accessCodeHash: null } : {}),
    },
    include: { branch: { select: { name: true } } },
    orderBy: { mobile: "asc" },
  });
  const unknown = mobiles.filter((m) => !users.some((u) => u.mobile === m));
  if (unknown.length) console.log(`\nNot found or not active (skipped): ${unknown.join(", ")}`);
  if (users.length === 0) {
    console.log("No matching active accounts.");
    return;
  }

  const host = new URL(process.env.DATABASE_URL ?? "postgresql://unknown").hostname;
  console.log(`\nPINs set on ${host}:\n`);
  const rows: string[][] = [];
  for (const u of users) {
    const pin = chosen.get(u.mobile) ?? newAccessCode();
    await db.user.update({
      where: { id: u.id },
      data: { accessCodeHash: await hashAccessCode(pin), failedLogins: 0, lockedUntil: null },
    });
    rows.push([u.mobile, pin, u.name, u.role.replace("_", " ").toLowerCase(), u.branch?.name ?? ""]);
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  for (const r of rows) console.log("  " + r.map((c, i) => c.padEnd(widths[i])).join("   "));
  console.log(`\n${rows.length} PIN${rows.length === 1 ? "" : "s"} set. Sign in at /login with the mobile number and PIN.\n`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
