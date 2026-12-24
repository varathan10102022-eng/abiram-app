"use client";

import { useEffect, useRef, useState } from "react";
import { smallPhoto } from "@/lib/photo-small";
import type { CountCategory } from "@/lib/stock-count-list";
import type { StockRow } from "@/lib/stock-sheet";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

const CHOICES = [
  ["photo", "Photo"],
  ["bigPhoto", "Big photos (uses more paper)"],
  ["qty", "Quantity in system"],
  ["rate", "Rate"],
  ["inStock", "Only items in stock"],
  ["newPage", "Start each category on a new page"],
] as const;
type Choice = (typeof CHOICES)[number][0];

// Pages are laid out here, not left to the browser: Safari cuts table rows in half at the end of a page
// and doesn't repeat headings. Heights in mm. An A4 page with 10 mm margins has 277, less 8 for the page's
// title line. Safari prints about 7% larger than asked and browsers may add their own header, so leave room.
const PAGE = 236;
const HEAD = 15; // category name and column names, with the gap above
const SUB = 6;

type Line = { sub: string } | { row: StockRow; no: number };
type Block = { id: string; name: string; continued: boolean; lines: Line[] };

function toPages(categories: CountCategory[], rowHeight: number, newPageEach: boolean): Block[][] {
  const pages: Block[][] = [];
  let used = PAGE; // full, so the first category opens a page
  let no = 0;
  const open = (c: CountCategory, continued: boolean, fresh: boolean) => {
    if (fresh) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1].push({ id: c.id, name: c.name, continued, lines: [] });
    used += HEAD;
  };
  for (const c of categories) {
    // Never a heading alone at the bottom: it needs room for its first item too.
    open(c, false, newPageEach || used + HEAD + SUB + rowHeight > PAGE);
    for (const s of c.subs) {
      s.rows.forEach((row, i) => {
        const title = i === 0 && s.name !== "";
        if (used + (title ? SUB : 0) + rowHeight > PAGE) {
          open(c, true, true);
        }
        const lines = pages[pages.length - 1].at(-1)!.lines;
        if (s.name && (title || lines.length === 0)) {
          lines.push({ sub: s.name });
          used += SUB;
        }
        lines.push({ row, no: ++no });
        used += rowHeight;
      });
    }
  }
  return pages;
}

export function PrintPaper({ branchName, categories, printedAt }: { branchName: string; categories: CountCategory[]; printedAt: string }) {
  const [on, setOn] = useState<Record<Choice, boolean>>({ photo: true, bigPhoto: false, qty: true, rate: true, inStock: false, newPage: false });
  const [skipped, setSkipped] = useState<string[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(0);
  const paper = useRef<HTMLDivElement>(null);

  const shown = categories
    .filter((c) => !skipped.includes(c.id))
    .map((c) => ({ ...c, subs: c.subs.map((s) => ({ ...s, rows: s.rows.filter((r) => !on.inStock || r.total > 0) })).filter((s) => s.rows.length > 0) }))
    .filter((c) => c.subs.length > 0);
  const rows = shown.flatMap((c) => c.subs.flatMap((s) => s.rows));
  const rowHeight = on.photo ? (on.bigPhoto ? 28 : 16) : 13;
  const pages = toPages(shown, rowHeight, on.newPage);
  const columns = 4 + Number(on.photo) + Number(on.qty) + Number(on.rate);

  // Printing before the photos arrive leaves blank boxes, so the button waits for them.
  useEffect(() => {
    const check = () => setLoadingPhotos([...(paper.current?.querySelectorAll("img") ?? [])].filter((i) => !i.complete).length);
    check();
    const t = setInterval(check, 400);
    return () => clearInterval(t);
  }, []);

  return (
    <div>
      <section className="mb-6 space-y-4 rounded-xl border border-border bg-surface p-4 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold">Print stock paper: {branchName}</h1>
          <p className="mt-1 text-sm text-muted">Choose what to print. The paper is in the same order as the Stock count page, so the numbers are quick to enter afterwards.</p>
        </div>
        <fieldset>
          <legend className="mb-1 font-medium">Show on the paper</legend>
          <div className="grid gap-x-6 sm:grid-cols-2">
            {CHOICES.map(([k, label]) => (
              <label key={k} className={`flex min-h-11 items-center gap-3 ${k === "bigPhoto" && !on.photo ? "opacity-50" : ""}`}>
                <input type="checkbox" checked={on[k]} disabled={k === "bigPhoto" && !on.photo} onChange={(e) => setOn((o) => ({ ...o, [k]: e.target.checked }))} className="h-5 w-5 accent-brand" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 font-medium">Categories</legend>
          <p className="flex gap-4 text-sm">
            <button type="button" onClick={() => setSkipped([])} className="min-h-10 font-medium text-brand hover:underline">Choose all</button>
            <button type="button" onClick={() => setSkipped(categories.map((c) => c.id))} className="min-h-10 font-medium text-brand hover:underline">Clear all</button>
          </p>
          <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
            {categories.map((c) => (
              <label key={c.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!skipped.includes(c.id)}
                  onChange={(e) => setSkipped((s) => (e.target.checked ? s.filter((x) => x !== c.id) : [...s, c.id]))}
                  className="h-5 w-5 shrink-0 accent-brand"
                />
                <span>{c.name} <span className="text-muted">({c.total})</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <button
          type="button"
          disabled={rows.length === 0 || loadingPhotos > 0}
          onClick={() => window.print()}
          className="min-h-12 w-full rounded-lg bg-brand px-6 text-base font-semibold text-white hover:bg-brand-strong disabled:opacity-60 sm:w-auto"
        >
          {loadingPhotos > 0 ? `Loading photos… ${loadingPhotos} left` : `🖨 Print ${rows.length} item${rows.length === 1 ? "" : "s"} · ${pages.length} page${pages.length === 1 ? "" : "s"}`}
        </button>
      </section>

      <h2 className="mb-2 text-sm font-medium text-muted print:hidden">Preview</h2>
      <div className="overflow-x-auto rounded-xl border border-border bg-white p-3 text-black print:overflow-visible print:rounded-none print:border-0 print:p-0">
        <div ref={paper} className="min-w-[190mm] text-[11px] leading-tight print:min-w-0">
          {pages.map((blocks, p) => (
            <div key={p} className={p > 0 ? "break-before-page border-t-2 border-dashed border-neutral-300 pt-4 max-print:mt-6 print:border-0 print:pt-0" : ""}>
              <div className="flex h-[8mm] items-start justify-between gap-4">
                <p>
                  <b className="text-[14px]">Stock count: {branchName}</b> · Printed {printedAt}
                </p>
                <p className="whitespace-nowrap">
                  {p === 0 && "Counted by ______________ Date __________ · "}Page {p + 1} of {pages.length}
                </p>
              </div>
              {blocks.map((b, i) => (
                <table key={b.id} className={`w-full table-fixed border-collapse ${i > 0 ? "mt-[2mm]" : ""}`}>
                  <colgroup>
                    <col className="w-[9mm]" />
                    {on.photo && <col style={{ width: on.bigPhoto ? "34mm" : "20mm" }} />}
                    <col />
                    {on.rate && <col className="w-[21mm]" />}
                    {on.qty && <col className="w-[12mm]" />}
                    <col className="w-[19mm]" />
                    <col className="w-[36mm]" />
                  </colgroup>
                  <thead>
                    <tr className="h-[7mm]">
                      <th colSpan={columns} className="border border-black bg-neutral-200 px-2 text-left text-[13px]">
                        {b.name}
                        {b.continued && <span className="text-[11px] font-normal"> (continued)</span>}
                      </th>
                    </tr>
                    <tr className="h-[6mm] text-left">
                      <th className="border border-neutral-500 px-1">No.</th>
                      {on.photo && <th className="border border-neutral-500 px-1">Photo</th>}
                      <th className="border border-neutral-500 px-1.5">SKU and product</th>
                      {on.rate && <th className="border border-neutral-500 px-1.5 text-right">Rate</th>}
                      {on.qty && <th className="border border-neutral-500 px-1.5 text-right">Qty</th>}
                      <th className="border border-neutral-500 px-1.5">Counted</th>
                      <th className="border border-neutral-500 px-1.5">New SKU / note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.lines.map((l) =>
                      "sub" in l ? (
                        <tr key={`sub ${l.sub}`} className="h-[6mm]">
                          <td colSpan={columns} className="border border-neutral-500 bg-neutral-100 px-2 font-semibold">{l.sub}</td>
                        </tr>
                      ) : (
                        <tr key={l.row.variantId} style={{ height: `${rowHeight}mm` }}>
                          <td className="border border-neutral-500 text-center tabular-nums">{l.no}</td>
                          {on.photo && (
                            <td className="border border-neutral-500 p-0">
                              {l.row.imageUrl && (
                                // eslint-disable-next-line @next/next/no-img-element -- photos served from /media
                                <img src={smallPhoto(l.row.imageUrl)} alt="" className="mx-auto object-contain" style={{ height: `${rowHeight - 2}mm`, width: on.bigPhoto ? "32mm" : "18mm" }} />
                              )}
                            </td>
                          )}
                          <td className="border border-neutral-500 px-1.5">
                            <b className="font-mono text-[12px]">{l.row.sku}</b>
                            {/* Photo rows have room for the colour and size on their own line; the shorter ones don't. */}
                            {l.row.colorName !== "Standard" && <span className={on.photo ? "block truncate" : ""}>{on.photo ? "" : " · "}{l.row.colorName}</span>}
                            <span className="line-clamp-2">{l.row.name}</span>
                          </td>
                          {on.rate && <td className="whitespace-nowrap border border-neutral-500 px-1.5 text-right tabular-nums">{rupees.format(l.row.sellingPrice)}</td>}
                          {on.qty && <td className="border border-neutral-500 px-1.5 text-right text-[13px] font-bold tabular-nums">{l.row.total}</td>}
                          <td className="border border-neutral-500" />
                          <td className="border border-neutral-500" />
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              ))}
            </div>
          ))}
          {rows.length === 0 && <p className="py-6 text-center">Choose at least one category that has items.</p>}
        </div>
      </div>
    </div>
  );
}
