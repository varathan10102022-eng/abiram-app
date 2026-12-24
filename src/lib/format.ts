type Numeric = number | string | { toString(): string } | null | undefined;

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const toNumber = (v: Numeric) => (v === null || v === undefined ? 0 : Number(v.toString()));
export const formatINR = (v: Numeric) => inr.format(toNumber(v));
export const formatDate = (d: Date | string) => date.format(new Date(d));

/** "PENDING_REVIEW" → "Pending review" */
export const humanize = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

/** File size, e.g. "4.2 MB" or "1.35 GB". */
export function formatBytes(bytes: number) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  return `${Math.ceil(bytes / 1e3)} KB`;
}
