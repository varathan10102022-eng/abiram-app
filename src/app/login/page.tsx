import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { loginMode } from "@/lib/otp";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  const codeMode = loginMode() === "code";

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <Link href="/" aria-label="Abirami Home Furniture — back to shop" className="inline-block">
            <BrandLogo className="mx-auto h-14 w-auto" priority />
          </Link>
          <p className="mt-2">
            <Link href="/" className="text-sm text-muted hover:underline">← Back to shop</Link>
          </p>
          <h1 className="mt-3 text-2xl font-semibold">Sign in</h1>
          <p className="mt-1 text-sm text-muted">Use your mobile number and password to see your cart and orders.</p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          <Suspense>
            <LoginForm codeMode={codeMode} portal="customer" />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
