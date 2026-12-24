/**
 * Applies a stock plan (JSON) to one branch: adds stock to existing products and creates
 * new stock-register products with their photos. Dry run unless --apply is given.
 *
 *   npx tsx --conditions=react-server scripts/apply-stock-plan.ts <plan.json> --photos <dir> [--apply]
 *
 * Plan shape: { branch, source, stock: [{ sku, sizeLabel, qty }],
 *   products: [{ category, name, material, size, price, pricedBySize,
 *                variants: [{ sizeLabel, price, qty }], photos: [relative paths] }] }
 *
 * Safe to re-run: a plan whose source was already applied is refused, and products that
 * already exist (same category + name) are skipped.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { db } from "../src/lib/db";
import { slug } from "../src/lib/photo-names";
import { colourSuffix, nextSku } from "../src/lib/sku";
import { UploadError, saveProductPhoto } from "../src/lib/storage";

type Plan = {
  branch: string;
  source: string;
  stock: { sku: string; sizeLabel: string; qty: number }[];
  products: {
    category: string;
    name: string;
    material: string | null;
    size: string | null;
    price: number;
    pricedBySize: boolean;
    variants: { sizeLabel: string; price: number; qty: number }[];
    photos: string[];
  }[];
};

const args = process.argv.slice(2);
const planPath = args[0];
const apply = args.includes("--apply");
const photosDir = args.includes("--photos") ? args[args.indexOf("--photos") + 1] : path.dirname(planPath);

async function main() {
  const plan: Plan = JSON.parse(await readFile(planPath, "utf8"));
  const note = `Stock register: ${plan.source}`.slice(0, 200);

  const branch = await db.branch.findFirst({ where: { name: { equals: plan.branch, mode: "insensitive" } } });
  if (!branch) throw new Error(`Branch "${plan.branch}" not found.`);
  const admin = await db.user.findFirst({ where: { role: "MASTER_ADMIN", status: "ACTIVE" }, orderBy: { createdAt: "asc" } });
  if (!admin) throw new Error("No active master admin to record the changes under.");
  const branches = await db.branch.findMany({ select: { id: true } });

  if (await db.stockMovement.findFirst({ where: { note } })) {
    throw new Error(`"${plan.source}" was already applied (stock changes with note "${note}" exist). Nothing done.`);
  }

  // ── Existing products: resolve each stock line to a variant.
  const stockLines: { variantId: string; productId: string; label: string; qty: number }[] = [];
  for (const s of plan.stock) {
    const v = await db.productVariant.findFirst({
      where: { product: { sku: s.sku }, sizeLabel: s.sizeLabel },
      select: { id: true, productId: true, sku: true },
    });
    if (!v) throw new Error(`No variant for ${s.sku} "${s.sizeLabel}".`);
    stockLines.push({ variantId: v.id, productId: v.productId, label: v.sku, qty: s.qty });
  }

  // ── New products: skip any that already exist.
  const toCreate: Plan["products"] = [];
  const skipped: string[] = [];
  for (const p of plan.products) {
    const exists = await db.product.findFirst({
      where: { name: { equals: p.name, mode: "insensitive" }, category: { name: { equals: p.category, mode: "insensitive" } } },
      select: { sku: true },
    });
    if (exists) skipped.push(`${p.name} (already ${exists.sku})`);
    else toCreate.push(p);
  }

  console.log(`Branch: ${branch.name}${apply ? "" : "   (DRY RUN — add --apply to save)"}`);
  console.log(`Existing products: ${stockLines.length} stock lines, +${stockLines.reduce((n, s) => n + s.qty, 0)} units`);
  console.log(`New products: ${toCreate.length}, skipped as duplicates: ${skipped.length}`);
  skipped.forEach((s) => console.log(`  skip: ${s}`));
  if (!apply) return;

  // ── Apply stock to existing products.
  for (const s of stockLines) {
    await db.$transaction(async (tx) => {
      const before = (await tx.stock.findUnique({ where: { variantId_branchId: { variantId: s.variantId, branchId: branch.id } } }))?.quantity ?? 0;
      await tx.stock.upsert({
        where: { variantId_branchId: { variantId: s.variantId, branchId: branch.id } },
        create: { productId: s.productId, variantId: s.variantId, branchId: branch.id, quantity: s.qty },
        update: { quantity: { increment: s.qty } },
      });
      await tx.stockMovement.create({
        data: {
          productId: s.productId, variantId: s.variantId, branchId: branch.id, userId: admin.id,
          quantityBefore: before, quantityAfter: before + s.qty, change: s.qty, reason: "STOCK_COUNT", note,
        },
      });
    });
    console.log(`  +${s.qty}  ${s.label}`);
  }

  // ── Create new products.
  const categoryIds = new Map<string, string>();
  let photoCount = 0;
  const photoProblems: string[] = [];
  for (const p of toCreate) {
    const categoryId = await ensureCategory(p.category, categoryIds);

    const uploads: { id: string; path: string }[] = [];
    for (const rel of p.photos) {
      try {
        const saved = await saveProductPhoto(await readFile(path.resolve(photosDir, rel)), { keepOriginal: false });
        const up = await db.mediaUpload.create({
          data: {
            userId: admin.id, path: saved.path, mimeType: "image/webp", sizeBytes: saved.sizeBytes,
            width: saved.width, height: saved.height, originalName: path.basename(rel),
          },
        });
        uploads.push({ id: up.id, path: saved.path });
      } catch (e) {
        photoProblems.push(`${p.name}: ${e instanceof UploadError ? e.message : String(e)}`);
      }
    }

    const sku = await createProduct(p, categoryId, admin.id, branch.id, branches.map((b) => b.id), uploads, note);
    photoCount += uploads.length;
    console.log(`  ${sku}  ${p.name}  (${p.variants.length} option${p.variants.length > 1 ? "s" : ""}, ${uploads.length} photo${uploads.length === 1 ? "" : "s"})`);
  }
  console.log(`Done: ${toCreate.length} products created, ${photoCount} photos saved.`);
  photoProblems.forEach((s) => console.log(`  photo skipped — ${s}`));
}

async function ensureCategory(name: string, cache: Map<string, string>) {
  const hit = cache.get(name.toLowerCase());
  if (hit) return hit;
  const found = await db.category.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
  if (found) {
    cache.set(name.toLowerCase(), found.id);
    return found.id;
  }
  const max = await db.category.aggregate({ _max: { sortOrder: true } });
  const created = await db.category.create({ data: { name, slug: slug(name), sortOrder: (max._max.sortOrder ?? 0) + 1 } });
  cache.set(name.toLowerCase(), created.id);
  return created.id;
}

async function createProduct(
  p: Plan["products"][number],
  categoryId: string,
  adminId: string,
  branchId: string,
  allBranchIds: string[],
  uploads: { id: string; path: string }[],
  note: string,
) {
  const category = await db.category.findUniqueOrThrow({ where: { id: categoryId } });
  for (let attempt = 0; ; attempt++) {
    const sku = await nextSku(category.name);
    try {
      await db.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            sku, name: p.name, categoryId, size: p.size, material: p.material,
            mrp: new Prisma.Decimal(p.price), sellingPrice: new Prisma.Decimal(p.price),
            status: "PUBLISHED", submittedById: adminId, reviewedById: adminId, publishedAt: new Date(),
          },
        });
        const used = new Set<string>();
        for (const [i, v] of p.variants.entries()) {
          const variant = await tx.productVariant.create({
            data: {
              productId: product.id,
              sku: `${sku}-${colourSuffix("Standard", used, v.sizeLabel)}`,
              colorName: "Standard",
              sizeLabel: v.sizeLabel,
              ...(p.pricedBySize ? { mrp: new Prisma.Decimal(v.price), sellingPrice: new Prisma.Decimal(v.price) } : {}),
              sortOrder: i,
            },
          });
          if (i === 0 && uploads.length) {
            await tx.productImage.createMany({
              data: uploads.map((u, k) => ({
                productId: product.id, variantId: variant.id, uploadId: u.id, url: `/media/${u.path}`,
                angle: k === 0 ? ("FRONT" as const) : ("OTHER" as const), kind: "CATALOG" as const, isPrimary: k === 0, sortOrder: k,
              })),
            });
          }
          await tx.stock.createMany({
            data: allBranchIds.map((b) => ({ productId: product.id, variantId: variant.id, branchId: b, quantity: b === branchId ? v.qty : 0 })),
          });
          if (v.qty > 0) {
            await tx.stockMovement.create({
              data: {
                productId: product.id, variantId: variant.id, branchId, userId: adminId,
                quantityBefore: 0, quantityAfter: v.qty, change: v.qty, reason: "STOCK_COUNT", note,
              },
            });
          }
        }
      });
      return sku;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 4) continue;
      throw e;
    }
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
