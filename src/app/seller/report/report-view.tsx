"use client";

import { useState } from "react";
import Link from "next/link";
import { formatINR, humanize } from "@/lib/format";
import type { ReportPeriod, SellerReport } from "@/lib/seller-report";
import { makeReportPdf, shareOrDownload, type ReportFigure } from "@/lib/report-pdf";

const IST = { timeZone: "Asia/Kolkata" } as const;
const day = (d: Date) => d.toLocaleDateString("en-IN", { ...IST, weekday: "short", day: "numeric", month: "short", year: "numeric" });
const time = (d: Date) => d.toLocaleString("en-IN", { ...IST, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
const monthName = (d: Date) => d.toLocaleDateString("en-IN", { ...IST, month: "long", year: "numeric" });
const shortDay = (d: Date) => d.toLocaleDateString("en-IN", { ...IST, day: "numeric", month: "short" });

const heading = (r: SellerReport, period: ReportPeriod, now: Date) =>
  period === "day" ? `Daily report · ${day(now)}` : `Monthly report · ${monthName(now)} (${shortDay(new Date(r.from))} – ${shortDay(now)})`;

/** The four figures, as shown on screen and in the PDF. */
function figures(r: SellerReport): ReportFigure[] {
  const cash = r.cash.byMethod.map((m) => `${humanize(m.method)} ${formatINR(m.amount)}`).join(" · ");
  return [
    { title: "Customer visits", main: String(r.visits.count), sub: r.visits.count ? `Quotations · ${formatINR(r.visits.value)}` : "Quotations" },
    {
      title: "Orders received",
      main: String(r.orders.count),
      sub: [r.orders.count ? formatINR(r.orders.value) : "", r.webOrders.count ? `+ ${r.webOrders.count} website (${formatINR(r.webOrders.value)})` : ""].filter(Boolean).join(" · ") || undefined,
    },
    { title: "Cash collected", main: formatINR(r.cash.total), sub: cash || undefined },
    { title: "Orders in hand", main: String(r.inHand.count), sub: r.inHand.count ? `${formatINR(r.inHand.value)} · ${formatINR(r.inHand.balance)} to collect` : undefined },
  ];
}

/** The text message (for Copy text). */
function buildMessage(r: SellerReport, period: ReportPeriod, seller: string, note: string, now: Date) {
  const cash = r.cash.byMethod.map((m) => `${humanize(m.method)} ${formatINR(m.amount)}`).join(" · ");
  const lines = [
    `*Abirami Home Furniture — ${r.branchName}*`,
    `*${heading(r, period, now)}*`,
    "",
    `1. Customer visits (quotations): *${r.visits.count}*${r.visits.count ? ` · ${formatINR(r.visits.value)}` : ""}`,
    `2. Orders received: *${r.orders.count}*${r.orders.count ? ` · ${formatINR(r.orders.value)}` : ""}`,
    ...(r.webOrders.count ? [`   Website orders: ${r.webOrders.count} · ${formatINR(r.webOrders.value)}`] : []),
    `3. Cash collected: *${formatINR(r.cash.total)}*`,
    ...(cash ? [`   ${cash}`] : []),
    `4. Orders in hand: *${r.inHand.count}*${r.inHand.count ? ` · ${formatINR(r.inHand.value)}` : ""}`,
    ...(r.inHand.balance > 0 ? [`   Balance to collect: ${formatINR(r.inHand.balance)}`] : []),
    ...(note.trim() ? ["", `Note: ${note.trim()}`] : []),
    "",
    generated(now, seller),
  ];
  return lines.join("\n");
}

/** "Generated …" line; the time is taken when the seller copies or shares. */
const generated = (now: Date, seller: string) => `Generated ${time(now)} by ${seller}`;

export function ReportView({ report: r, period, seller, loadedAt }: { report: SellerReport; period: ReportPeriod; seller: string; loadedAt: string }) {
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [pdf, setPdf] = useState<"" | "making" | "downloaded" | "error">("");

  async function sharePdf() {
    setPdf("making");
    try {
      const now = new Date();
      const ymd = now.toLocaleDateString("en-CA", IST);
      const file = await makeReportPdf(
        {
          shop: "Abirami Home Furniture",
          branch: `${r.branchName} showroom`,
          heading: heading(r, period, now),
          figures: figures(r),
          note: note.trim() || undefined,
          footer: generated(now, seller),
        },
        `${r.branchName}-${period === "day" ? "daily" : "monthly"}-report-${period === "day" ? ymd : ymd.slice(0, 7)}.pdf`,
      );
      const res = await shareOrDownload(file, `${r.branchName} report`);
      setPdf(res === "downloaded" ? "downloaded" : "");
    } catch {
      setPdf("error");
    }
  }

  const tab = (p: ReportPeriod, label: string) => (
    <Link
      href={p === "day" ? "/seller/report" : "/seller/report?period=month"}
      className={`flex-1 rounded-lg px-4 py-2 text-center text-sm font-medium ${period === p ? "bg-brand text-white" : "text-foreground/80 hover:bg-brand-soft"}`}
    >
      {label}
    </Link>
  );

  const card = (n: number, title: string, main: string, sub?: string) => (
    <div key={n} className="rounded-xl border border-border bg-surface p-4">
      <p className="text-xs font-medium text-muted">{n}. {title}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{main}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex gap-1 rounded-xl border border-border bg-surface p-1">
        {tab("day", "Today")}
        {tab("month", "This month")}
      </div>

      <div className="grid grid-cols-2 gap-3">{figures(r).map((f, i) => card(i + 1, f.title, f.main, f.sub))}</div>

      <label className="block">
        <span className="text-sm font-medium">Note for the manager <span className="font-normal text-muted">(optional)</span></span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder="e.g. 2 customers coming back tomorrow for the teak cot"
          className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
        />
      </label>

      <div>
        <p className="mb-1 text-sm font-medium">Message</p>
        <pre className="whitespace-pre-wrap rounded-xl border border-border bg-[#e7ffdb] p-4 font-sans text-sm leading-relaxed text-stone-800">
          {buildMessage(r, period, seller, note, new Date(loadedAt))}
        </pre>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={sharePdf}
          disabled={pdf === "making"}
          className="flex-1 rounded-lg bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-60"
        >
          {pdf === "making" ? "Making PDF…" : "Share as PDF"}
        </button>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(buildMessage(r, period, seller, note, new Date()));
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="flex-1 rounded-lg border border-brand px-4 py-3 text-sm font-semibold text-brand hover:bg-brand-soft"
        >
          {copied ? "Copied ✓" : "Copy text"}
        </button>
      </div>
      {pdf === "downloaded" && <p className="text-sm text-emerald-700">PDF saved to Downloads. Attach it in WhatsApp.</p>}
      {pdf === "error" && <p className="text-sm text-red-700">Couldn&apos;t make the PDF. Use Copy text instead.</p>}
      <p className="text-xs text-muted">
        On a phone, Share as PDF opens the share menu: pick WhatsApp and the manager or group. Copy text copies the message to paste in any chat.
      </p>
    </div>
  );
}
