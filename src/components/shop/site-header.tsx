import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getShopMenu } from "@/lib/shop";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_HOME, ROLE_LABEL, type RoleName } from "@/lib/roles";
import { SellerViewFlag } from "@/lib/seller-view";
import { AREA_NAV } from "@/components/dashboard-shell";
import { BrandLogo } from "@/components/brand-logo";
import { NotificationBell } from "@/components/notification-bell";
import { pollNotifications } from "@/components/notification-actions";
import { CartButton } from "./cart-button";
import { CartAccountSync } from "./cart-account";
import { CollapseOnScroll } from "./collapse-on-scroll";
import { RoomMenu } from "./room-menu";
import { StaffBar, StaffMenu, type StaffLink } from "./staff-menu";
import { SellerTabBar } from "./seller-tab-bar";
import { AttendancePromptGate } from "@/components/attendance-prompt-gate";

/** Staff browsing the store get their own menu in the header instead of the shop's. */
const STAFF_AREA: Partial<Record<RoleName, keyof typeof AREA_NAV>> = {
  SELLER: "seller",
  MASTER_ADMIN: "admin",
  CATALOG_ADMIN: "catalog",
  PRODUCTION: "production",
  ACCOUNTANT: "accounts",
};

function staffLinks(role: RoleName): StaffLink[] | null {
  const area = STAFF_AREA[role];
  if (!area) return null;
  const links = AREA_NAV[area].items.flatMap((i) => (i.href ? [{ label: i.href === "/" ? "Store home" : i.label, href: i.href, group: i.group }] : []));
  return links.some((l) => l.href === "/") ? links : [{ label: "Store home", href: "/" }, ...links];
}

/**
 * The store's header. Customers: cart, account and the "shop by room" bar. Staff: notifications,
 * their name with their menu, and their menu as the bar — the same on the store and on the seller's
 * own pages, so the seller never switches between two layouts.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-t-[3px] border-b border-t-accent border-b-border bg-surface/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" aria-label="Abirami Home Furniture — home" className="shrink-0">
          <BrandLogo className="h-9 w-auto sm:h-11" priority />
        </Link>
        <nav className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Suspense fallback={<span className="w-16" />}>
            <AccountLink />
          </Suspense>
        </nav>
      </div>
      <Suspense fallback={<div className="h-[41px] border-t border-border" />}>
        <MenuBar />
      </Suspense>
    </header>
  );
}

/**
 * Signed in: a link back to your own area (staff: their name and menu). Signed out: "Sign in" for
 * customers — staff sign in at /admin/login, which the website never links to.
 */
async function AccountLink() {
  await connection();
  const user = await getCurrentUser();
  const cls = "rounded-lg px-3 py-2 text-sm text-muted hover:bg-brand-soft hover:text-foreground";
  if (!user) {
    return (
      <>
        <CartButton />
        <CartAccountSync account={{ kind: "guest" }} />
        <Link href="/login" className="whitespace-nowrap px-1 py-2 text-sm font-medium text-brand hover:underline sm:px-2">Sign in</Link>
        <Link href="/signup" className="whitespace-nowrap rounded-lg bg-brand px-2.5 py-2 text-sm font-semibold text-white hover:bg-brand-strong sm:px-3">
          <span className="sm:hidden">Sign up</span>
          <span className="hidden sm:inline">Create account</span>
        </Link>
      </>
    );
  }
  const links = staffLinks(user.role);
  if (links) {
    const detail = `${ROLE_LABEL[user.role]}${user.branchName ? ` · ${user.branchName}` : ""}`;
    return (
      <>
        {/* Only sellers use the cart (it becomes the customer's quotation); other staff don't need it. */}
        {user.role === "SELLER" && <CartButton />}
        <CartAccountSync account={{ kind: "staff" }} />
        {/* A seller's cart is the customer's list, which becomes a quotation. */}
        <SellerViewFlag on={user.role === "SELLER"} />
        <NotificationBell initial={await pollNotifications()} />
        <StaffMenu name={user.name} detail={detail} items={links} pinLogout={user.role === "MASTER_ADMIN"} />
        <AttendancePromptGate />
      </>
    );
  }
  const saved = await db.cartItem.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "asc" }, select: { variantId: true, qty: true } });
  return (
    <>
      <CartButton />
      <CartAccountSync account={{ kind: "customer", userId: user.id }} saved={saved} />
      <Link href={ROLE_HOME[user.role]} className={`${cls} font-medium text-brand`}>
        My account
      </Link>
    </>
  );
}

async function MenuBar() {
  await connection();
  const user = await getCurrentUser();
  const links = user && staffLinks(user.role);
  // Staff on phones: the menu (two lines) folds away while scrolling down, back on scrolling up.
  // Sellers, the accountant and the master admin on phones: app-style tabs at the bottom; the rest is in the ☰ menu at the top right.
  if (links && (user.role === "SELLER" || user.role === "MASTER_ADMIN" || user.role === "ACCOUNTANT" || user.role === "PRODUCTION")) {
    return (
      <>
        <div className="hidden md:block">
          <StaffBar items={links} />
        </div>
        <SellerTabBar area={user.role === "SELLER" ? "seller" : user.role === "ACCOUNTANT" ? "accounts" : user.role === "PRODUCTION" ? "production" : "admin"} />
      </>
    );
  }
  if (links) {
    return (
      <CollapseOnScroll>
        <StaffBar items={links} />
      </CollapseOnScroll>
    );
  }
  return <RoomMenu menu={await getShopMenu()} />;
}
