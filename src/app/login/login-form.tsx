"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LOGIN_PATH, safeNext, type Portal } from "@/lib/roles";
import { loginAction, type LoginState } from "./actions";
import { limitMobile } from "@/lib/mobile-input";

const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const buttonClass =
  "w-full rounded-lg bg-brand px-4 py-2.5 font-medium text-white hover:bg-brand-strong disabled:opacity-60";

function MobileField({ defaultValue }: { defaultValue?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">Mobile number</span>
      <div className="flex items-center gap-2">
        <span className="rounded-lg border border-border bg-brand-soft px-3 py-2.5 text-muted">+91</span>
        <input
          name="mobile"
          inputMode="numeric"
          autoComplete="tel-national"
          onInput={limitMobile}
          defaultValue={defaultValue}
          placeholder="10-digit mobile number"
          required
          autoFocus
          className={inputClass}
        />
      </div>
    </label>
  );
}

/**
 * `portal`: staff or customer page. Customers always use mobile number + password; staff do on the
 * hosted site (`codeMode`) and get an OTP locally.
 */
export function LoginForm({ codeMode, portal = "customer" }: { codeMode: boolean; portal?: Portal }) {
  const next = safeNext(useSearchParams().get("next"));
  const portalField = (
    <>
      <input type="hidden" name="portal" value={portal} />
      {next && <input type="hidden" name="next" value={next} />}
    </>
  );
  const passwordFirst = codeMode || portal === "customer";
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, { step: passwordFirst ? "code" : "mobile" });

  if (state.step === "code") {
    return (
      <form action={formAction} className="space-y-4">
        {portalField}
        <MobileField defaultValue={state.mobile} />
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Password</span>
          <input name="code" type="password" autoComplete="current-password" maxLength={64} required className={inputClass} />
          <span className="block text-xs text-muted">
            {portal === "staff"
              ? "Set by the master admin. Forgot it? Ask the master admin to set a new one."
              : "Forgot it? Call or WhatsApp your nearest showroom and we'll reset it."}
          </span>
        </label>
        {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
        <button disabled={pending} className={buttonClass}>
          {pending ? "Checking…" : "Sign in"}
        </button>
        {portal === "customer" && (
          <div className="space-y-2 border-t border-border pt-4 text-center">
            <p className="text-sm text-muted">New here? It&apos;s free and takes a minute.</p>
            <Link
              href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}
              className="block w-full rounded-lg border-2 border-brand px-4 py-2.5 font-semibold text-brand hover:bg-brand-soft"
            >
              Create account
            </Link>
          </div>
        )}
      </form>
    );
  }

  if (state.step === "mobile") {
    return (
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="intent" value="send" />
        {portalField}
        <MobileField defaultValue={state.mobile} />
        {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
        <button disabled={pending} className={buttonClass}>
          {pending ? "Sending…" : "Send OTP"}
        </button>
      </form>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="mobile" value={state.mobile} />
      {portalField}
      <p className="text-sm text-muted">{state.info ?? `Enter the OTP sent to +91 ${state.mobile}.`}</p>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">6-digit OTP</span>
        <input
          name="otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          autoFocus
          className={`${inputClass} font-mono tracking-[0.4em]`}
        />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button name="intent" value="verify" disabled={pending} className={buttonClass}>
        {pending ? "Checking…" : "Verify & sign in"}
      </button>
      <div className="flex justify-between text-sm">
        <button name="intent" value="resend" formNoValidate disabled={pending} className="text-brand hover:underline">
          Resend OTP
        </button>
        <a href={LOGIN_PATH[portal]} className="text-muted hover:underline">Change number</a>
      </div>
    </form>
  );
}
