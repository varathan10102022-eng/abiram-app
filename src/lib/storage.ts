import "server-only";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "node:path";
import sharp from "sharp";
import { del, head, list, put } from "@vercel/blob";

/**
 * Where uploaded photos live. Paths look like "products/2026/11/<uuid>.webp" and the database
 * stores them as "/media/<path>", served by /media/[...path] — so switching storage never
 * touches product data.
 * - Locally: ./uploads (git-ignored).
 * - On Vercel: Vercel Blob, whenever BLOB_READ_WRITE_TOKEN is set. The same paths are used.
 */
export const UPLOAD_ROOT = path.join(process.cwd(), "uploads");

/** True when photos are stored in Vercel Blob instead of ./uploads. */
export const usesCloudStorage = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

export const MAX_UPLOAD_BYTES = 30 * 1024 * 1024; // full-resolution camera photos
export const MIN_PHOTO_SIDE = 600; // px, shortest side after rotation
const MAX_PHOTO_SIDE = 1600;
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp", "avif", "heif"]);
const ORIGINAL_EXT: Record<string, { ext: string; mime: string }> = {
  jpeg: { ext: "jpg", mime: "image/jpeg" },
  png: { ext: "png", mime: "image/png" },
  webp: { ext: "webp", mime: "image/webp" },
  avif: { ext: "avif", mime: "image/avif" },
  heif: { ext: "heic", mime: "image/heic" },
};
/** Originals live here; the public /media route refuses this folder. */
export const ORIGINALS_DIR = "originals";

export class UploadError extends Error {}

export type SavedOriginal = { path: string; mimeType: string; ext: string; sizeBytes: number; width: number; height: number };
export type SavedPhoto = {
  path: string;
  url: string;
  width: number;
  height: number;
  sizeBytes: number;
  original: SavedOriginal | null;
};

/**
 * Validates, auto-rotates, resizes and converts a product photo to WebP (for the website), then
 * saves it. With keepOriginal, a full-resolution copy is also stored, for the catalog admin to edit.
 */
export async function saveProductPhoto(input: Buffer, opts: { keepOriginal?: boolean; minSide?: number } = {}): Promise<SavedPhoto> {
  const meta = await sharp(input)
    .metadata()
    .catch(() => null);
  if (!meta) {
    throw new UploadError("This file is not an image we can read. Please upload a JPG, PNG or WebP photo.");
  }
  if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) {
    throw new UploadError("Please upload a JPG, PNG or WebP photo.");
  }

  // EXIF orientation 5–8 means the photo is stored sideways.
  const sideways = (meta.orientation ?? 1) >= 5;
  const w = (sideways ? meta.height : meta.width) ?? 0;
  const h = (sideways ? meta.width : meta.height) ?? 0;
  const minSide = opts.minSide ?? MIN_PHOTO_SIDE;
  if (Math.min(w, h) < minSide) {
    throw new UploadError(`Photo is too small (${w}×${h}). Use at least ${minSide}px on the shorter side.`);
  }

  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: MAX_PHOTO_SIDE, height: MAX_PHOTO_SIDE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });

  const now = new Date();
  const month = path.posix.join(String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"));
  const id = randomUUID();

  const rel = path.posix.join("products", month, `${id}.webp`);
  await writeUpload(rel, data, "image/webp");

  let original: SavedOriginal | null = null;
  if (opts.keepOriginal) {
    const { file, kind } = await compressOriginal(input, meta.format, Math.max(w, h));
    const origRel = path.posix.join(ORIGINALS_DIR, month, `${id}.${kind.ext}`);
    await writeUpload(origRel, file, kind.mime);
    original = { path: origRel, mimeType: kind.mime, ext: kind.ext, sizeBytes: file.length, width: w, height: h };
  }

  return { path: rel, url: mediaUrl(rel), width: info.width, height: info.height, sizeBytes: info.size, original };
}

/**
 * The original with every pixel kept, as high-quality WebP: about half the size of a phone's JPEG with
 * no difference you can see. Stays as it came when that isn't smaller, or is too large for WebP.
 */
async function compressOriginal(input: Buffer, format: string, longSide: number) {
  const asIs = { file: input, kind: ORIGINAL_EXT[format] };
  if (longSide > 16_383) return asIs;
  const file = await sharp(input).rotate().webp({ quality: 90, smartSubsample: true }).toBuffer();
  return file.length < input.length ? { file, kind: ORIGINAL_EXT.webp } : asIs;
}

async function writeUpload(rel: string, data: Buffer, contentType: string) {
  if (usesCloudStorage()) {
    // File names are random UUIDs and never change, so they can be cached for a year.
    await put(rel, data, { access: "public", addRandomSuffix: false, contentType, cacheControlMaxAge: 31_536_000 });
    return;
  }
  const abs = path.join(UPLOAD_ROOT, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, data);
}

/** Deletes stored files (paths like "products/2026/11/<uuid>.webp"). Missing files are ignored. */
export async function deleteUploads(rels: string[]) {
  const safe = [...new Set(rels)].filter((r) => /^[\w./-]+$/.test(r) && !r.split("/").includes(".."));
  if (safe.length === 0) return;
  if (usesCloudStorage()) {
    await del(safe);
    return;
  }
  await Promise.all(
    safe.map((r) => {
      const abs = path.resolve(UPLOAD_ROOT, r);
      return abs.startsWith(UPLOAD_ROOT + path.sep) ? rm(abs, { force: true }) : undefined;
    }),
  );
}

/** Every stored file and its size in bytes, by path (like "originals/2026/11/<uuid>.jpg"). */
export async function listUploads(): Promise<Map<string, number>> {
  const files = new Map<string, number>();
  if (usesCloudStorage()) {
    let cursor: string | undefined;
    do {
      const page = await list({ cursor, limit: 1000 });
      for (const b of page.blobs) files.set(b.pathname, b.size);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return files;
  }
  const entries = await readdir(UPLOAD_ROOT, { recursive: true, withFileTypes: true }).catch(() => []);
  for (const e of entries) {
    if (!e.isFile()) continue;
    const abs = path.join(e.parentPath, e.name);
    files.set(path.relative(UPLOAD_ROOT, abs).split(path.sep).join("/"), (await stat(abs)).size);
  }
  return files;
}

/** Sizes in bytes of these files, by path. Files that are missing or can't be checked are left out. */
export async function uploadSizes(rels: string[]): Promise<Map<string, number>> {
  const sizes = await Promise.all(
    [...new Set(rels)].map(async (rel) => {
      try {
        if (usesCloudStorage()) return [rel, (await head(rel)).size] as const;
        const abs = path.resolve(UPLOAD_ROOT, rel);
        return abs.startsWith(UPLOAD_ROOT + path.sep) ? ([rel, (await stat(abs)).size] as const) : null;
      } catch {
        return null;
      }
    }),
  );
  return new Map(sizes.filter((s) => s !== null));
}

/** Opens a stored file as a web stream (for zipping large originals without loading them all). */
export async function openUpload(rel: string): Promise<{ stream: ReadableStream<Uint8Array>; size: number } | null> {
  if (usesCloudStorage()) {
    const url = await cloudUrl(rel);
    if (!url) return null;
    const res = await fetch(url);
    if (!res.ok || !res.body) return null;
    return { stream: res.body, size: Number(res.headers.get("content-length") ?? 0) };
  }
  const abs = path.resolve(UPLOAD_ROOT, rel);
  if (!abs.startsWith(UPLOAD_ROOT + path.sep)) return null;
  try {
    const { size } = await stat(abs);
    return { stream: Readable.toWeb(createReadStream(abs)) as ReadableStream<Uint8Array>, size };
  } catch {
    return null;
  }
}

/** A stored photo as a high-quality JPEG, for downloads: every photo editor opens it. Null when missing. */
export async function openAsJpeg(rel: string): Promise<Buffer | null> {
  const file = await openUpload(rel);
  if (!file) return null;
  const photo = Buffer.from(await new Response(file.stream).arrayBuffer());
  return sharp(photo).flatten({ background: "#ffffff" }).jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer();
}

export function mediaUrl(relPath: string) {
  return `/media/${relPath}`;
}

/** Public address of a file in Vercel Blob, or null when it isn't there. */
async function cloudUrl(rel: string) {
  if (!/^[\w./-]+$/.test(rel) || rel.split("/").includes("..")) return null;
  try {
    return (await head(rel)).url;
  } catch {
    return null;
  }
}

/** Reads a public photo; null when it is missing, outside the uploads, or a seller's original. */
export async function readPhoto(segments: string[]): Promise<Buffer | null> {
  if (segments[0] === ORIGINALS_DIR) return null; // originals are only downloadable by catalog staff
  if (usesCloudStorage()) {
    const url = await cloudUrl(segments.join("/"));
    const res = url ? await fetch(url) : null;
    return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  const abs = path.resolve(UPLOAD_ROOT, ...segments);
  if (!abs.startsWith(UPLOAD_ROOT + path.sep)) return null;
  try {
    return await readFile(abs);
  } catch {
    return null;
  }
}
