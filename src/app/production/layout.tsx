import { Suspense } from "react";
import { SiteHeader } from "@/components/shop/site-header";

// Every production page reads the login session, so it renders per request.
export const instant = false;

/** Production pages share the store's header — name, notifications and the production menu — with tabs at the bottom on phones. */
export default function Layout({ children }: LayoutProps<"/production">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 print:max-w-none print:p-0">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
      </main>
    </div>
  );
}
