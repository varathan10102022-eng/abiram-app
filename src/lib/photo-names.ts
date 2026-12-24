// File naming for the catalog photo workflow — shared by the zip download (server) and the
// bulk upload of edited photos (browser), so an edited file can be matched back to its slot.
//
//   SOF-0005 3 seater sofa with headrest/            ← zip folder
//     blue-and-white/
//       SOF-0005_blue-and-white_1-front.jpg
//       SOF-0005_blue-and-white_3-right.jpg
//       SOF-0005_blue-and-white_4-left.jpg
//       SOF-0005_blue-and-white_5-angled.jpg      (isometric)
//       SOF-0005_blue-and-white_8-detail-1.jpg

export type PhotoAngle = "FRONT" | "ROOM" | "SIDE" | "RIGHT" | "LEFT" | "BACK" | "ANGLED" | "DETAIL" | "OTHER";

const ANGLE_ORDER: Record<PhotoAngle, number> = { FRONT: 1, ROOM: 2, RIGHT: 3, LEFT: 4, ANGLED: 5, SIDE: 6, BACK: 7, DETAIL: 8, OTHER: 9 };

export function slug(s: string) {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "x"
  );
}

/** Safe as a Windows/macOS folder or file name. */
export function safeName(s: string, max = 80) {
  const cleaned = s
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");
  return cleaned.slice(0, max).trim() || "product";
}

export function productFolderName(sku: string, name: string) {
  return safeName(`${sku} ${name}`);
}

/** e.g. SOF-0005_blue-and-white_1-front  (extras get -1, -2…) */
export function photoBaseName(sku: string, colorName: string, angle: PhotoAngle, extraIndex?: number) {
  const angleName = angle.toLowerCase() + (extraIndex ? `-${extraIndex}` : "");
  return `${sku}_${slug(colorName)}_${ANGLE_ORDER[angle]}-${angleName}`;
}

/**
 * Works out which colour and angle an edited file belongs to from its file name.
 * Tolerates AI tools adding words ("…_front_edited_v2.png") or changing the extension.
 */
export function matchPhotoFile(
  fileName: string,
  variants: { id: string; colorName: string }[],
): { variantId: string; angle: PhotoAngle } | { error: string } {
  const base = slug(fileName.replace(/\.[a-z0-9]+$/i, ""));
  const tokens = new Set(base.split("-"));

  let angle: PhotoAngle | null = null;
  if (tokens.has("front")) angle = "FRONT";
  else if (tokens.has("room")) angle = "ROOM";
  else if (tokens.has("right")) angle = "RIGHT";
  else if (tokens.has("left")) angle = "LEFT";
  else if (tokens.has("side")) angle = "SIDE";
  else if (tokens.has("back")) angle = "BACK";
  else if (tokens.has("angled") || tokens.has("angle") || tokens.has("isometric") || tokens.has("45")) angle = "ANGLED";
  else if (tokens.has("detail") || tokens.has("closeup")) angle = "DETAIL";
  if (!angle) return { error: "name doesn't say front, room, right, left, angled, back or detail" };

  // Longest colour name found in the file name wins ("dark-walnut" over "walnut").
  const hit = variants
    .map((v) => ({ v, s: slug(v.colorName) }))
    .filter(({ s }) => `-${base}-`.includes(`-${s}-`))
    .sort((a, b) => b.s.length - a.s.length)[0];
  if (hit) return { variantId: hit.v.id, angle };
  if (variants.length === 1) return { variantId: variants[0].id, angle };
  return { error: "name doesn't include the colour" };
}
