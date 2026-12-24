// Shared by the seller's product form (browser) and the save action (server).
import { z } from "zod";
import { checkProductionDays, madeByUsFields } from "./made-to-order";

// Adding a product (seller or catalog admin): four camera photos are a must for every colour.
export const REQUIRED_ANGLES = [
  { angle: "FRONT", label: "Front", hint: "Whole piece from the front" },
  { angle: "RIGHT", label: "Right side", hint: "Whole piece from the right" },
  { angle: "LEFT", label: "Left side", hint: "Whole piece from the left" },
  { angle: "ANGLED", label: "Isometric", hint: "From a front corner, showing top, front and side" },
] as const;

export const EXTRA_ANGLES = [
  { angle: "DETAIL", label: "Close-up / detail" },
  { angle: "ROOM", label: "Room view" },
  { angle: "BACK", label: "Back" },
  { angle: "OTHER", label: "Other" },
] as const;

// Publishing: the catalog admin's edited photos, 2 to 10 per colour, with these two always there.
export const CATALOG_REQUIRED_ANGLES = [
  { angle: "FRONT", label: "White background", hint: "Front of the piece on a plain white background" },
  { angle: "ROOM", label: "Room view", hint: "The piece set up in a room" },
] as const;
export const MIN_CATALOG_PHOTOS = CATALOG_REQUIRED_ANGLES.length; // 2
export const MAX_CATALOG_PHOTOS = 10;

/** Angles that hold one photo each per colour (a new one replaces the old); DETAIL and OTHER can repeat. */
export const SINGLE_ANGLES = new Set(["FRONT", "ROOM", "SIDE", "RIGHT", "LEFT", "BACK", "ANGLED"]);

export const ANGLE_LABEL: Record<string, string> = {
  FRONT: "Front",
  RIGHT: "Right side",
  LEFT: "Left side",
  ANGLED: "Isometric",
  ROOM: "Room view",
  SIDE: "Side",
  BACK: "Back",
  DETAIL: "Close-up / detail",
  OTHER: "Other",
};

export const MIN_PHOTOS_PER_COLOUR = REQUIRED_ANGLES.length; // 4
export const MAX_EXTRA_PHOTOS_PER_COLOUR = 4;
export const MAX_COLOURS = 10;

export const ANGLES = ["FRONT", "ROOM", "SIDE", "RIGHT", "LEFT", "BACK", "ANGLED", "DETAIL", "OTHER"] as const;
const angleEnum = z.enum(ANGLES);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Keep this under ${max} characters.` })
    .optional()
    .transform((v) => (v ? v : undefined));

const money = (label: string) =>
  z
    .number({ error: `Enter the ${label}.` })
    .positive({ error: `${label[0].toUpperCase() + label.slice(1)} must be more than 0.` })
    .max(10_000_000, { error: `${label} looks too high.` });

export const variantInput = z
  .object({
    colorName: z.string().trim().min(1, { error: "Enter the colour name." }).max(40),
    colorHex: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    quantity: z
      .number({ error: "Enter the quantity available (0 if none)." })
      .int({ error: "Quantity must be a whole number." })
      .min(0, { error: "Quantity can't be negative." })
      .max(10_000),
    images: z
      .array(z.object({ uploadId: z.string().min(1), angle: angleEnum }))
      .max(MIN_PHOTOS_PER_COLOUR + MAX_EXTRA_PHOTOS_PER_COLOUR, { error: "Too many photos for one colour." })
      // Checked on the array (not the object) so it reports even when other fields are invalid.
      .superRefine((images, ctx) => {
        const missing = REQUIRED_ANGLES.filter((a) => !images.some((i) => i.angle === a.angle));
        if (missing.length) {
          ctx.addIssue({
            code: "custom",
            message: `Add the ${missing.map((m) => m.label).join(", ")} photo${missing.length > 1 ? "s" : ""} (minimum ${MIN_PHOTOS_PER_COLOUR} angles).`,
          });
        }
      }),
  });

export const productInput = z
  .object({
    name: z.string().trim().min(3, { error: "Enter a suggested product name." }).max(120),
    categoryId: z.string().min(1, { error: "Choose a category." }),
    type: optionalText(60),
    size: optionalText(60),
    material: optionalText(80),
    description: optionalText(1000),
    ...madeByUsFields,
    mrp: money("MRP"),
    sellingPrice: money("selling price"),
    variants: z
      .array(variantInput)
      .min(1, { error: "Add at least one colour." })
      .max(MAX_COLOURS, { error: `Up to ${MAX_COLOURS} colours per product.` }),
  })
  .superRefine((v, ctx) => {
    checkProductionDays(v, ctx);
    if (v.sellingPrice > v.mrp) {
      ctx.addIssue({ code: "custom", path: ["sellingPrice"], message: "Selling price can't be more than the MRP." });
    }
    const seen = new Set<string>();
    v.variants.forEach((variant, i) => {
      const key = variant.colorName.trim().toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({ code: "custom", path: ["variants", i, "colorName"], message: "This colour is already added." });
      }
      seen.add(key);
    });
  });

export type ProductInput = z.infer<typeof productInput>;

/** Flattens zod issues to { "variants.0.images": "message" } — first message per field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    out[key] ??= issue.message;
  }
  return out;
}
