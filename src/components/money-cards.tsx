import Link from "next/link";
import { formatINR } from "@/lib/format";
import { getMoneySummary, PERIOD_LABEL, type MoneyPeriod } from "@/lib/money-summary";
import { showDate, todayYmd } from "@/lib/purchases";

type Summary = Awaited<ReturnType<typeof getMoneySummary>>;
type Card = Summary["total"];

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * An amount that always fits its box: the size is the largest that fits the text's length in the
 * box's width (the box is a size container), up to `max` rem. Works for any amount and screen.
 */
function Amount({ value, max, inset = 0, className = "" }: { value: number; max: number; inset?: number; className?: string }) {
  const text = formatINR(value);
  const chars = (text.length * 0.62).toFixed(2);
  return (
    <p className={`whitespace-nowrap font-semibold tabular-nums ${className}`} style={{ fontSize: `min(${max}rem, calc((100cqw - ${inset}rem) / ${chars}))` }}>
      {text}
    </p>
  );
}

/**
 * One business at a glance: money in (sales invoiced, collected, still to collect) beside money out
 * (purchase bills, paid, still to pay), then what's left after paying vendors.
 */
function Figures({ c, compact }: { c: Card; compact?: boolean }) {
  const net = c.collected - c.spent;
  const big = compact ? 1.375 : 1.875;
  const mid = compact ? 1.125 : 1.5;
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {/* Money in */}
        <div style={{ containerType: "inline-size" }} className="flex min-w-0 flex-col rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 sm:p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">Money in</p>
          <p className="mt-1 text-xs text-muted">Sales invoiced</p>
          <Amount value={c.invoiced} max={big} className="!font-bold text-emerald-700" />
          <p className="text-xs text-muted">{plural(c.invoices, "invoice")}</p>
          <div className="mt-2 rounded-lg bg-surface p-1.5 sm:p-2">
            <p className="text-xs text-muted">Collected</p>
            <Amount value={c.collected} max={1} inset={1} />
          </div>
          <p className={`mt-auto pt-2 text-xs ${c.toCollect > 0 ? "font-medium text-amber-800" : "text-muted"}`}>
            {c.toCollect > 0 ? `${formatINR(c.toCollect)} still to collect` : "Nothing left to collect"}
          </p>
        </div>
        {/* Money out */}
        <div style={{ containerType: "inline-size" }} className="flex min-w-0 flex-col rounded-xl border border-red-200 bg-red-50/60 p-2.5 sm:p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-red-800">Money out</p>
          <p className="mt-1 text-xs text-muted">Purchase bills</p>
          <Amount value={c.billed} max={mid} className="mt-0.5 text-red-700" />
          <p className="text-xs text-muted">{plural(c.bills, "bill")}</p>
          <div className="mt-2 rounded-lg bg-surface p-1.5 sm:p-2">
            <p className="text-xs text-muted">Paid</p>
            <Amount value={c.spent} max={1} inset={1} />
          </div>
          {/* GST inside the tax invoices: money that goes to the government. Kept small on purpose. */}
          <div className="mt-2 rounded-lg border border-dashed border-red-200 px-2 py-1.5">
            <p className="text-[11px] leading-tight text-muted">GST to government</p>
            <p className="text-sm font-semibold tabular-nums text-red-800">{formatINR(c.gst)}</p>
            <p className="text-[11px] leading-tight text-muted">{c.gstInvoices > 0 ? plural(c.gstInvoices, "tax invoice") : "No tax invoices"}</p>
          </div>
          <p className={`mt-auto pt-2 text-xs ${c.toPay > 0 ? "font-medium text-red-800" : "text-muted"}`}>
            {c.toPay > 0 ? `${formatINR(c.toPay)} still to pay` : "Nothing left to pay"}
          </p>
        </div>
      </div>
      <p className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 border-t border-border pt-3 text-sm">
        <span className="text-muted">Collected − paid</span>
        <span className={`text-lg font-semibold tabular-nums ${net < 0 ? "text-red-700" : "text-emerald-700"}`}>
          {net < 0 ? "−" : ""}
          {formatINR(Math.abs(net))}
        </span>
      </p>
    </>
  );
}

/**
 * Owner's overview: first the whole business in one card (sales invoiced, money collected, purchase
 * bills, paid to vendors), then each showroom as a row that opens to the same four numbers.
 */
export async function MoneyCards({ period, from, to, base = "/admin" }: { period: MoneyPeriod; from: string; to: string; base?: string }) {
  const s = await getMoneySummary(from, to);
  const today = todayYmd();
  const range = from === to ? showDate(new Date(`${from}T00:00:00Z`)) : `${showDate(new Date(`${from}T00:00:00Z`))} – ${showDate(new Date(`${to}T00:00:00Z`))}`;
  const rows = [...s.cards, ...(s.hq ? [s.hq] : [])];

  return (
    <section className="mb-8 space-y-4">
      <div className="space-y-3">
        <nav className="flex flex-wrap gap-2" aria-label="Period">
          {(["month", "week", "today"] as const).map((p) => (
            <Link
              key={p}
              href={p === "month" ? base : `${base}?period=${p}`}
              scroll={false}
              aria-current={period === p ? "page" : undefined}
              className={`rounded-full border px-3 py-1.5 text-sm ${period === p ? "border-brand bg-brand text-white" : "border-border bg-surface hover:bg-brand-soft"}`}
            >
              {PERIOD_LABEL[p].replace(" so far", "")}
            </Link>
          ))}
        </nav>
        <details className="group text-sm" open={period === "range"}>
          <summary className="cursor-pointer list-none text-brand hover:underline">
            <span className="group-open:hidden">Pick dates…</span>
            <span className="hidden group-open:inline">Pick dates</span>
          </summary>
          <form method="get" action={base} className="mt-2 flex flex-wrap items-end gap-2">
            <input type="hidden" name="period" value="range" />
            <label className="flex flex-col gap-1">
              <span className="text-muted">From</span>
              <input type="date" name="from" defaultValue={from} max={today} required className="rounded-lg border border-border bg-surface px-3 py-2" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted">To</span>
              <input type="date" name="to" defaultValue={to} max={today} required className="rounded-lg border border-border bg-surface px-3 py-2" />
            </label>
            <button className="rounded-lg border border-brand px-3 py-2 font-medium text-brand hover:bg-brand-soft">Show</button>
          </form>
        </details>
      </div>

      {/* The whole business in one card. */}
      <div className="rounded-2xl border-2 border-brand bg-surface p-2.5 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 px-1">
          <h2 className="text-lg font-semibold text-brand">Whole business</h2>
          <p className="text-sm text-muted">
            {PERIOD_LABEL[period]} · {range}
          </p>
        </div>
        <Figures c={s.total} />
      </div>

      {/* Each showroom: tap to open. */}
      <div>
        <h2 className="mb-2 text-base font-semibold">By showroom</h2>
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {rows.map((c) => (
            <details key={c.id} className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-brand-soft/40">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-medium">
                    {c.name}
                    {!c.opened && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">Opening soon</span>}
                  </span>
                  <span className="block text-xs text-muted">
                    {c.id === "HQ" ? `Bills ${formatINR(c.billed)} · paid ${formatINR(c.spent)}` : `Collected ${formatINR(c.collected)} · paid out ${formatINR(c.spent)}`}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold tabular-nums">{formatINR(c.id === "HQ" ? c.billed : c.invoiced)}</span>
                  <span className="block text-[11px] text-muted">{c.id === "HQ" ? "purchase bills" : "invoiced"}</span>
                </span>
                <span aria-hidden className="text-muted transition group-open:rotate-180">▾</span>
              </summary>
              <div className="px-3 pb-4">
                <Figures c={c} compact />
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
