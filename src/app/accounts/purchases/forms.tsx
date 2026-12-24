"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { METHOD_LABEL, PAYMENT_METHODS, REFERENCE_HINT, type PaymentMethodName } from "@/lib/payment-methods";
import { uploadPhoto } from "@/lib/upload-client";
import { deleteBill, deleteVendorPayment, recordVendorPayment, saveBill, saveVendor, type FormResult } from "./actions";

type Option = { id: string; name: string };
export type BillValues = {
  id: string; vendorId: string; billNo: string; billDate: string; dueDate: string; amount: number;
  branchId: string; note: string; photoUrl: string | null; paid: number;
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

function useFormState() {
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const box = (k: string) => `mt-1 w-full rounded-lg border bg-surface px-3 py-2 text-sm ${fields[k] ? "border-red-500" : "border-border"}`;
  const err = (k: string) => fields[k] && <span className="block text-xs text-red-700">{fields[k]}</span>;
  const take = (res: FormResult) => {
    if (res.ok) {
      setFields({});
      setError("");
      setMessage(res.message);
    } else {
      setFields(res.fields ?? {});
      setError(res.error ?? "");
      setMessage("");
    }
    return res.ok;
  };
  const clear = () => setMessage("");
  return { fields, error, message, box, err, take, clear, setError };
}

// ───────────────────────── Bill ─────────────────────────

/** Add a vendor bill (no `bill`) or edit one. A vendor not in the list can be typed in. */
export function BillForm({
  vendors, branches, bill, vendorId, onDone,
}: { vendors: Option[]; branches: Option[]; bill?: BillValues; vendorId?: string; onDone?: () => void }) {
  const s = useFormState();
  const [pending, start] = useTransition();
  const [vendor, setVendor] = useState(bill?.vendorId ?? vendorId ?? "");
  const [photo, setPhoto] = useState<string | null>(bill?.photoUrl ?? null);
  const [uploading, setUploading] = useState(false);
  const locked = !!bill && bill.paid > 0; // vendor can't change once payments are on the bill

  return (
    <form
      noValidate
      onChange={s.clear}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const get = (k: string) => String(f.get(k) ?? "").trim();
        const amount = Number(get("amount").replace(/[,₹\s]/g, ""));
        start(async () => {
          const ok = s.take(
            await saveBill({
              id: bill?.id, vendorId: vendor === "__new" ? "" : vendor, newVendor: vendor === "__new" ? get("newVendor") : "",
              billNo: get("billNo"), billDate: get("billDate"), dueDate: get("dueDate"),
              amount: get("amount") === "" || Number.isNaN(amount) ? undefined : amount,
              branchId: get("branchId"), note: get("note"), photoUrl: photo ?? "",
            }),
          );
          if (ok && !bill) {
            form.reset();
            setPhoto(null);
            if (vendor === "__new") setVendor("");
          }
          if (ok) onDone?.();
        });
      }}
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
    >
      <label className="block">
        <span className="text-sm font-medium">Vendor</span>
        <select value={vendor} onChange={(e) => setVendor(e.target.value)} disabled={locked} className={s.box("vendorId")}>
          <option value="">— Pick vendor —</option>
          {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          <option value="__new">+ New vendor…</option>
        </select>
        {s.err("vendorId")}
      </label>
      {vendor === "__new" && (
        <label className="block">
          <span className="text-sm font-medium">New vendor&apos;s name</span>
          <input name="newVendor" autoComplete="off" maxLength={100} className={s.box("vendorId")} autoFocus />
        </label>
      )}
      <label className="block">
        <span className="text-sm font-medium">Bill no.</span>
        <input name="billNo" defaultValue={bill?.billNo} autoComplete="off" maxLength={60} className={s.box("billNo")} />
        {s.err("billNo")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Bill amount (₹)</span>
        <input name="amount" defaultValue={bill?.amount} inputMode="decimal" autoComplete="off" placeholder="0" className={s.box("amount")} />
        {s.err("amount")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Bill date</span>
        <input name="billDate" type="date" defaultValue={bill?.billDate ?? today()} max={today()} className={s.box("billDate")} />
        {s.err("billDate")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Pay by <span className="font-normal text-muted">(due date, optional)</span></span>
        <input name="dueDate" type="date" defaultValue={bill?.dueDate} className={s.box("dueDate")} />
        {s.err("dueDate")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">For</span>
        <select name="branchId" defaultValue={bill?.branchId ?? ""} className={s.box("branchId")}>
          <option value="">Factory / head office</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name} showroom</option>)}
        </select>
        {s.err("branchId")}
      </label>
      <label className="block sm:col-span-2">
        <span className="text-sm font-medium">Note <span className="font-normal text-muted">(optional — what was bought)</span></span>
        <input name="note" defaultValue={bill?.note} autoComplete="off" maxLength={500} className={s.box("note")} />
      </label>
      <div className="block">
        <span className="text-sm font-medium">Bill photo <span className="font-normal text-muted">(optional)</span></span>
        <div className="mt-1 flex items-center gap-2">
          {photo ? (
            <>
              <a href={photo} target="_blank" rel="noreferrer" className="text-sm text-brand underline">View photo</a>
              <button type="button" onClick={() => setPhoto(null)} className="text-xs text-muted underline">Remove</button>
            </>
          ) : (
            <label className="cursor-pointer rounded-lg border border-border px-3 py-2 text-sm">
              {uploading ? "Uploading…" : "📷 Add photo"}
              <input
                type="file" accept="image/*" className="sr-only" disabled={uploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setUploading(true);
                  try {
                    setPhoto((await uploadPhoto(file)).url);
                  } catch (x) {
                    s.setError(x instanceof Error ? x.message : "Upload failed.");
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
        <button disabled={pending || uploading} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? "Saving…" : bill ? "Save bill" : "Add bill"}
        </button>
        {s.message && <span className="text-sm text-green-700">{s.message}</span>}
        {s.error && <span className="text-sm text-red-700">{s.error}</span>}
        {locked && <span className="text-xs text-muted">{inr(bill.paid)} is paid on this bill, so its vendor stays the same.</span>}
      </div>
    </form>
  );
}

/** Edit / delete controls for one bill on the vendor page. */
export function BillActions({ bill, vendors, branches }: { bill: BillValues; vendors: Option[]; branches: Option[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <div className="flex gap-3 text-xs">
        <button type="button" onClick={() => setOpen((v) => !v)} className="text-brand underline">{open ? "Close" : "Edit"}</button>
        {bill.paid === 0 && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!confirm(`Delete bill ${bill.billNo}? This can't be undone.`)) return;
              start(async () => {
                const res = await deleteBill(bill.id);
                if (!res.ok) alert(res.error);
                else router.refresh();
              });
            }}
            className="text-red-700 underline disabled:opacity-60"
          >
            Delete
          </button>
        )}
      </div>
      {open && (
        <div className="mt-3 rounded-lg border border-border bg-background p-3">
          <BillForm vendors={vendors} branches={branches} bill={bill} onDone={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}

// ───────────────────────── Paying a vendor ─────────────────────────

/** Record money paid to a vendor: clears the oldest bills first, or one chosen bill. */
export function VendorPaymentForm({
  vendorId, owed, openBills,
}: { vendorId: string; owed: number; openBills: { id: string; billNo: string; balance: number; date: string }[] }) {
  const s = useFormState();
  const [pending, start] = useTransition();
  const [method, setMethod] = useState<PaymentMethodName>("BANK_TRANSFER");
  const [billId, setBillId] = useState("");
  const max = billId ? openBills.find((b) => b.id === billId)?.balance ?? owed : owed;

  if (owed <= 0) return <p className="text-sm text-muted">Nothing is owed to this vendor right now.</p>;
  return (
    <form
      noValidate
      onChange={s.clear}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const get = (k: string) => String(f.get(k) ?? "").trim();
        const amount = Number(get("amount").replace(/[,₹\s]/g, ""));
        start(async () => {
          const ok = s.take(
            await recordVendorPayment({
              vendorId, billId, method, amount: get("amount") === "" || Number.isNaN(amount) ? undefined : amount,
              reference: get("reference"), note: get("note"), paidOn: get("paidOn"),
            }),
          );
          if (ok) {
            form.reset();
            setBillId("");
          }
        });
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <label className="block sm:col-span-2">
        <span className="text-sm font-medium">Pay towards</span>
        <select value={billId} onChange={(e) => setBillId(e.target.value)} className={s.box("billId")}>
          <option value="">Oldest bills first (total owed {inr(owed)})</option>
          {openBills.map((b) => <option key={b.id} value={b.id}>Only bill {b.billNo} · {b.date} · balance {inr(b.balance)}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Amount paid (₹)</span>
        <div className="mt-1 flex gap-2">
          <input name="amount" inputMode="decimal" autoComplete="off" placeholder="0" className={`${s.box("amount")} mt-0 flex-1`} />
          <button
            type="button"
            onClick={(e) => {
              const input = e.currentTarget.form?.elements.namedItem("amount") as HTMLInputElement | null;
              if (input) input.value = String(max);
            }}
            className="rounded-lg border border-border px-3 text-xs"
          >
            Full {inr(max)}
          </button>
        </div>
        {s.err("amount")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Paid on</span>
        <input name="paidOn" type="date" defaultValue={today()} max={today()} className={s.box("paidOn")} />
        {s.err("paidOn")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Paid by</span>
        <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethodName)} className={s.box("method")}>
          {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
        </select>
      </label>
      {method !== "CASH" && (
        <label className="block">
          <span className="text-sm font-medium">{REFERENCE_HINT[method]} <span className="font-normal text-muted">(optional)</span></span>
          <input name="reference" autoComplete="off" maxLength={80} className={s.box("reference")} />
        </label>
      )}
      <label className="block sm:col-span-2">
        <span className="text-sm font-medium">Note <span className="font-normal text-muted">(optional)</span></span>
        <input name="note" autoComplete="off" maxLength={300} className={s.box("note")} />
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? "Saving…" : "Record payment"}
        </button>
        {s.message && <span className="text-sm text-green-700">{s.message}</span>}
        {s.error && <span className="text-sm text-red-700">{s.error}</span>}
      </div>
    </form>
  );
}

export function UndoPaymentButton({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!confirm(`Undo the payment of ${label}? The bills it paid will show as owed again.`)) return;
        start(async () => {
          const res = await deleteVendorPayment(id);
          if (!res.ok) alert(res.error);
          else router.refresh();
        });
      }}
      className="text-xs text-red-700 underline disabled:opacity-60"
    >
      {pending ? "Undoing…" : "Undo"}
    </button>
  );
}

// ───────────────────────── Vendor ─────────────────────────

export function VendorForm({ vendor }: { vendor?: { id: string; name: string; phone: string; address: string; notes: string } }) {
  const s = useFormState();
  const [pending, start] = useTransition();
  return (
    <form
      noValidate
      onChange={s.clear}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const get = (k: string) => String(f.get(k) ?? "");
        start(async () => {
          const ok = s.take(await saveVendor({ id: vendor?.id, name: get("name"), phone: get("phone"), address: get("address"), notes: get("notes") }));
          if (ok && !vendor) form.reset();
        });
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <label className="block">
        <span className="text-sm font-medium">Vendor name</span>
        <input name="name" defaultValue={vendor?.name} autoComplete="off" maxLength={100} className={s.box("name")} />
        {s.err("name")}
      </label>
      <label className="block">
        <span className="text-sm font-medium">Phone <span className="font-normal text-muted">(optional)</span></span>
        <input name="phone" defaultValue={vendor?.phone} inputMode="tel" autoComplete="off" maxLength={20} className={s.box("phone")} />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Address <span className="font-normal text-muted">(optional)</span></span>
        <input name="address" defaultValue={vendor?.address} autoComplete="off" maxLength={300} className={s.box("address")} />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Notes <span className="font-normal text-muted">(GSTIN, bank details…)</span></span>
        <input name="notes" defaultValue={vendor?.notes} autoComplete="off" maxLength={500} className={s.box("notes")} />
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? "Saving…" : vendor ? "Save vendor" : "Add vendor"}
        </button>
        {s.message && <span className="text-sm text-green-700">{s.message}</span>}
        {s.error && <span className="text-sm text-red-700">{s.error}</span>}
      </div>
    </form>
  );
}
