"use client";

import { useState, useTransition } from "react";
import { setCustomerPassword } from "./actions";

/** "Has account" with a small form to set a new password when the customer forgot theirs. */
export function CustomerPasswordButton({ userId, name, hasPassword }: { userId: string; name: string; hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="min-w-40 space-y-1">
      <p className="text-xs">{hasPassword ? "✓ Has account" : "Old account (no password)"}</p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="text-xs font-medium text-brand hover:underline">
          {hasPassword ? "Reset password" : "Set password"}
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await setCustomerPassword(userId, password);
              setMessage({ ok: res.ok, text: res.message });
              if (res.ok) {
                setPassword("");
                setOpen(false);
              }
            });
          }}
          className="flex gap-1"
        >
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={`New password for ${name.split(" ")[0]}`}
            aria-label={`New password for ${name}`}
            autoComplete="off"
            className="w-36 rounded border border-border px-2 py-1 text-xs"
          />
          <button disabled={pending} className="rounded bg-brand px-2 py-1 text-xs font-medium text-white disabled:opacity-60">
            {pending ? "…" : "Save"}
          </button>
        </form>
      )}
      {message && <p className={`text-xs ${message.ok ? "text-green-700" : "text-red-700"}`}>{message.text}</p>}
    </div>
  );
}
