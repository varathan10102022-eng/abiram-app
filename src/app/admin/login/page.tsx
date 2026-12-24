import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import { getCurrentUser } from "@/lib/auth";
import { loginMode } from "@/lib/otp";
import { ROLE_HOME } from "@/lib/roles";
import { LoginForm } from "@/app/login/login-form";

// Staff only, and not linked from the website: keep it out of search engines.
export const metadata: Metadata = { title: "Staff sign in", robots: { index: false, follow: false } };

// Reads the login session (signed-in staff go straight to their area), so it renders per request.
export const instant = false;

/** Sign-in for shop staff — master admin, sellers, catalog and production. Customers use /login. */
export default async function StaffLoginPage() {
  await connection();
  const user = await getCurrentUser();
  if (user && user.role !== "CUSTOMER") redirect(ROLE_HOME[user.role]);
  const codeMode = loginMode() === "code";

  return (
    <main className="flex flex-1 items-center justify-center bg-brand-strong px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center text-white">
          <BrandLogo variant="mark" className="mx-auto h-16 w-16 rounded-full bg-[#f6efe9] p-1" />
          <p className="mt-3 font-serif text-lg tracking-[0.2em]">ABIRAMI</p>
          <p className="text-xs tracking-[0.3em] text-accent">HOME FURNITURE</p>
          <h1 className="mt-5 text-2xl font-semibold">Staff sign in</h1>
          <p className="mt-1 text-sm text-white/70">
            For shop staff only. {codeMode ? "Use your mobile number and password." : "Use your registered mobile number."}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-lg">
          <Suspense>
            <LoginForm codeMode={codeMode} portal="staff" />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
