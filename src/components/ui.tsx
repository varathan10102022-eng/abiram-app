import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { humanize } from "@/lib/format";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: "warn" }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "warn" ? "text-amber-700" : ""}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Section({ title, children, empty }: { title: string; children: ReactNode; empty?: boolean }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        {empty ? <p className="p-4 text-sm text-muted">Nothing here yet.</p> : children}
      </div>
    </section>
  );
}

/**
 * Simple data table. On phones each row turns into a card of "label · value" lines,
 * using the header names as labels (rows must be <tr> elements of <Td> cells).
 */
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  const rows = Children.map(children, (row) => {
    if (!isValidElement(row) || row.type !== "tr") return row;
    const tr = row as ReactElement<{ children?: ReactNode }>;
    let col = 0;
    const cells = Children.map(tr.props.children, (cell) => {
      if (!isValidElement(cell)) return cell;
      const label = head[col++];
      return cell.type === Td ? cloneElement(cell as ReactElement<TdProps>, { label }) : cell;
    });
    return cloneElement(tr, undefined, cells);
  });
  return (
    <table className="w-full text-sm max-md:block md:min-w-[560px] max-md:[&_tr]:block max-md:[&_tr]:px-4 max-md:[&_tr]:py-3">
      <thead className="border-b border-border bg-brand-soft/50 text-left text-muted max-md:hidden">
        <tr>
          {head.map((h) => (
            <th key={h} className="px-4 py-2.5 font-medium">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border max-md:block">{rows}</tbody>
    </table>
  );
}

type TdProps = { children: ReactNode; className?: string; label?: string };

export function Td({ children, className = "", label }: TdProps) {
  return (
    <td
      data-label={label}
      className={`px-4 py-2.5 max-md:flex max-md:items-baseline max-md:justify-between max-md:gap-4 max-md:px-0 max-md:py-0.5 max-md:text-right max-md:before:shrink-0 max-md:before:text-left max-md:before:text-xs max-md:before:font-sans max-md:before:font-normal max-md:before:text-muted max-md:before:content-[attr(data-label)] ${className}`}
    >
      {children}
    </td>
  );
}

const BADGE_TONE: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  amber: "bg-amber-50 text-amber-900 ring-amber-200",
  red: "bg-red-50 text-red-800 ring-red-200",
  blue: "bg-sky-50 text-sky-800 ring-sky-200",
  gray: "bg-stone-100 text-stone-700 ring-stone-200",
};

const STATUS_TONE: Record<string, keyof typeof BADGE_TONE> = {
  ACTIVE: "green", PUBLISHED: "green", ACCEPTED: "green", COMPLETED: "green", DELIVERED: "green", CONVERTED: "green", FULFILLED: "green",
  PENDING: "amber", PENDING_REVIEW: "amber", PENDING_ACCEPTANCE: "amber", OPEN: "amber", NEW: "amber", SENT: "blue",
  IN_PROGRESS: "blue", IN_PRODUCTION: "blue", READY_FOR_DELIVERY: "blue", SCHEDULED: "blue", CONTACTED: "blue", QUOTED: "blue", CONFIRMED: "blue",
  SUSPENDED: "red", RETURNED: "red", FLAGGED: "red", REJECTED: "red", CANCELLED: "red", EXPIRED: "red",
};

export function StatusBadge({ status }: { status: string }) {
  const tone = BADGE_TONE[STATUS_TONE[status] ?? "gray"];
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}>
      {humanize(status)}
    </span>
  );
}
