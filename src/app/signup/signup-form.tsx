"use client";

import { useActionState, useState, type InputHTMLAttributes } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { safeNext } from "@/lib/roles";
import { signupAction, type SignupState } from "./actions";
import { limitMobile } from "@/lib/mobile-input";

const inputClass =
  "w-full rounded-lg border bg-surface px-3 py-2.5 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export function SignupForm() {
  const next = safeNext(useSearchParams().get("next"));
  const [state, formAction, pending] = useActionState<SignupState, FormData>(signupAction, {});
  const [showPw, setShowPw] = useState(false);
  const f = state.fields ?? {};
  const v = state.values ?? {};

  const field = (name: string, label: string, hint: string | null, props: InputHTMLAttributes<HTMLInputElement>) => (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      <input name={name} defaultValue={v[name]} aria-invalid={Boolean(f[name])} className={`${inputClass} ${f[name] ? "border-red-500" : "border-border"}`} {...props} />
      {hint && !f[name] && <span className="block text-xs text-muted">{hint}</span>}
      {f[name] && <span className="block text-xs text-red-700">{f[name]}</span>}
    </label>
  );

  return (
    <form action={formAction} noValidate className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      {field("name", "Your name", null, { autoComplete: "name", required: true, autoFocus: true })}

      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Mobile number</span>
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-border bg-brand-soft px-3 py-2.5 text-muted">+91</span>
          <input
            name="mobile"
            defaultValue={v.mobile}
            inputMode="numeric"
            autoComplete="tel-national"
            onInput={limitMobile}
            placeholder="10-digit mobile number"
            aria-invalid={Boolean(f.mobile)}
            className={`${inputClass} ${f.mobile ? "border-red-500" : "border-border"}`}
          />
        </div>
        {f.mobile ? (
          <span className="block text-xs text-red-700">
            {f.mobile}{" "}
            {f.mobile.includes("Sign in") && (
              <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-semibold underline">Sign in</Link>
            )}
          </span>
        ) : (
          <span className="block rounded-md bg-emerald-50 px-2 py-1 text-xs text-emerald-900">
            💬 Give your <strong>WhatsApp number</strong> to get offers and order updates quickly. You&apos;ll sign in with this number.
          </span>
        )}
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        {field("city", "Town / city", null, { autoComplete: "address-level2", placeholder: "e.g. Pudukkottai" })}
        {field("area", "Nearby location", "Area or landmark near you", { placeholder: "e.g. Near bus stand" })}
      </div>

      {field("password", "Password", `At least 6 characters`, { type: showPw ? "text" : "password", autoComplete: "new-password", maxLength: 64 })}
      {field("confirm", "Confirm password", null, { type: showPw ? "text" : "password", autoComplete: "new-password", maxLength: 64 })}
      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} className="accent-[var(--brand)]" />
        Show passwords
      </label>

      <button disabled={pending} className="w-full rounded-lg bg-brand px-4 py-2.5 font-medium text-white hover:bg-brand-strong disabled:opacity-60">
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="border-t border-border pt-4 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-semibold text-brand hover:underline">Sign in</Link>
      </p>
    </form>
  );
}
