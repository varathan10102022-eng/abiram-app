"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const SELLER_TABS = [
  {
    label: "Store",
    href: "/",
    match: (p: string) => p === "/" || p.startsWith("/shop") || p.startsWith("/products") || p === "/cart" || p === "/checkout" || p === "/gallery",
    icon: icon(<><path d="M3 10.5 12 4l9 6.5" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-5h4v5" /></>),
  },
  {
    label: "Stock",
    href: "/seller/stock",
    match: (p: string) => p.startsWith("/seller/stock") || p.startsWith("/seller/transfers"),
    icon: icon(<><path d="M3.5 8 12 4l8.5 4-8.5 4z" /><path d="M3.5 8v8l8.5 4 8.5-4V8" /><path d="M12 12v8" /></>),
  },
  {
    label: "Billing",
    href: "/seller/billing",
    match: (p: string) => p.startsWith("/seller/billing") || p.startsWith("/seller/sales") || p.startsWith("/seller/quotations"),
    icon: icon(<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></>),
  },
  {
    label: "Ongoing",
    href: "/seller/ongoing",
    match: (p: string) => p.startsWith("/seller/ongoing") || p.startsWith("/seller/orders"),
    icon: icon(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>),
  },
];

const ADMIN_TABS = [
  {
    label: "Overview",
    href: "/admin",
    match: (p: string) => p === "/admin",
    icon: icon(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>),
  },
  {
    label: "In hand",
    href: "/admin/in-hand",
    match: (p: string) => p.startsWith("/admin/in-hand") || p.startsWith("/admin/sales"),
    icon: icon(<><path d="M3.5 8 12 4l8.5 4-8.5 4z" /><path d="M3.5 8v8l8.5 4 8.5-4V8" /><path d="M12 12v8" /></>),
  },
  {
    label: "Most quoted",
    href: "/admin/most-quoted",
    match: (p: string) => p.startsWith("/admin/most-quoted"),
    icon: icon(<><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></>),
  },
  {
    label: "Attendance",
    href: "/admin/attendance",
    match: (p: string) => p.startsWith("/admin/attendance"),
    icon: icon(<><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><path d="m9.5 10 1.8 1.8 3.2-3.3" /></>),
  },
];

const ACCOUNTS_TABS = [
  {
    label: "Overview",
    href: "/accounts/overview",
    match: (p: string) => p.startsWith("/accounts/overview"),
    icon: icon(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>),
  },
  {
    label: "Purchases",
    href: "/accounts/purchases",
    match: (p: string) => p.startsWith("/accounts/purchases") || p.startsWith("/accounts/vendors"),
    icon: icon(<><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>),
  },
  {
    label: "Billing",
    href: "/accounts",
    match: (p: string) => p === "/accounts" || p.startsWith("/accounts/sales") || p.startsWith("/accounts/quotations"),
    icon: icon(<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></>),
  },
  {
    label: "Allowance",
    href: "/accounts/allowance",
    match: (p: string) => p.startsWith("/accounts/allowance"),
    icon: icon(<><circle cx="12" cy="12" r="8.5" /><path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.5.8-2.5 1.9 0 2.7 5.2 1.2 5.2 3.9 0 1.1-1.1 2-2.7 2-1.2 0-2.2-.5-2.8-1.4M12 6.5V8m0 8v1.5" /></>),
  },
];

const PRODUCTION_TABS = [
  {
    label: "Pending orders",
    href: "/production",
    // The order list and each job card (/production/<id>), but not the other tabs.
    match: (p: string) => p === "/production" || (p.startsWith("/production/") && !/^\/production\/(labours|semi-finished|report|piece-rates|consumables|attendance)/.test(p)),
    icon: icon(<><path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z" /><path d="M8 6H6.5A1.5 1.5 0 0 0 5 7.5v12A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-12A1.5 1.5 0 0 0 17.5 6H16" /><path d="M9 12h6M9 16h4" /></>),
  },
  {
    label: "Labours",
    href: "/production/labours",
    match: (p: string) => p.startsWith("/production/labours"),
    icon: icon(<><circle cx="9" cy="8" r="3.2" /><path d="M3 20a6 6 0 0 1 12 0" /><circle cx="17.5" cy="9" r="2.5" /><path d="M16.5 14.2A5 5 0 0 1 21 19" /></>),
  },
  {
    label: "Semi-finished",
    href: "/production/semi-finished",
    match: (p: string) => p.startsWith("/production/semi-finished"),
    icon: icon(<><path d="M3.5 8 12 4l8.5 4-8.5 4z" /><path d="M3.5 12l8.5 4 8.5-4" /><path d="M3.5 16l8.5 4 8.5-4" /></>),
  },
  {
    label: "Daily report",
    href: "/production/report",
    match: (p: string) => p.startsWith("/production/report"),
    icon: icon(<><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /><path d="M9 17v-3M12 17v-5M15 17v-2" /></>),
  },
];

/**
 * Accountant on phones: Overview, Purchase bills, Billing and Allowance as tabs at the bottom;
 * every other screen is in the ☰ menu at the top right.
 *
 * Master admin on phones: Overview, Orders in hand, Most quoted and Attendance as tabs at the bottom;
 * every other screen is in the ☰ menu at the top right.
 *
 * Sellers on phones: app-style tabs at the bottom — Store, Stock, Billing, Ongoing orders.
 * Everything else (transfers, report, attendance, log out) is in the menu at the top right.
 * While shown it sets the "has-tabbar" class, so the page leaves room and bottom bars sit above it.
 */
export function SellerTabBar({ area = "seller" }: { area?: "seller" | "admin" | "accounts" | "production" }) {
  const tabs = area === "admin" ? ADMIN_TABS : area === "accounts" ? ACCOUNTS_TABS : area === "production" ? PRODUCTION_TABS : SELLER_TABS;
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    document.documentElement.classList.add("has-tabbar");
    const t = setTimeout(() => setMounted(true), 0);
    return () => {
      clearTimeout(t);
      document.documentElement.classList.remove("has-tabbar");
    };
  }, []);
  // Rendered into <body>: inside the blurred header "fixed" would stick to the header, not the screen.
  if (!mounted) return null;

  return createPortal(
    <nav
      aria-label={area === "admin" ? "Owner tabs" : area === "accounts" ? "Accountant tabs" : area === "production" ? "Production tabs" : "Seller tabs"}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden"
    >
      <ul className="grid grid-cols-4">
        {tabs.map((t) => {
          const active = t.match(pathname);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-0.5 whitespace-nowrap text-[11px] font-medium ${active ? "text-brand" : "text-muted"}`}
              >
                <span className={`flex h-8 w-12 items-center justify-center rounded-full ${active ? "bg-brand-soft" : ""}`}>{t.icon}</span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>,
    document.body,
  );
}
