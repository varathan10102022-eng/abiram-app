import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" aria-label="Abirami Home Furniture — back to shop" className="inline-block">
            <BrandLogo className="mx-auto h-14 w-auto" priority />
          </Link>
          <p className="mt-2">
            <Link href="/" className="text-sm text-muted hover:underline">← Back to shop</Link>
          </p>
          <h1 className="mt-3 text-2xl font-semibold">Create your account</h1>
          <p className="mt-1 text-sm text-muted">Free, takes a minute. Save products to your cart and track your orders.</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          <Suspense>
            <SignupForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
