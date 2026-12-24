// Browser-side helper: uploads one photo to /api/uploads.
const MAX_FILE_BYTES = 30 * 1024 * 1024;
// Vercel refuses requests over 4.5 MB, so bigger photos are shrunk here first.
const MAX_SEND_BYTES = 4 * 1024 * 1024;
const MAX_SIDE = 4000; // px — still plenty for catalog editing

export async function uploadPhoto(file: File, purpose?: "custom-order"): Promise<{ id: string; url: string }> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo (JPG, PNG or WebP).");
  if (file.size > MAX_FILE_BYTES) throw new Error("Photo is larger than 30 MB.");
  const body = new FormData();
  body.append("file", file.size > MAX_SEND_BYTES ? await shrink(file) : file);
  if (purpose) body.append("purpose", purpose);
  const res = await fetch("/api/uploads", { method: "POST", body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error ?? (res.status === 413 ? "Photo is too large. Please use a smaller photo." : "Upload failed. Please try again."));
  }
  return data;
}

/** Re-encodes a big photo as JPEG (turned the right way up), lowering quality until it fits. */
async function shrink(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file; // the browser can't read it (e.g. HEIC on some phones) — let the server decide
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (const quality of [0.9, 0.82, 0.72, 0.6]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (blob && blob.size <= MAX_SEND_BYTES) {
      return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
    }
  }
  return file;
}
