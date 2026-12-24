import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import { logoutAction } from "@/app/login/actions";
import { MobileMenu, NavLinks, type NavItem } from "./nav-menu";
import { BrandLogo } from "./brand-logo";
import { NotificationBell } from "./notification-bell";
import { pollNotifications } from "./notification-actions";
import { AttendancePromptGate } from "./attendance-prompt-gate";

/** Sidebar items per area. Items without href are planned screens, shown as "soon". */
export const AREA_NAV: Record<string, { title: string; items: NavItem[] }> = {
  admin: {
    title: "Master Admin",
    items: [
      // `group`: the department's drop-down (items of one group stay together).
      { label: "Overview", href: "/admin" },
      { label: "Ongoing orders", href: "/admin/ongoing", group: "Sales" },
      { label: "Orders in hand", href: "/admin/in-hand", group: "Sales" },
      { label: "Custom orders", href: "/catalog/custom", group: "Sales" },
      { label: "Billing", href: "/admin/billing", group: "Sales" },
      { label: "Most quoted", href: "/admin/most-quoted", group: "Sales" },
      { label: "Leads & visits", href: "/admin/leads", group: "Sales" },
      { label: "Customers", href: "/admin/customers", group: "Sales" },
      { label: "Stock sheet", href: "/admin/stock", group: "Stock & products" },
      { label: "Seller uploads", href: "/admin/uploads", group: "Stock & products" },
      { label: "Payments", href: "/accounts/payments", group: "Accounts" },
      { label: "Purchases", href: "/accounts/purchases", group: "Accounts" },
      { label: "Vendors", href: "/accounts/vendors", group: "Accounts" },
      { label: "Weekly allowance", href: "/accounts/allowance", group: "Accounts" },
      { label: "Staff & labour", href: "/admin/staff", group: "Staff" },
      { label: "Attendance", href: "/admin/attendance", group: "Staff" },
      { label: "Showrooms", href: "/admin/showrooms", group: "Settings" },
      // The website's home page, category photos and showroom details (linked from each other).
      { label: "Website settings", href: "/admin/home", group: "Settings" },
    ],
  },
  seller: {
    title: "Seller",
    items: [
      { label: "Home (store)", href: "/" },
      { label: "Ongoing orders", href: "/seller/ongoing" },
      { label: "Custom orders", href: "/seller/custom-orders" },
      { label: "Stock sheet", href: "/seller/stock" },
      { label: "Add product", href: "/seller/products/new" },
      { label: "My products", href: "/seller/products" },
      { label: "Billing", href: "/seller/billing" },
      { label: "Transfers", href: "/seller/transfers" },
      { label: "Report", href: "/seller/report" },
      { label: "Attendance", href: "/seller/attendance" },
    ],
  },
  accounts: {
    title: "Accounts",
    items: [
      { label: "Store home", href: "/" },
      // The first four are the bottom tabs on phones; the rest are in the top-right menu.
      { label: "Overview", href: "/accounts/overview" },
      { label: "Purchase bills", href: "/accounts/purchases" },
      { label: "Billing", href: "/accounts" },
      { label: "Allowance", href: "/accounts/allowance" },
      { label: "Labours", href: "/accounts/labours" },
      { label: "Staff", href: "/accounts/staff" },
      // Same review queue as the catalog admin: approve, return or publish the products sellers add (Returned and Published are tabs on that page).
      { label: "Pending products", href: "/catalog" },
      { label: "Payments", href: "/accounts/payments" },
      { label: "Vendors", href: "/accounts/vendors" },
      { label: "Attendance", href: "/accounts/attendance" },
    ],
  },
  catalog: {
    title: "Catalog Admin",
    items: [
      { label: "Pending review", href: "/catalog" },
      { label: "Returned", href: "/catalog?status=RETURNED" },
      { label: "Published", href: "/catalog?status=PUBLISHED" },
      { label: "Custom orders", href: "/catalog/custom" },
      { label: "Add product", href: "/catalog/products/new" },
      // Stock and prices: the same sheet, bulk edit and import the master admin uses.
      { label: "Stock sheet", href: "/admin/stock" },
      { label: "Stock count", href: "/catalog/stock-count" },
      { label: "Attendance", href: "/catalog/attendance" },
    ],
  },
  production: {
    title: "Production",
    items: [
      // The first four are the bottom tabs on phones; the rest are in the top-right menu.
      { label: "Pending orders", href: "/production" },
      { label: "Labours", href: "/production/labours" },
      { label: "Semi-finished stock", href: "/production/semi-finished" },
      { label: "Daily report", href: "/production/report" },
      { label: "Piece rates", href: "/production/piece-rates" },
      { label: "Consumables", href: "/production/consumables" },
      { label: "Attendance", href: "/production/attendance" },
    ],
  },
  account: {
    title: "My account",
    items: [
      { label: "Overview", href: "/account" },
      { label: "Profile & address" },
    ],
  },
};

export function DashboardShell({ area, children }: { area: keyof typeof AREA_NAV; children: ReactNode }) {
  const nav = AREA_NAV[area];
  const badge = (
    <Suspense fallback={<span className="h-5 w-40 animate-pulse rounded bg-stone-100" />}>
      <UserBadge />
    </Suspense>
  );
  const bell = area === "account" ? null : (
    <Suspense fallback={<span className="h-10 w-10 rounded-full border border-border" />}>
      <Bell />
    </Suspense>
  );
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      {/* Phones: top bar + slide-in menu. */}
      <Suspense fallback={<div className="h-14 border-b border-border bg-surface md:hidden" />}>
        <MobileMenu title={nav.title} items={nav.items} account={badge} bell={bell} />
      </Suspense>

      {/* Tablets and computers: fixed sidebar. */}
      <aside className="hidden border-r border-border bg-surface print:hidden md:block md:w-60 md:shrink-0">
        <div className="px-4 py-4">
          <Link href="/" aria-label="Abirami Home Furniture — website" className="block">
            <BrandLogo className="h-9 w-auto" />
          </Link>
          <p className="mt-1 text-xs text-muted">{nav.title}</p>
        </div>
        <div className="px-2 pb-4">
          <Suspense>
            <NavLinks items={nav.items} />
          </Suspense>
        </div>
      </aside>

      {area !== "account" && (
        <Suspense>
          <AttendancePromptGate />
        </Suspense>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="hidden items-center justify-end gap-4 border-b border-border bg-surface px-8 py-3 print:hidden md:flex">
          {bell}
          {badge}
        </header>
        <main className="flex-1 px-4 py-5 md:px-8 md:py-6 print:p-0">
          <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}

async function Bell() {
  return <NotificationBell initial={await pollNotifications()} />;
}

async function UserBadge() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <>
      <div className="text-right text-sm leading-tight">
        <p className="font-medium">{user.name}</p>
        <p className="text-xs text-muted">
          {ROLE_LABEL[user.role]}
          {user.branchName ? ` · ${user.branchName}` : ""}
        </p>
      </div>
      <form action={logoutAction}>
        <button className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-brand-soft">Log out</button>
      </form>
    </>
  );
}
