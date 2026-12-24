// Shared by the custom order form (browser) and its actions (server) — no server-only imports.
import { z } from "zod";
import { isValidMobile } from "./roles";

export const MAX_REFERENCE_PHOTOS = 6;
export const MAX_MEASUREMENT_PHOTOS = 3;
export const MAX_CUSTOM_DAYS = 180;

export const cleanMobile = (s: string) => s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");

const photos = (max: number, missing: string) =>
  z.array(z.string().min(1)).min(1, { error: missing }).max(max, { error: `Up to ${max} photos.` });

export const customOrderInput = z.object({
  categoryId: z.string().min(1, { error: "Choose the product category." }),
  size: z.string().trim().min(1, { error: "Choose the size, or type it." }).max(60),
  quantity: z.number({ error: "Enter how many pieces." }).int().min(1, { error: "Enter how many pieces." }).max(99),
  price: z.number({ error: "Enter the price agreed with the customer." }).finite().positive({ error: "Enter the price agreed with the customer." }).max(10_000_000),
  notes: z.string().trim().max(500),
  customerName: z.string().trim().min(2, { error: "Enter the customer's name." }).max(80),
  customerMobile: z.string().transform(cleanMobile).refine(isValidMobile, { error: "Enter a 10-digit mobile number." }),
  customerAddress: z.string().trim().max(300),
  references: photos(MAX_REFERENCE_PHOTOS, "Add the customer's reference photo."),
  measurements: photos(MAX_MEASUREMENT_PHOTOS, "Add the photo of the signed measurement sheet."),
  signed: z.literal(true, { error: "Confirm that the customer has signed the measurement sheet." }),
});

export type CustomOrderStatusName = "PRODUCTION_REVIEW" | "CATALOG_REVIEW" | "APPROVED" | "RETURNED" | "CANCELLED";

export const CUSTOM_STATUS: Record<CustomOrderStatusName, { label: string; tone: string }> = {
  PRODUCTION_REVIEW: { label: "Waiting for production", tone: "bg-amber-50 text-amber-900 ring-amber-200" },
  CATALOG_REVIEW: { label: "Waiting for catalog admin", tone: "bg-sky-50 text-sky-800 ring-sky-200" },
  APPROVED: { label: "Approved", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  RETURNED: { label: "Sent back", tone: "bg-red-50 text-red-800 ring-red-200" },
  CANCELLED: { label: "Cancelled", tone: "bg-stone-100 text-stone-700 ring-stone-200" },
};
