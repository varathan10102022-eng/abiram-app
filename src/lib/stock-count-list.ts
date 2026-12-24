// The counting order, shared by the phone page and the printed paper so both read top to bottom the
// same way: category → sub-category → product name. Safe to import in client components.
import type { StockGroup, StockRow } from "./stock-sheet";

export type CountSub = { name: string; rows: StockRow[] }; // name "" = the category has no sub-categories
export type CountCategory = { id: string; name: string; subs: CountSub[]; total: number };

const OTHER = "Other models";
const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** "4-seater", "4 Seater · 3 x 5" → "4 Seater"; "Bed cum sofa" as it is; "" when nothing useful was filled in. */
function subOf(r: StockRow, categoryName: string) {
  for (const raw of [r.type, r.size]) {
    const text = raw?.trim();
    if (!text) continue;
    const seats = text.match(/(\d+)\s*-?\s*seater/i);
    if (seats) return `${seats[1]} Seater`;
    // A type that only repeats the category ("Cot" in Cots) says nothing.
    const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/s$/, "");
    if (plain(text) !== plain(categoryName)) return text;
  }
  return "";
}

/** Sub-categories come from each product's type, else its size. One-off values go under "Other models". */
export function countingOrder(groups: StockGroup[]): CountCategory[] {
  return groups.map((g) => {
    const label = new Map<string, string>(); // key → the spelling first seen
    const products = new Map<string, Set<string>>();
    const keyOf = (r: StockRow) => subOf(r, g.categoryName).toLowerCase();
    for (const r of g.rows) {
      const k = keyOf(r);
      if (!k) continue;
      if (!label.has(k)) label.set(k, subOf(r, g.categoryName));
      products.set(k, (products.get(k) ?? new Set()).add(r.productId));
    }
    const subs = new Map<string, StockRow[]>();
    for (const r of g.rows) {
      const k = keyOf(r);
      const name = (products.get(k)?.size ?? 0) > 1 ? label.get(k)! : OTHER;
      subs.set(name, [...(subs.get(name) ?? []), r]);
    }
    const list = [...subs]
      .sort(([a], [b]) => Number(a === OTHER) - Number(b === OTHER) || byName.compare(a, b))
      // Stable sort: a product's colours and sizes keep their own order.
      .map(([name, rows]) => ({ name, rows: [...rows].sort((a, b) => byName.compare(a.name, b.name) || byName.compare(a.productSku, b.productSku)) }));
    if (list.length === 1 && list[0].name === OTHER) list[0].name = "";
    return { id: g.categoryId, name: g.categoryName, subs: list, total: g.rows.length };
  });
}
