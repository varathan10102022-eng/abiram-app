"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { BrandLogo } from "./brand-logo";
import { usePathname, useSearchParams } from "next/navigation";

export type NavItem = { label: string; href?: string; group?: string };

function isActive(href: string, pathname: string, search: string, all: NavItem[]) {
  const [path, query] = href.split("?");
  if (query) return pathname === path && search === query;
  if (pathname === path) return !search || !all.some((i) => i.href?.startsWith(`${path}?`));
  // Deeper pages (e.g. /seller/orders/123) light up their section, unless a closer item matches.
  return pathname.startsWith(`${path}/`) && !all.some((i) => i.href && i.href !== href && i.href.length > path.length && pathname.startsWith(i.href.split("?")[0]));
}

/** Sidebar / drawer links with the current page highlighted. */
export function NavLinks({ items, onNavigate, vertical = true }: { items: NavItem[]; onNavigate?: () => void; vertical?: boolean }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return (
    <nav className={vertical ? "flex flex-col gap-0.5" : "flex gap-1"}>
      {items.map((item) =>
        item.href ? (
          <Link
            key={item.label}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive(item.href, pathname, search, items) ? "page" : undefined}
            className="whitespace-nowrap rounded-lg px-3 py-2.5 text-sm hover:bg-brand-soft aria-[current=page]:bg-brand-soft aria-[current=page]:font-medium aria-[current=page]:text-brand md:py-2"
          >
            {item.label}
          </Link>
        ) : (
          <span key={item.label} className="flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-muted/70">
            {item.label}
            <span className="rounded bg-stone-100 px-1.5 text-[10px] uppercase tracking-wide">soon</span>
          </span>
        ),
      )}
    </nav>
  );
}

/** Phones: slim top bar with a ☰ button that opens the menu as a drawer. */
export function MobileMenu({ title, items, account, bell }: { title: string; items: NavItem[]; account: ReactNode; bell?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const current = items.find((i) => i.href && isActive(i.href, pathname, "", items))?.label;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // don't scroll the page behind the drawer
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <div className="sticky top-0 z-30 md:hidden print:hidden">
      <div className="flex items-center gap-3 border-b border-border bg-surface/95 px-3 py-2.5 backdrop-blur">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          className="rounded-lg p-2 hover:bg-brand-soft"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
          </svg>
        </button>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold">{current ?? title}</p>
          <p className="truncate text-xs text-muted">{title}</p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {bell}
          <Link href="/" aria-label="Abirami Home Furniture — website">
            <BrandLogo variant="mark" className="h-9 w-9" />
          </Link>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <BrandLogo className="h-8 w-auto" />
                <p className="mt-1 text-xs text-muted">{title}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-lg p-2 text-xl leading-none hover:bg-brand-soft">
                ×
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              <NavLinks items={items} onNavigate={() => setOpen(false)} />
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">{account}</div>
          </div>
        </div>
      )}
    </div>
  );
}
