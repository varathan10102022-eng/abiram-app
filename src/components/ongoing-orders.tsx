import Link from "next/link";
import type { ReactNode } from "react";
import { formatINR } from "@/lib/format";
import type { Ongoing } from "@/lib/ongoing";
import { StatusBadge } from "./ui";

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** One screen with every open order. `base` is "/admin" or "/seller"; production links go to the job card. */
export function OngoingOrders({ data, base, showBranch, canOpenProduction }: { data: Ongoing; base: string; showBranch: boolean; canOpenProduction: boolean }) {
  const total = data.webOrders.length + data.proformas.length + data.invoices.length + data.production.length + data.transfers.length;
  const counts = [
    ["Website orders", data.webOrders.length, "#web"],
    ["Quotations", data.proformas.length, "#proforma"],
    ["Invoices open", data.invoices.length, "#invoices"],
    ["In production", data.production.length, "#production"],
    ["Transfers on the way", data.transfers.length, "#transfers"],
  ] as const;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {counts.map(([label, n, href]) => (
          <a key={href} href={href} className="rounded-xl border border-border bg-surface p-4 hover:border-brand">
            <p className="text-2xl font-semibold tabular-nums">{n}</p>
            <p className="text-sm text-muted">{label}</p>
          </a>
        ))}
      </div>
      {total === 0 && <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">Nothing open right now.</p>}

      <Group id="web" title="Website orders" hint="Call the customer, confirm, then deliver." empty="No open website orders." n={data.webOrders.length}>
        {data.webOrders.map((o) => (
          <Row
            key={o.id}
            href={`${base}/orders/${o.id}`}
            no={o.no}
            badge={<StatusBadge status={o.status} />}
            line={`${o.who} · ${o.mobile}${showBranch ? ` · ${o.branch}` : ""}`}
            right={formatINR(o.total)}
            meta={`${o.items} item${o.items === 1 ? "" : "s"} · since ${day.format(o.since)}`}
          />
        ))}
      </Group>

      <Group id="proforma" title="Quotations" hint="Waiting for the customer to pay." empty="No open quotations." n={data.proformas.length}>
        {data.proformas.map((q) => (
          <Row
            key={q.id}
            href={`${base}/quotations/${q.id}`}
            no={q.no}
            badge={<StatusBadge status={q.status} />}
            line={`${q.who}${showBranch ? ` · ${q.branch}` : ""}`}
            right={formatINR(q.total)}
            meta={`${q.production ? `${q.production} sent to production · ` : ""}valid until ${day.format(q.validUntil)}`}
          />
        ))}
      </Group>

      <Group id="invoices" title="Invoices open" hint="Paid (fully or in part) but not yet delivered, or money still due." empty="No open invoices." n={data.invoices.length}>
        {data.invoices.map((b) => (
          <Row
            key={b.id}
            href={`${base}/sales/${b.id}`}
            no={b.no}
            badge={<StatusBadge status={b.status} />}
            line={`${b.who}${showBranch ? ` · ${b.branch}` : ""}`}
            right={formatINR(b.total)}
            meta={
              <span>
                {b.status === "DELIVERED" ? "delivered" : <span className={b.late ? "font-medium text-amber-800" : ""}>delivery {day.format(b.delivery)}{b.late ? " · late" : ""}</span>}
                {b.balance > 0 && <span className="font-medium text-amber-800"> · {formatINR(b.balance)} due</span>}
              </span>
            }
          />
        ))}
      </Group>

      <Group id="production" title="In production" hint="Pieces being made in the factory." empty="Nothing in production." n={data.production.length}>
        {data.production.map((p) => (
          <Row
            key={p.id}
            href={canOpenProduction ? `/production/${p.id}` : null}
            no={p.no}
            badge={<StatusBadge status={p.status} />}
            line={`${p.what}${showBranch ? ` · ${p.branch}` : ""}${p.ref ? ` · ${p.ref}` : ""}`}
            right={`${p.progress}%`}
            meta={<span className={p.overdue ? "font-medium text-amber-800" : ""}>target {day.format(p.target)}{p.overdue ? " · overdue" : ""}</span>}
          />
        ))}
      </Group>

      <Group id="transfers" title="Transfers on the way" hint="Delivery challans between showrooms, not yet received." empty="No transfers on the way." n={data.transfers.length}>
        {data.transfers.map((t) => (
          <Row
            key={t.id}
            href={`${base}/transfers/${t.id}`}
            no={t.no}
            badge={t.incoming ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">Coming to you</span> : null}
            line={`${t.from} → ${t.to}`}
            right={`${t.items} item${t.items === 1 ? "" : "s"}`}
            meta={`sent ${day.format(t.since)}`}
          />
        ))}
      </Group>
    </div>
  );
}

function Group({ id, title, hint, empty, n, children }: { id: string; title: string; hint: string; empty: string; n: number; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="text-lg font-semibold">
        {title} <span className="text-muted">({n})</span>
      </h2>
      <p className="mb-3 text-sm text-muted">{hint}</p>
      {n === 0 ? <p className="text-sm text-muted">{empty}</p> : <ul className="grid gap-2 lg:grid-cols-2">{children}</ul>}
    </section>
  );
}

function Row({ href, no, badge, line, right, meta }: { href: string | null; no: string; badge: ReactNode; line: string; right: string; meta: ReactNode }) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono font-medium text-brand">{no}</span>
        {badge}
      </div>
      <div className="mt-1 flex justify-between gap-3 text-sm">
        <span className="min-w-0 truncate">{line}</span>
        <span className="shrink-0 font-medium tabular-nums">{right}</span>
      </div>
      <p className="text-xs text-muted">{meta}</p>
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className="block rounded-xl border border-border bg-surface p-3 hover:border-brand">{inner}</Link>
      ) : (
        <div className="rounded-xl border border-border bg-surface p-3">{inner}</div>
      )}
    </li>
  );
}
