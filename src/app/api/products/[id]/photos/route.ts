import { Zip, ZipPassThrough } from "fflate";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { ANGLE_LABEL } from "@/lib/product-input";
import { photoBaseName, productFolderName, slug, type PhotoAngle } from "@/lib/photo-names";
import { openAsJpeg, openUpload } from "@/lib/storage";

/**
 * Downloads all of a product's seller photos as a zip: one folder named after the product,
 * a sub-folder per colour, full-resolution originals named by colour and angle. Photos stored as
 * WebP are downloaded as JPEG, which every photo editor opens.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/products/[id]/photos">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Please sign in again.", { status: 401 });
  if (user.role !== "CATALOG_ADMIN" && user.role !== "MASTER_ADMIN" && user.role !== "ACCOUNTANT") return new Response("Not allowed.", { status: 403 });

  const { id } = await ctx.params;
  const imageId = new URL(request.url).searchParams.get("image");
  if (imageId) return downloadOne(id, imageId);
  const product = await db.product.findUnique({
    where: { id },
    include: {
      category: true,
      submittedBy: { include: { branch: true } },
      variants: {
        orderBy: { sortOrder: "asc" },
        include: {
          images: {
            where: { kind: "ORIGINAL" },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            include: { upload: true },
          },
        },
      },
    },
  });
  if (!product) return new Response("Product not found.", { status: 404 });

  const folder = productFolderName(product.sku, product.name);

  // Work out every file first so problems show up before streaming starts.
  type Entry = { name: string; source: string; fullRes: boolean };
  const entries: Entry[] = [];
  for (const v of product.variants) {
    const extraCount: Record<string, number> = {};
    for (const img of v.images) {
      const angle = img.angle as PhotoAngle;
      const isExtra = angle === "DETAIL" || angle === "OTHER";
      const n = isExtra ? (extraCount[angle] = (extraCount[angle] ?? 0) + 1) : undefined;
      const original = img.upload?.originalPath;
      const source = original ?? img.upload?.path ?? img.url.replace(/^\/media\//, "");
      const ext = downloadExt(source);
      entries.push({
        name: `${folder}/${slug(v.colorName)}/${photoBaseName(product.sku, v.colorName, angle, n)}.${ext}`,
        source,
        fullRes: Boolean(original),
      });
    }
  }
  if (entries.length === 0) return new Response("This product has no seller photos.", { status: 404 });

  const details = [
    `Product:     ${product.name}`,
    `SKU:         ${product.sku}`,
    `Category:    ${product.category.name}`,
    `Type:        ${product.type ?? "-"}`,
    `Size:        ${product.size ?? "-"}`,
    `Material:    ${product.material ?? "-"}`,
    `Description: ${product.description ?? "-"}`,
    `Submitted:   ${formatDate(product.createdAt)} by ${product.submittedBy?.name ?? "-"}${product.submittedBy?.branch ? ` (${product.submittedBy.branch.name})` : ""}`,
    "",
    "Colours:",
    ...product.variants.map((v) => `  - ${v.colorName} (${v.colorHex ?? "no swatch"}) - folder "${slug(v.colorName)}"`),
    "",
    "Photos:",
    ...entries.map((e) => `  ${e.name.slice(folder.length + 1)}${e.fullRes ? "" : "   (reduced size - uploaded before originals were kept)"}`),
    "",
    "Editing tip: keep the colour and angle words in the file names (e.g. ..._1-front_edited.png).",
    "Then use 'Upload edited photos' on the review page to put every file in the right slot at once.",
    `Angles: ${Object.entries(ANGLE_LABEL).map(([k, v]) => `${k.toLowerCase()} = ${v}`).join(", ")}`,
  ].join("\r\n");

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const zip = new Zip((err, chunk, final) => {
        if (err) return controller.error(err);
        controller.enqueue(chunk);
        if (final) controller.close();
      });
      try {
        const info = new ZipPassThrough(`${folder}/product-details.txt`);
        zip.add(info);
        info.push(new TextEncoder().encode(details), true);

        for (const entry of entries) {
          if (entry.source.endsWith(".webp")) {
            const part = new ZipPassThrough(entry.name);
            zip.add(part);
            part.push((await openAsJpeg(entry.source)) ?? new Uint8Array(0), true);
            continue;
          }
          const file = await openUpload(entry.source);
          // Photos are already compressed, so store them without re-compressing.
          const part = new ZipPassThrough(entry.name);
          zip.add(part);
          if (!file) {
            part.push(new Uint8Array(0), true);
            continue;
          }
          const reader = file.stream.getReader();
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            part.push(value);
          }
          part.push(new Uint8Array(0), true);
        }
        zip.end();
      } catch (e) {
        console.error("Building photo zip failed", e);
        controller.error(e);
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/zip", "Content-Disposition": attachment(`${folder}.zip`), "Cache-Control": "no-store" },
  });
}

/** One seller photo at full resolution, named like its file in the zip. */
async function downloadOne(productId: string, imageId: string) {
  const img = await db.productImage.findFirst({
    where: { id: imageId, productId, kind: "ORIGINAL" },
    include: { upload: true, variant: true, product: { select: { sku: true } } },
  });
  if (!img || !img.variant) return new Response("Photo not found.", { status: 404 });

  const source = img.upload?.originalPath ?? img.upload?.path ?? img.url.replace(/^\/media\//, "");
  const name = `${photoBaseName(img.product.sku, img.variant.colorName, img.angle as PhotoAngle)}.${downloadExt(source)}`;
  if (source.endsWith(".webp")) {
    const jpg = await openAsJpeg(source);
    if (!jpg) return new Response("Photo file is missing.", { status: 404 });
    // Streamed: Vercel limits other answers to 4.5 MB.
    return new Response(new Blob([new Uint8Array(jpg)]).stream(), {
      headers: { "Content-Type": "image/jpeg", "Content-Disposition": attachment(name), "Cache-Control": "no-store" },
    });
  }
  const file = await openUpload(source);
  if (!file) return new Response("Photo file is missing.", { status: 404 });

  return new Response(file.stream, {
    headers: {
      "Content-Type": img.upload?.originalMimeType ?? "image/webp",
      "Content-Length": String(file.size),
      "Content-Disposition": attachment(name),
      "Cache-Control": "no-store",
    },
  });
}

/** WebP is downloaded as JPEG; other files as they are. */
function downloadExt(source: string) {
  const ext = source.split(".").pop() ?? "webp";
  return ext === "webp" ? "jpg" : ext;
}

function attachment(fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
