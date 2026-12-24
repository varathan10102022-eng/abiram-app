import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_UPLOAD_BYTES, UploadError, saveProductPhoto } from "@/lib/storage";

const UPLOAD_ROLES = new Set(["SELLER", "CATALOG_ADMIN", "MASTER_ADMIN", "ACCOUNTANT", "PRODUCTION"]); // accountants: photos of vendor bills; production: semi-finished stock photos

/** Uploads one product photo. Body: multipart form with a "file" field. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  if (!UPLOAD_ROLES.has(user.role)) return Response.json({ error: "Not allowed." }, { status: 403 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) {
    return Response.json({ error: "Photo is larger than 30 MB." }, { status: 413 });
  }

  let file: FormDataEntryValue | null;
  let customOrder = false;
  try {
    const form = await request.formData();
    file = form.get("file");
    customOrder = form.get("purpose") === "custom-order";
  } catch {
    return Response.json({ error: "Upload was interrupted. Please try again." }, { status: 400 });
  }
  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ error: "No photo received." }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return Response.json({ error: "Photo is larger than 30 MB." }, { status: 413 });
  }

  try {
    // Seller photos keep the full-resolution original for the catalog admin to edit. Photos for a custom
    // order (a customer's reference, the measurement sheet) are only looked at: no original, and smaller ones are fine.
    const saved = await saveProductPhoto(Buffer.from(await file.arrayBuffer()), { keepOriginal: user.role === "SELLER" && !customOrder, minSide: customOrder ? 300 : undefined });
    const upload = await db.mediaUpload.create({
      data: {
        userId: user.id,
        path: saved.path,
        mimeType: "image/webp",
        sizeBytes: saved.sizeBytes,
        width: saved.width,
        height: saved.height,
        originalName: file.name.slice(0, 200),
        originalPath: saved.original?.path,
        originalMimeType: saved.original?.mimeType,
        originalSizeBytes: saved.original?.sizeBytes,
        originalWidth: saved.original?.width,
        originalHeight: saved.original?.height,
      },
    });
    return Response.json({ id: upload.id, url: saved.url, width: saved.width, height: saved.height });
  } catch (e) {
    if (e instanceof UploadError) return Response.json({ error: e.message }, { status: 422 });
    console.error("Photo upload failed", e);
    return Response.json({ error: "Could not save the photo. Please try again." }, { status: 500 });
  }
}
