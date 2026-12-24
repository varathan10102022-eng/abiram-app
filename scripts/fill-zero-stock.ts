/**
 * One-time fix: every colour / size that has 0 pieces in every showroom gets 1 piece at Onangudi,
 * so it shows on the website again until the physical count is done on the stock sheet.
 * Each change is written to the stock history ("Stock count", by the master admin).
 *
 *   npx tsx --conditions=react-server scripts/fill-zero-stock.ts          (preview only)
 *   npx tsx --conditions=react-server scripts/fill-zero-stock.ts --apply  (make the change)
 *
 * Uses DATABASE_URL — scripts/fill-zero-stock.ps1 points it at the live (Neon) database.
 * Products set to "Not available" are left alone.
 */
import { db } from "../src/lib/db";

const NOTE = "Set to 1 until the physical count";

async function main() {
  const apply = process.argv.includes("--apply");
  const branch = await db.branch.findFirst({ where: { name: { contains: "Onangudi", mode: "insensitive" } } });
  if (!branch) throw new Error("No showroom named Onangudi found.");
  const admin = await db.user.findFirst({ where: { role: "MASTER_ADMIN", status: "ACTIVE" }, orderBy: { createdAt: "asc" } });

  const variants = await db.productVariant.findMany({
    where: {
      product: { status: "PUBLISHED", availability: { not: "NOT_AVAILABLE" } },
      stock: { none: { quantity: { gt: 0 } } },
    },
    include: { product: { select: { name: true } }, stock: { where: { branchId: branch.id } } },
    orderBy: [{ product: { name: "asc" } }, { sortOrder: "asc" }],
  });
  const products = new Set(variants.map((v) => v.productId));
  console.log(`${variants.length} colour/size row(s) in ${products.size} product(s) have 0 in every showroom.`);
  for (const v of variants.slice(0, 15)) console.log(`  - ${v.product.name} · ${v.sku}`);
  if (variants.length > 15) console.log(`  … and ${variants.length - 15} more`);

  if (!apply) {
    console.log(`\nPreview only. Run with --apply to set each to 1 at ${branch.name}.`);
    return;
  }
  for (const v of variants) {
    const before = v.stock[0]?.quantity ?? 0;
    await db.$transaction([
      db.stock.upsert({
        where: { variantId_branchId: { variantId: v.id, branchId: branch.id } },
        create: { productId: v.productId, variantId: v.id, branchId: branch.id, quantity: 1 },
        update: { quantity: 1 },
      }),
      db.stockMovement.create({
        data: {
          productId: v.productId,
          variantId: v.id,
          branchId: branch.id,
          userId: admin?.id ?? null,
          quantityBefore: before,
          quantityAfter: 1,
          change: 1 - before,
          reason: "STOCK_COUNT",
          note: NOTE,
        },
      }),
    ]);
  }
  console.log(`\nDone: ${variants.length} row(s) set to 1 at ${branch.name}. Correct them on the stock sheet after the physical count.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
