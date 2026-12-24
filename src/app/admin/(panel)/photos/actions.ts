"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { formatBytes } from "@/lib/format";
import { deleteOriginals, getPhotoStorage } from "@/lib/photo-cleanup";

/**
 * Master admin: permanently deletes the full-size seller photos of approved products. The list is
 * worked out again here; `files` and `bytes` are what the admin was shown and agreed to.
 */
export async function deleteOldPhotos(files: number, bytes: number): Promise<{ ok: boolean; message: string }> {
  await requireRole("MASTER_ADMIN");
  try {
    const { clearable, clearTotal } = await getPhotoStorage();
    if (clearTotal.files === 0 || clearTotal.files !== files || clearTotal.bytes !== bytes) {
      refresh();
      return { ok: false, message: "The list has changed, so nothing was deleted. Check the new numbers and try again." };
    }
    await deleteOriginals(clearable.flatMap((p) => p.paths));
  } catch (e) {
    console.error("Deleting old seller photos failed", e);
    refresh();
    return { ok: false, message: "Could not delete all the photos. Check what is left below and try again." };
  }
  refresh();
  return { ok: true, message: `Deleted ${files} old photo${files === 1 ? "" : "s"} and freed ${formatBytes(bytes)}.` };
}
