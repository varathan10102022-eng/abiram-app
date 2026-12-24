// Bulk product import from a spreadsheet (CSV downloaded from Google Sheets).
// Pure functions: used in the browser for the preview and again on the server before saving.

import { DEFAULT_PRODUCTION_DAYS, MAX_PRODUCTION_DAYS } from "./made-to-order";

export type ImportContext = {
  branches: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  /** Products already in the system, so a re-import doesn't create duplicates. */
  existing: { sku: string; name: string; categoryId: string }[];
};

export type ImportVariant = {
  row: number; // spreadsheet row number (header = 1)
  colorName: string;
  sizeLabel: string; // "" unless the product's rows have different sizes
  mrp: number;
  sellingPrice: number;
  qty: Record<string, number>; // branchId → quantity
  images: string[]; // photo file names as written in the sheet
};

export type ImportProduct = {
  rows: number[];
  name: string;
  categoryName: string;
  categoryId: string | null; // null = new category will be created
  type: string | null;
  size: string | null; // set when the product has one size
  material: string | null;
  description: string | null;
  /** Made in our workshop (orderable when out of stock), with the days to make one. */
  madeByUs: boolean;
  productionDays: number | null;
  /** Lowest price across sizes (shown as "from" on the website). */
  mrp: number;
  sellingPrice: number;
  /** True when sizes have different prices; each variant then keeps its own. */
  pricedBySize: boolean;
  variants: ImportVariant[];
  /** Photo file names this product needs (first one becomes the main photo). */
  images: string[];
  errors: string[];
  /** Set when the product already exists; it is skipped, not an error. */
  existingSku: string | null;
};

export type ImportPlan = {
  /** Problems with the whole file (wrong columns etc.). */
  fileErrors: string[];
  products: ImportProduct[];
  branchColumns: { branchId: string; branchName: string; header: string }[];
};

/** Parses CSV text (RFC 4180: quoted fields, "" escapes, CRLF or LF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** "Sofa", "sofas", "SOFAS " all match the "Sofas" category. */
/** Sizes keep fractions: "3 x 6½" and "3½ x 6½" are different. */
const sizeKey = (s: string) => s.toLowerCase().replace(/\s+/g, "");
const categoryKey = (s: string) => norm(s).replace(/s$/, "");
export const fileKey = (s: string) => s.trim().toLowerCase();
const stripExt = (s: string) => s.replace(/\.[a-z0-9]+$/i, "");

const COLUMNS = {
  category: ["category"],
  name: ["productname", "name", "product"],
  colour: ["colour", "color", "colourname", "colorname"],
  mrp: ["mrp"],
  price: ["sellingprice", "price", "offerprice", "saleprice"],
  type: ["type"],
  size: ["size", "dimensions"],
  material: ["material"],
  description: ["description", "details"],
  madeByUs: ["madebyus", "productionproduct", "production", "wemakeit"],
  days: ["daystomake", "productiondays", "makingdays"],
  image: ["image", "photo", "imagefile", "photofile", "imagename", "photoname"],
} as const;
type Column = keyof typeof COLUMNS;

/** Template header row, using the real branch names. */
export function templateHeaders(branches: { name: string }[]) {
  return [
    "Category",
    "Product name",
    "Colour",
    "MRP",
    "Selling price",
    "Type",
    "Size",
    "Material",
    "Description",
    "Made by us",
    "Days to make",
    ...branches.map((b) => `${b.name} qty`),
    "Image",
  ];
}

function money(raw: string): number | null {
  const v = raw.replace(/[₹,\s]|rs\.?/gi, "");
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

/**
 * Turns spreadsheet rows into products. Rows with the same category + product name
 * become one product; each row is one colour and/or size of it, with its own price and stock.
 * `photoNames` = selected photo names (lower-cased, with and without extension); null skips the check.
 */
export function buildImportPlan(table: string[][], ctx: ImportContext, photoNames: Set<string> | null): ImportPlan {
  const fileErrors: string[] = [];
  if (table.length < 2) {
    return { fileErrors: ["The file has no product rows. Fill the sheet and download it again as CSV."], products: [], branchColumns: [] };
  }

  const header = table[0].map((h) => norm(h));
  const col = {} as Record<Column, number>;
  for (const [key, names] of Object.entries(COLUMNS) as [Column, readonly string[]][]) {
    col[key] = header.findIndex((h) => names.includes(h));
  }
  const required = { category: "Category", name: "Product name", price: "Selling price", madeByUs: "Made by us", image: "Image" } as const;
  for (const [key, label] of Object.entries(required) as [keyof typeof required, string][]) {
    if (col[key] < 0) fileErrors.push(`Column "${label}" is missing.`);
  }

  const branchColumns = ctx.branches.flatMap((b) => {
    const bn = norm(b.name);
    const idx = header.findIndex((h) => h === bn || h === `${bn}qty` || h === `${bn}quantity` || h === `${bn}stock`);
    return idx >= 0 ? [{ branchId: b.id, branchName: b.name, header: table[0][idx].trim(), idx }] : [];
  });
  if (branchColumns.length === 0) {
    fileErrors.push(`No stock columns found. Add columns named ${ctx.branches.map((b) => `"${b.name} qty"`).join(" and ")}.`);
  }
  if (fileErrors.length) return { fileErrors, products: [], branchColumns: [] };

  const cell = (r: string[], c: Column) => (col[c] >= 0 ? (r[col[c]] ?? "").trim() : "");
  const categories = new Map(ctx.categories.map((c) => [categoryKey(c.name), c]));
  const existing = new Map(ctx.existing.map((p) => [`${p.categoryId}|${norm(p.name)}`, p.sku]));
  const products = new Map<string, ImportProduct>();
  const order: ImportProduct[] = [];
  const rowSize = new Map<ImportVariant, string>();

  for (let i = 1; i < table.length; i++) {
    const r = table[i];
    const rowNo = i + 1;
    const name = cell(r, "name").replace(/\s+/g, " ");
    const categoryName = cell(r, "category").replace(/\s+/g, " ");

    const key = `${categoryKey(categoryName)}|${norm(name)}`;
    let p = products.get(key);
    if (!p) {
      const cat = categories.get(categoryKey(categoryName)) ?? null;
      p = {
        rows: [],
        name,
        categoryName: cat?.name ?? categoryName,
        categoryId: cat?.id ?? null,
        type: cell(r, "type") || null,
        size: null,
        material: cell(r, "material") || null,
        description: cell(r, "description") || null,
        madeByUs: false,
        productionDays: null,
        mrp: NaN,
        sellingPrice: NaN,
        pricedBySize: false,
        variants: [],
        images: [],
        errors: [],
        existingSku: cat ? (existing.get(`${cat.id}|${norm(name)}`) ?? null) : null,
      };
      products.set(key, p);
      order.push(p);
      if (!name) p.errors.push(`Row ${rowNo}: product name is empty.`);
      if (!categoryName) p.errors.push(`Row ${rowNo}: category is empty.`);
      if (name.length > 120) p.errors.push(`Row ${rowNo}: product name is longer than 120 characters.`);
      // "Made by us" (Yes / No) and "Days to make" come from the product's first row.
      const made = norm(cell(r, "madeByUs"));
      if (["yes", "y", "true", "1"].includes(made)) {
        p.madeByUs = true;
        const raw = cell(r, "days");
        const days = raw === "" ? DEFAULT_PRODUCTION_DAYS : Number(raw);
        if (!Number.isInteger(days) || days < 1 || days > MAX_PRODUCTION_DAYS) {
          p.errors.push(`Row ${rowNo}: Days to make "${raw}" must be a whole number from 1 to ${MAX_PRODUCTION_DAYS}.`);
        } else p.productionDays = days;
      } else if (!["no", "n", "false", "0"].includes(made)) {
        p.errors.push(`Row ${rowNo}: Made by us must be Yes (we make it) or No (bought in).`);
      }
    }
    p.rows.push(rowNo);

    // Each row may have its own price (sizes); an empty price repeats the product's first row.
    const first = p.variants[0];
    let price = money(cell(r, "price"));
    let mrp = money(cell(r, "mrp"));
    if (price === null && first) {
      price = first.sellingPrice;
      if (mrp === null) mrp = first.mrp;
    }
    if (price === null) p.errors.push(`Row ${rowNo}: selling price is empty.`);
    else if (!(price > 0)) p.errors.push(`Row ${rowNo}: selling price "${cell(r, "price")}" is not a number.`);
    if (mrp !== null && !(mrp > 0)) p.errors.push(`Row ${rowNo}: MRP "${cell(r, "mrp")}" is not a number.`);
    else if (mrp !== null && price !== null && price > 0 && mrp < price) {
      p.errors.push(`Row ${rowNo}: MRP (${mrp}) is less than the selling price (${price}).`);
    }

    const colorName = (cell(r, "colour") || "Standard").replace(/\s+/g, " ").slice(0, 60);
    const size = cell(r, "size").replace(/\s+/g, " ").slice(0, 60);
    if (p.variants.some((v) => norm(v.colorName) === norm(colorName) && sizeKey(rowSize.get(v) ?? "") === sizeKey(size))) {
      const what = size ? `colour "${colorName}" in size "${size}"` : `colour "${colorName}"`;
      p.errors.push(`Row ${rowNo}: ${what} is listed twice for this product.`);
    }

    const qty: Record<string, number> = {};
    for (const bc of branchColumns) {
      const raw = (r[bc.idx] ?? "").trim();
      const n = raw === "" ? 0 : Number(raw);
      if (!Number.isInteger(n) || n < 0 || n > 100000) {
        p.errors.push(`Row ${rowNo}: ${bc.header} "${raw}" must be a whole number (0 or more).`);
        qty[bc.branchId] = 0;
      } else qty[bc.branchId] = n;
    }

    // Image: one or more file names, separated by ; (file names may contain commas)
    const images: string[] = [];
    for (const img of cell(r, "image").split(/[;|\n]+/).map((s) => s.trim()).filter(Boolean)) {
      if (photoNames && !photoNames.has(fileKey(img))) {
        p.errors.push(`Row ${rowNo}: photo "${img}" was not among the selected photos.`);
        continue;
      }
      images.push(img);
      if (!p.images.some((x) => fileKey(x) === fileKey(img))) p.images.push(img);
    }

    const v: ImportVariant = { row: rowNo, colorName, sizeLabel: "", mrp: mrp ?? price ?? NaN, sellingPrice: price ?? NaN, qty, images };
    rowSize.set(v, size);
    p.variants.push(v);
  }

  for (const p of order) {
    if (p.images.length === 0 && !p.errors.some((e) => e.includes("photo"))) {
      p.errors.push(`Row ${p.rows[0]}: no photo. Put the photo's file name in the Image column.`);
    }
    // One size → a product detail. Several → each row is a size option.
    const sizes = new Set(p.variants.map((v) => sizeKey(rowSize.get(v) ?? "")));
    if (sizes.size > 1) {
      for (const v of p.variants) {
        v.sizeLabel = rowSize.get(v) ?? "";
        if (!v.sizeLabel) p.errors.push(`Row ${v.row}: size is empty, but other rows of this product have sizes.`);
      }
    } else p.size = rowSize.get(p.variants[0]) || null;

    const priced = p.variants.filter((v) => v.sellingPrice > 0);
    if (priced.length) {
      const cheapest = priced.reduce((a, b) => (b.sellingPrice < a.sellingPrice ? b : a));
      p.sellingPrice = cheapest.sellingPrice;
      p.mrp = cheapest.mrp;
      p.pricedBySize = priced.some((v) => v.sellingPrice !== cheapest.sellingPrice || v.mrp !== cheapest.mrp);
      if (p.pricedBySize && sizes.size <= 1) {
        p.errors.push(`Rows ${p.rows.join(", ")}: prices differ but the sizes are the same. Different prices need different sizes.`);
      }
    }
  }

  return {
    fileErrors,
    products: order,
    branchColumns: branchColumns.map((b) => ({ branchId: b.branchId, branchName: b.branchName, header: b.header })),
  };
}

/**
 * Resolves the Image cell to one of the selected files. "sofa-blue" matches "sofa-blue.jpg".
 * Returns a map from lower-cased sheet name → actual file key.
 */
export function matchPhotoNames(fileNames: string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const f of fileNames) {
    const k = fileKey(f);
    map.set(k, k);
    const bare = stripExt(k);
    if (!map.has(bare)) map.set(bare, k);
  }
  return map;
}
