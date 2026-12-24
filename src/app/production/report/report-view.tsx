"use client";

import { useState } from "react";
import Link from "next/link";
import { formatINR } from "@/lib/format";
import type { ProductionPeriod, ProductionReport } from "@/lib/production-report";
import { makeReportPdf, shareOrDownload, type ReportFigure } from "@/lib/report-pdf";

const IST = { timeZone: "Asia/Kolkata" } as const;
const day = (d: Date) => d.toLocaleDateString("en-IN", { ...IST, weekday: "short", day: "numeric", month: "short", year: "numeric" });
const shortDay = (d: Date) => d.toLocaleDateString("en-IN", { ...IST, day: "numeric", month: "short" });
const time = (d: Date) => d.toLocaleString("en-IN", { ...IST, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const heading = (r: ProductionReport, period: ProductionPeriod, now: Date) =>
  period === "day" ? `Daily report · ${day(now)}` : `Weekly report · ${shortDay(new Date(r.from))} – ${shortDay(now)}`;

/** The figures, as shown on screen and in the PDF. */
function figures(r: ProductionReport): ReportFigure[] {
  return [
    { title: "Orders received", main: String(r.received.orders), sub: r.received.orders ? plural(r.received.pieces, "piece") : undefined },
    {
      title: "Made ready",
      main: String(r.made.orders),
      sub: r.made.orders ? r.made.categories.map((c) => `${c.name}${c.qty > 1 ? ` × ${c.qty}` : ""}`).join(", ") : undefined,
    },
    {
      title: "Pending orders",
      main: String(r.pending.orders),
      sub: [plural(r.pending.pieces, "piece"), r.pending.late ? `${r.pending.late} late` : "", r.pending.flagged ? `${r.pending.flagged} flagged` : ""].filter(Boolean).join(" · "),
    },
    {
      title: "Semi-finished",
      main: `${r.semi.pieces} in hand`,
      sub: [r.semi.added ? `+${r.semi.added} made` : "", r.semi.converted ? `${r.semi.converted} converted to stock` : ""].filter(Boolean).join(" · ") || `${plural(r.semi.items, "item")}`,
    },
    { title: "Labours", main: String(r.labours.count), sub: r.labours.weekly ? `${formatINR(r.labours.weekly)} allowance a week` : undefined },
    { title: "Staff present today", main: `${r.staff.present} of ${r.staff.total}` },
  ];
}

const generated = (now: Date, who: string) => `Generated ${time(now)} by ${who}`;

function buildMessage(r: ProductionReport, period: ProductionPeriod, who: string, note: string, now: Date) {
  const lines = [
    "*Abirami Home Furniture — Production*",
    `*${heading(r, period, now)}*`,
    "",
    `1. Orders received: *${r.received.orders}*${r.received.orders ? ` · ${plural(r.received.pieces, "piece")}` : ""}`,
    `2. Made ready: *${r.made.orders}*${r.made.orders ? ` · ${r.made.categories.map((c) => `${c.name}${c.qty > 1 ? ` × ${c.qty}` : ""}`).join(", ")}` : ""}`,
    `3. Pending orders: *${r.pending.orders}* · ${plural(r.pending.pieces, "piece")}`,
    ...(r.pending.late ? [`   Late: ${r.pending.late}`] : []),
    ...(r.pending.flagged ? [`   Flagged (problem): ${r.pending.flagged}`] : []),
    ...(r.pending.next ? [`   Next delivery: ${shortDay(new Date(r.pending.next.date))} · ${r.pending.next.name}`] : []),
    `4. Semi-finished in hand: *${r.semi.pieces}* pieces`,
    ...(r.semi.added || r.semi.converted ? [`   ${[r.semi.added ? `+${r.semi.added} made` : "", r.semi.converted ? `${r.semi.converted} converted to stock` : ""].filter(Boolean).join(" · ")}`] : []),
    `5. Labours: *${r.labours.count}*`,
    `6. Staff present today: *${r.staff.present} of ${r.staff.total}*`,
    ...(note.trim() ? ["", `Note: ${note.trim()}`] : []),
    "",
    generated(now, who),
  ];
  return lines.join("\n");
}

export function ProductionReportView({ report: r, period, who, loadedAt }: { report: ProductionReport; period: ProductionPeriod; who: string; loadedAt: string }) {
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [pdf, setPdf] = useState<"" | "making" | "downloaded" | "error">("");

  async function sharePdf() {
    setPdf("making");
    try {
      const now = new Date();
      const ymd = now.toLocaleDateString("en-CA", IST);
      const file = await makeReportPdf(
        { shop: "Abirami Home Furniture", branch: "Production", heading: heading(r, period, now), figures: figures(r), note: note.trim() || undefined, footer: generated(now, who) },
        `production-${period === "day" ? "daily" : "weekly"}-report-${ymd}.pdf`,
      );
      const res = await shareOrDownload(file, "Production report");
      setPdf(res === "downloaded" ? "downloaded" : "");
    } catch {
      setPdf("error");
    }
  }

  const tab = (p: ProductionPeriod, label: string) => (
    <Link
      href={p === "day" ? "/production/report" : "/production/report?period=week"}
      className={`flex-1 rounded-lg px-4 py-2 text-center text-sm font-medium ${period === p ? "bg-brand text-white" : "text-foreground/80 hover:bg-brand-soft"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex gap-1 rounded-xl border border-border bg-surface p-1">
        {tab("day", "Today")}
        {tab("week", "This week")}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {figures(r).map((f, i) => (
          <div key={f.title} className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs font-medium text-muted">{i + 1}. {f.title}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{f.main}</p>
            {f.sub && <p className="mt-0.5 text-xs text-muted">{f.sub}</p>}
          </div>
        ))}
      </div>

      <label className="block">
        <span className="text-sm font-medium">Note for the owner <span className="font-normal text-muted">(optional)</span></span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder="e.g. waiting for polish material, 2 cots will be late"
          className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
        />
      </label>

      <div>
        <p className="mb-1 text-sm font-medium">Message</p>
        <pre className="whitespace-pre-wrap rounded-xl border border-border bg-[#e7ffdb] p-4 font-sans text-sm leading-relaxed text-stone-800">
          {buildMessage(r, period, who, note, new Date(loadedAt))}
        </pre>
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={sharePdf} disabled={pdf === "making"} className="flex-1 rounded-lg bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-60">
          {pdf === "making" ? "Making PDF…" : "Share as PDF"}
        </button>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(buildMessage(r, period, who, note, new Date()));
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
      <p className="text-xs text-muted">On a phone, Share as PDF opens the share menu: pick WhatsApp and the owner. Copy text copies the message to paste in any chat.</p>
    </div>
  );
}
