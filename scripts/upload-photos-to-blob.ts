/**
 * Copies every file in ./uploads to Vercel Blob under the same path, so the photo addresses
 * already saved in the database ("/media/products/…") keep working on the live site.
 * Safe to re-run: files already in Blob are skipped.
 *
 *   $env:BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_…"   # from Vercel → Storage → your Blob store
 *   npx tsx scripts/upload-photos-to-blob.ts
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { head, put } from "@vercel/blob";

const ROOT = path.join(process.cwd(), "uploads");
const TYPES: Record<string, string> = {
  webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", avif: "image/avif", heic: "image/heic",
};

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(abs);
    else if (entry.isFile()) yield abs;
  }
}

async function exists(rel: string) {
  try {
    await head(rel);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Set BLOB_READ_WRITE_TOKEN first (see the top of this file).");
  const files: string[] = [];
  for await (const f of walk(ROOT)) files.push(f);
  console.log(`${files.length} files in ./uploads`);

  let uploaded = 0, skipped = 0, failed = 0;
  // A few at a time: fast, but gentle on the connection.
  const queue = [...files];
  async function worker() {
    for (let abs = queue.shift(); abs; abs = queue.shift()) {
      const rel = path.relative(ROOT, abs).split(path.sep).join("/");
      const ext = rel.split(".").pop()?.toLowerCase() ?? "";
      try {
        if (await exists(rel)) {
          skipped++;
          continue;
        }
        const res = await put(rel, await readFile(abs), {
          access: "public",
          addRandomSuffix: false,
          contentType: TYPES[ext] ?? "application/octet-stream",
          cacheControlMaxAge: 31_536_000,
        });
        if (res.pathname !== rel) throw new Error(`stored as ${res.pathname}`);
        uploaded++;
        if (uploaded % 25 === 0) console.log(`  ${uploaded} uploaded…`);
      } catch (e) {
        failed++;
        console.error(`  ✗ ${rel}: ${e instanceof Error ? e.message : e}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log(`Done: ${uploaded} uploaded, ${skipped} already there, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
