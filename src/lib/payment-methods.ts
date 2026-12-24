// Safe to import from browser code (no server-only).
export const PAYMENT_METHODS = ["CASH", "UPI", "CARD", "BANK_TRANSFER", "CHEQUE"] as const;
export type PaymentMethodName = (typeof PAYMENT_METHODS)[number];

export const METHOD_LABEL: Record<PaymentMethodName, string> = {
  CASH: "Cash",
  UPI: "UPI",
  CARD: "Card",
  BANK_TRANSFER: "Bank transfer",
  CHEQUE: "Cheque",
};

/** What the "reference" box asks for, per method (cash needs none). */
export const REFERENCE_HINT: Record<PaymentMethodName, string> = {
  CASH: "",
  UPI: "UPI transaction ID",
  CARD: "Card last 4 digits / slip no.",
  BANK_TRANSFER: "Transfer reference no.",
  CHEQUE: "Cheque no. and bank",
};
