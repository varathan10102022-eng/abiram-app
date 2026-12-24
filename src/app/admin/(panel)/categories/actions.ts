"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { mediaUrl } from "@/lib/storage";

type Result = { ok: true } | { ok: false; error: string };

/**
 * Sets the photo on a category's "Shop by category" card. The photo must already be on our server:
 * one just uploaded through /api/uploads, or any product photo. url = null goes back to automatic.
 */
export async function setCategoryImage(categoryId: string, url: string | null): Promise<Result> {
  await requireRole("MASTER_ADMIN");
  const category = await db.category.findUnique({ where: { id: String(categoryId) }, select: { id: true } });
  if (!category) return { ok: false, error: "Category not found." };

  if (url !== null) {
    const value = String(url);
    const rel = value.startsWith("/media/") ? value.slice("/media/".length) : "";
    const known =
      rel &&
      ((await db.mediaUpload.findFirst({ where: { path: rel }, select: { id: true } })) ||
        (await db.productImage.findFirst({ where: { url: value }, select: { id: true } })));
    if (!known || mediaUrl(rel) !== value) return { ok: false, error: "That photo isn't on our server. Upload it again." };
  }

  await db.category.update({ where: { id: category.id }, data: { imageUrl: url } });
  refresh();
  return { ok: true };
}

/** Adds a size (subcategory) sellers can pick for a custom order. */
export async function addSize(categoryId: string, rawName: string): Promise<Result> {
  await requireRole("MASTER_ADMIN");
  const name = String(rawName ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!name) return { ok: false, error: "Type the size." };
  const category = await db.category.findUnique({ where: { id: String(categoryId) }, select: { id: true, subcategories: { select: { name: true, sortOrder: true } } } });
  if (!category) return { ok: false, error: "Category not found." };
  if (category.subcategories.some((s) => s.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: `${name} is already in the list.` };
  await db.subcategory.create({ data: { categoryId: category.id, name, sortOrder: Math.max(-1, ...category.subcategories.map((s) => s.sortOrder)) + 1 } });
  refresh();
  return { ok: true };
}

/** Takes a size off the list. Orders already made keep their size. */
export async function removeSize(id: string): Promise<Result> {
  await requireRole("MASTER_ADMIN");
  await db.subcategory.deleteMany({ where: { id: String(id) } });
  refresh();
  return { ok: true };
}
