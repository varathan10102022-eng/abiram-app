import Link from "next/link";
import { countIncomingInTransit } from "@/lib/challans";
import { getRecentStockChanges, type StockFilters, type StockSheet } from "@/lib/stock-sheet";
import { humanize } from "@/lib/format";
import { variantLabel } from "@/lib/variants";
import { PrintButton } from "./print-button";
import { StockTable } from "./stock-table";
import { BulkEditTable } from "./bulk-edit-table";

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export async function StockSheetView({
  basePath,
  filters,
  sheet,
  editableBranchId,
  showValues,
  ownBranchId,
  admin = false,
  percent = 0,
  startEditing = false,
  branchTabs = false,
}: {
  basePath: string;
  filters: StockFilters;
  sheet: StockSheet;
  editableBranchId: string | null;
  showValues: boolean;
  ownBranchId: string | null;
  /** Master admin: can edit whichever single branch is selected; no transfers from here. */
  admin?: boolean;
  percent?: number;
  /** Master admin: bulk edit of price and quantity for the chosen showroom (the "Bulk edit" button sets ?edit=1). */
  startEditing?: boolean;
  /** Sellers: one showroom at a time, as tabs (theirs first) — no "all branches". */
  branchTabs?: boolean;
}) {
  const bulk = admin && startEditing && filters.branchId !== null;
  const keep = (editBranch?: string) => {
    const p = new URLSearchParams();
    const branch = editBranch ?? filters.branchId;
    if (branch) p.set("branch", branch);
    if (filters.categoryId) p.set("category", filters.categoryId);
    if (filters.q) p.set("q", filters.q);
    if (filters.show !== "all") p.set("show", filters.show);
    if (editBranch) p.set("edit", "1");
    const s = p.toString();
    return `${basePath}${s ? `?${s}` : ""}`;
  };
  const [recent, incoming] = await Promise.all([
    getRecentStockChanges(filters.branchId),
    editableBranchId && !admin ? countIncomingInTransit(editableBranchId) : Promise.resolve(0),
  ]);
  const branchLabel = filters.branchId ? (sheet.branches[0]?.name ?? "Branch") : "All branches";
  const categoryLabel = sheet.categories.find((c) => c.id === filters.categoryId)?.name ?? "All categories";
  const select = "rounded-lg border border-border bg-surface px-3 py-2 text-sm";

  return (
    <div className="print-landscape">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold">Stock sheet</h1>
          <p className="mt-1 text-sm text-muted">
            Published products, one row per colour.{" "}
            {bulk
              ? `Bulk edit: change the price and ${sheet.branches[0]?.name ?? "this showroom"}'s quantity in the boxes, then Save at the bottom.`
              : admin
              ? "Bulk edit changes prices and quantities." +
                " At 0 in every showroom a product shows on the website as Out of stock (for reference, can't be ordered). Under each product name you can also set Out of stock, Not available (hidden), Edit it, or Delete it for good."
              : editableBranchId
                ? "Quantities are updated by the catalog admin."
                : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {admin && (
            <>
              <Link href="/admin/import" className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">
                ⬆ Bulk import
              </Link>
            </>
          )}
          {editableBranchId && !admin && (
            <Link
              href="/seller/transfers/new"
              className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft"
            >
              🚚 New delivery challan
            </Link>
          )}
          {/* Master admin: always here. Quantities are counted per showroom, so pick which one. */}
          {admin && !bulk &&
            (editableBranchId ? (
              <Link href={keep(editableBranchId)} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
                ✎ Bulk edit
              </Link>
            ) : (
              <details className="relative">
                <summary className="cursor-pointer list-none rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong [&::-webkit-details-marker]:hidden">
                  ✎ Bulk edit ▾
                </summary>
                <div className="absolute right-0 z-20 mt-1 min-w-48 overflow-hidden rounded-lg border border-border bg-surface shadow-lg">
                  <p className="px-3 pt-2 text-xs text-muted">Which showroom?</p>
                  {sheet.allBranches.map((b) => (
                    <Link key={b.id} href={keep(b.id)} className="block px-3 py-2 text-sm hover:bg-brand-soft">
                      {b.name}
                    </Link>
                  ))}
                </div>
              </details>
            ))}
          <PrintButton />
        </div>
      </div>

      {incoming > 0 && (
        <p className="mb-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200 print:hidden">
          {incoming} delivery{incoming === 1 ? " is" : "ies are"} on the way to your branch and not yet in this stock.{" "}
          <Link href="/seller/transfers?tab=in" className="font-medium underline">
            Mark received
          </Link>{" "}
          when it arrives.
        </p>
      )}

      {/* Printed header */}
      <div className="mb-3 hidden print:block">
        <h1 className="text-lg font-bold">Stock sheet — {branchLabel}</h1>
        <p className="text-xs">
          {categoryLabel}
          {filters.q && ` · search "${filters.q}"`}
          {filters.show !== "all" && ` · ${filters.show === "in" ? "in stock only" : "out of stock only"}`} · printed{" "}
          {dateTime.format(new Date())}
        </p>
      </div>

      {branchTabs && (
        <nav aria-label="Showroom" className="mb-4 flex gap-2 overflow-x-auto print:hidden">
          {[...sheet.allBranches]
            .sort((a, b) => Number(b.id === ownBranchId) - Number(a.id === ownBranchId))
            .map((b) => {
              const p = new URLSearchParams();
              if (b.id !== ownBranchId) p.set("branch", b.id);
              if (filters.categoryId) p.set("category", filters.categoryId);
              if (filters.q) p.set("q", filters.q);
              if (filters.show !== "all") p.set("show", filters.show);
              const active = b.id === filters.branchId;
              return (
                <Link
                  key={b.id}
                  href={`${basePath}${p.size ? `?${p}` : ""}`}
                  aria-current={active ? "page" : undefined}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ring-1 ${
                    active ? "bg-brand text-white ring-brand" : "bg-surface text-foreground ring-border hover:bg-brand-soft"
                  }`}
                >
                  {b.name}
                  {b.id === ownBranchId ? " (mine)" : ""}
                </Link>
              );
            })}
        </nav>
      )}
      {branchTabs && filters.branchId !== ownBranchId && (
        <p className="mb-4 rounded-lg bg-sky-50 px-4 py-3 text-sm text-sky-900 ring-1 ring-sky-200 print:hidden">
          Viewing {branchLabel}&apos;s stock. To get a piece from here, ask {branchLabel} to send it on a delivery challan.
        </p>
      )}

      <form key={`${filters.branchId}-${bulk}`} method="get" action={basePath} className="mb-5 flex flex-wrap items-end gap-3 print:hidden">
        {bulk && <input type="hidden" name="edit" value="1" />}
        {branchTabs ? (
          <input type="hidden" name="branch" value={filters.branchId ?? ""} />
        ) : (
        <label className="space-y-1">
          <span className="block text-xs text-muted">Branch</span>
          <select name="branch" defaultValue={filters.branchId ?? "all"} className={select}>
            <option value="all">All branches</option>
            {sheet.allBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
                {b.id === ownBranchId ? " (mine)" : ""}
              </option>
            ))}
          </select>
        </label>
        )}
        <label className="space-y-1">
          <span className="block text-xs text-muted">Category</span>
          <select name="category" defaultValue={filters.categoryId ?? ""} className={select}>
            <option value="">All categories</option>
            {sheet.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-muted">Show</span>
          <select name="show" defaultValue={filters.show} className={select}>
            <option value="all">All items</option>
            <option value="in">In stock</option>
            <option value="out">Out of stock</option>
          </select>
        </label>
        <label className="min-w-40 flex-1 space-y-1">
          <span className="block text-xs text-muted">Search</span>
          <input name="q" defaultValue={filters.q} placeholder="Name, SKU or colour" className={`${select} w-full`} />
        </label>
        <button className="rounded-lg border border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand-soft">Apply</button>
        <Link href={basePath} className="py-2 text-sm text-muted hover:underline">Reset</Link>
      </form>

      {bulk && sheet.branches[0] ? (
        <BulkEditTable groups={sheet.groups} branch={sheet.branches[0]} percent={percent} doneHref={keep().replace(/[?&]edit=1/, "")} />
      ) : (
        <StockTable
          groups={sheet.groups}
          branches={sheet.branches}
          editableBranchId={editableBranchId}
          showValues={showValues}
          transferBasePath={editableBranchId && !admin ? "/seller/transfers/new" : null}
          canSetAvailability={admin}
        />
      )}

      <section className="mt-10 print:hidden">
        <h2 className="mb-3 text-lg font-semibold">Recent stock changes{filters.branchId ? ` — ${branchLabel}` : ""}</h2>
        {recent.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface p-4 text-sm text-muted">No manual changes yet.</p>
        ) : (
          <>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface md:hidden">
            {recent.map((m) => (
              <li key={m.id} className="p-3 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{m.product.name}</span>
                  <span className={`whitespace-nowrap tabular-nums ${m.change > 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {m.quantityBefore} → {m.quantityAfter} ({m.change > 0 ? "+" : ""}
                    {m.change})
                  </span>
                </div>
                <p className="text-xs text-muted">
                  {variantLabel(m.variant)} · {m.branch.name} · {humanize(m.reason)}
                  {m.note && ` · ${m.note}`}
                </p>
                <p className="text-xs text-muted">
                  {dateTime.format(m.createdAt)} · {m.user?.name ?? "Website order"}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-xl border border-border bg-surface md:block">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-border bg-brand-soft/50 text-left text-muted">
                <tr>
                  <th className="px-3 py-2">When</th>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Branch</th>
                  <th className="px-3 py-2 text-right">Change</th>
                  <th className="px-3 py-2">Reason</th>
                  <th className="px-3 py-2">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recent.map((m) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap px-3 py-2 text-muted">{dateTime.format(m.createdAt)}</td>
                    <td className="px-3 py-2">
                      {m.product.name} <span className="text-muted">· {variantLabel(m.variant)}</span>
                      <span className="block font-mono text-xs text-muted">{m.variant.sku}</span>
                    </td>
                    <td className="px-3 py-2">{m.branch.name}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                      {m.quantityBefore} → {m.quantityAfter}{" "}
                      <span className={m.change > 0 ? "text-emerald-700" : "text-red-700"}>
                        ({m.change > 0 ? "+" : ""}
                        {m.change})
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {humanize(m.reason)}
                      {m.note && <span className="block text-xs text-muted">{m.note}</span>}
                    </td>
                    <td className="px-3 py-2">{m.user?.name ?? "Website order"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
    </div>
  );
}
