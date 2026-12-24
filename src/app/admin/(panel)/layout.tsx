import { Suspense } from "react";
import { SiteHeader } from "@/components/shop/site-header";

// Every dashboard page reads the login session, so it renders per request.
export const instant = false;

/** Same header as the seller pages and the store: name dropdown, notifications and the admin menu bar. */
export default function Layout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 print:max-w-none print:p-0">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
      </main>
    </div>
  );
}
