// "Can you make it?" — shared by the quotation page (browser) and the invoice action (server).

export type MakeCheckStatus = "ASKED" | "YES" | "NO";

export type CheckLine = {
  name: string;
  qty: number;
  /** Pieces at this showroom now. */
  stockHere: number;
  /** Production can be asked for it — see canBeMade. */
  makeable: boolean;
  makeCheck: MakeCheckStatus | null;
};

/**
 * Production can be asked for products we make, and for anything no showroom has a piece of
 * (production says Yes or No). A bought-in piece in another showroom is transferred instead.
 */
export const canBeMade = (madeByUs: boolean, stock: { quantity: number }[], makeCheck: MakeCheckStatus | null) =>
  madeByUs || makeCheck !== null || stock.every((s) => s.quantity <= 0);

// ─── The "not in stock" note on a quotation ───────────────────────────────────

const TIME_NOTE = "Production time will be given after your confirmation.";

/** First line of the quotation's notes when it has products no showroom has. `names` = only some of the products. */
export const stockNote = (names: string[] | null) => `${names ? `${names.join(", ")}: not in stock.` : "This is not in stock."} ${TIME_NOTE}`;

/** The stock note apart from the seller's own note (the invoice keeps only the seller's). */
export function splitNotes(notes: string | null): { stock: string | null; own: string | null } {
  const [first, ...rest] = (notes ?? "").split("\n");
  return first.endsWith(TIME_NOTE) ? { stock: first, own: rest.join("\n") || null } : { stock: null, own: notes };
}

/** Pieces the factory has already made for this quotation (custom orders start before the invoice). */
export const piecesMade = (orders: { variantId: string | null; status: string; quantity: number }[], variantId: string | null) =>
  orders.reduce((n, o) => n + (o.variantId === variantId && o.status === "COMPLETED" ? o.quantity : 0), 0);

/** Pieces the showroom is short of for this line. */
export const shortBy = (l: CheckLine) => Math.max(0, l.qty - Math.max(0, l.stockHere));

/** Lines that still need production's Yes (can be made, short here, not yet confirmed). */
export const needsAsking = (l: CheckLine) => l.makeable && shortBy(l) > 0 && l.makeCheck !== "ASKED" && l.makeCheck !== "YES";

/**
 * Why this quotation can't become an invoice yet, one reason per line (empty = it can).
 * Short pieces must be confirmed by production; bought-in pieces another showroom has need a transfer first.
 */
export function invoiceBlockers(lines: CheckLine[]): string[] {
  return lines.flatMap((l) => {
    const short = shortBy(l);
    if (short === 0) return [];
    if (!l.makeable) return [`${l.name}: only ${Math.max(0, l.stockHere)} here and it isn't made by us — get ${short} transferred from the other showroom first.`];
    if (l.makeCheck === "YES") return [];
    if (l.makeCheck === "ASKED") return [`${l.name}: waiting for production to say if they can make ${short}.`];
    if (l.makeCheck === "NO") return [`${l.name}: production said they can't make it.`];
    return [`${l.name}: ${short} not in this showroom — ask production if they can make it.`];
  });
}
