// Product variants = colour (+ optional size). Safe to import in client components.

/** "Blue", "3 x 6½ ft" or "Blue · 3 x 6½ ft". */
export function variantLabel(v: { colorName: string; sizeLabel?: string | null }) {
  const size = v.sizeLabel?.trim();
  if (!size) return v.colorName;
  return v.colorName === "Standard" ? size : `${v.colorName} · ${size}`;
}
