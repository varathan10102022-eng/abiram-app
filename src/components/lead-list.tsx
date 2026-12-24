"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import type { EnquiryStatus } from "@prisma/client";
import type { LeadTab, LeadView } from "@/lib/leads";
import { updateLead } from "@/app/seller/leads/actions";
import { telHref, whatsappHref } from "@/lib/showrooms";
import { StatusBadge } from "./ui";

const TABS: { tab: LeadTab; label: string }[] = [
  { tab: "NEW", label: "New" },
  { tab: "CONTACTED", label: "Contacted" },
  { tab: "CONVERTED", label: "Bought" },
  { tab: "CLOSED", label: "Closed" },
  { tab: "ALL", label: "All" },
];
const SOURCE: Record<LeadView["source"], { label: string; tone: string }> = {
  OFFER_POPUP: { label: "Offers pop-up", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  SHOWROOM_VISIT: { label: "Showroom visit", tone: "bg-sky-50 text-sky-800 ring-sky-200" },
  GENERAL: { label: "Enquiry", tone: "bg-gray-50 text-gray-700 ring-gray-200" },
};
const ACTIONS: Record<EnquiryStatus, { to: EnquiryStatus; label: string; primary?: boolean }[]> = {
  NEW: [{ to: "CONTACTED", label: "Called / messaged", primary: true }, { to: "CONVERTED", label: "Bought" }, { to: "CLOSED", label: "Not interested" }],
  CONTACTED: [{ to: "CONVERTED", label: "Bought", primary: true }, { to: "CLOSED", label: "Not interested" }],
  QUOTED: [{ to: "CONVERTED", label: "Bought", primary: true }, { to: "CLOSED", label: "Not interested" }],
  CONVERTED: [],
  CLOSED: [{ to: "CONTACTED", label: "Reopen" }],
};
const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const day = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function LeadList({
  leads,
  counts,
  tab,
  basePath,
  showBranch,
  focus,
}: {
  leads: LeadView[];
  counts: Partial<Record<EnquiryStatus, number>>;
  tab: LeadTab;
  basePath: string;
  showBranch: boolean;
  focus: string;
}) {
  const all = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  useEffect(() => {
    if (focus) document.getElementById(`lead-${focus}`)?.scrollIntoView({ block: "center" });
  }, [focus]);

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map(({ tab: t, label }) => (
          <Link
            key={t}
            href={`${basePath}?tab=${t}`}
            className={`rounded-full border px-3.5 py-1.5 text-sm ${t === tab ? "border-brand bg-brand text-white" : "border-border bg-surface hover:bg-brand-soft"}`}
          >
            {label} <span className="opacity-70">{t === "ALL" ? all : (counts[t as EnquiryStatus] ?? 0)}</span>
          </Link>
        ))}
      </div>
      {leads.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
          No {tab === "ALL" ? "" : TABS.find((t) => t.tab === tab)!.label.toLowerCase()} leads.
        </p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {leads.map((l) => <LeadCard key={l.id} lead={l} showBranch={showBranch} focused={l.id === focus} />)}
        </ul>
      )}
    </>
  );
}

function LeadCard({ lead: l, showBranch, focused }: { lead: LeadView; showBranch: boolean; focused: boolean }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const wa = l.mobile ? whatsappHref(l.mobile, `Hello ${l.name}, this is from our ${l.branch} furniture showroom.`) : null;
  const src = SOURCE[l.source];
  const actions = ACTIONS[l.status];

  return (
    <li id={`lead-${l.id}`} className={`flex flex-col gap-3 rounded-xl border bg-surface p-4 ${focused ? "border-brand ring-2 ring-brand/30" : "border-border"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{l.name}</p>
          <p className="text-xs text-muted">
            {when.format(new Date(l.createdAt))}
            {showBranch && ` · ${l.branch}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusBadge status={l.status} />
          <span className={`rounded-full px-2 py-0.5 text-xs ring-1 ring-inset ${src.tone}`}>{src.label}</span>
        </div>
      </div>

      {l.visitDate && (
        <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">
          🗓 Visiting <b>{day.format(new Date(`${l.visitDate}T00:00:00Z`))}</b>
          {l.visitSlot && <>, {l.visitSlot.toLowerCase()}</>}
        </p>
      )}
      {(l.message || l.product) && (
        <p className="text-sm">
          {l.product && <span className="font-medium">{l.product.name}. </span>}
          {l.message}
        </p>
      )}
      {l.staffNote && (
        <p className="text-sm text-muted">
          📝 {l.staffNote}
          {l.handledBy && <span className="text-xs"> — {l.handledBy}</span>}
        </p>
      )}

      {l.mobile && (
        <div className="flex flex-wrap gap-2">
          <a href={telHref(l.mobile)} className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft">📞 {l.mobile}</a>
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-brand-soft">
              WhatsApp
            </a>
          )}
        </div>
      )}

      {actions.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder="Note (optional) — e.g. coming Sunday, wants teak cot"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => (
              <button
                key={a.to}
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setError("");
                    const res = await updateLead(l.id, a.to, note);
                    if (res.ok) setNote("");
                    else setError(res.error);
                  })
                }
                className={`rounded-lg px-3 py-2 text-sm disabled:opacity-60 ${
                  a.primary ? "bg-brand font-medium text-white hover:bg-brand-strong" : "border border-border hover:bg-brand-soft"
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
        </div>
      )}
    </li>
  );
}
