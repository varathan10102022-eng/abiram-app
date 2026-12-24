// Shared by server code, the proxy and client components — keep it free of server-only imports.

export const ROLES = ["CUSTOMER", "SELLER", "CATALOG_ADMIN", "MASTER_ADMIN", "PRODUCTION", "ACCOUNTANT"] as const;
export type RoleName = (typeof ROLES)[number];

export const ROLE_LABEL: Record<RoleName, string> = {
  CUSTOMER: "Customer",
  SELLER: "Seller / Branch Staff",
  CATALOG_ADMIN: "Product Catalog Admin",
  MASTER_ADMIN: "Master Admin",
  PRODUCTION: "Production Staff",
  ACCOUNTANT: "Accountant",
};

/** Where each role lands after login. */
export const ROLE_HOME: Record<RoleName, string> = {
  CUSTOMER: "/account",
  SELLER: "/seller",
  CATALOG_ADMIN: "/catalog",
  MASTER_ADMIN: "/admin",
  PRODUCTION: "/production",
  ACCOUNTANT: "/accounts/overview",
};

/** Staff sign in at /admin/login (never linked from the website); customers at /login. */
export type Portal = "staff" | "customer";
export const LOGIN_PATH: Record<Portal, string> = { staff: "/admin/login", customer: "/login" };

/** A page on this site to return to after signing in — never another site. */
export function safeNext(next: unknown): string | null {
  const s = typeof next === "string" ? next : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") && s.length < 300 ? s : null;
}

/** Which roles may open each protected area. Master admin can see everything. */
export const AREA_ROLES: Record<string, RoleName[]> = {
  "/account": ["CUSTOMER"],
  "/seller": ["SELLER", "MASTER_ADMIN"],
  // The accountant approves products too (review queue and review screen); only the catalog admin and master admin add products.
  "/catalog": ["CATALOG_ADMIN", "MASTER_ADMIN", "ACCOUNTANT"],
  "/production": ["PRODUCTION", "MASTER_ADMIN"],
  "/admin": ["MASTER_ADMIN"],
  // Stock, product edits and bulk import are the catalog admin's job too.
  "/admin/stock": ["MASTER_ADMIN", "CATALOG_ADMIN"],
  "/admin/products": ["MASTER_ADMIN", "CATALOG_ADMIN"],
  "/admin/import": ["MASTER_ADMIN", "CATALOG_ADMIN"],
  "/accounts": ["ACCOUNTANT", "MASTER_ADMIN"],
};

/** The staff roles an accountant may add and edit — never a master admin or another accountant. */
export const ACCOUNTANT_STAFF_ROLES = ["SELLER", "CATALOG_ADMIN", "PRODUCTION"] as const satisfies readonly RoleName[];

/** Staff who mark attendance at their showroom by phone location (everyone except the master admin). */
export const ATTENDANCE_ROLES = ["SELLER", "ACCOUNTANT", "PRODUCTION", "CATALOG_ADMIN"] as const satisfies readonly RoleName[];

/** The most specific protected area a path is in (e.g. /admin/stock before /admin). */
export function areaFor(pathname: string): string | undefined {
  return Object.keys(AREA_ROLES)
    .sort((a, b) => b.length - a.length)
    .find((a) => pathname === a || pathname.startsWith(a + "/"));
}

export function isValidMobile(mobile: string) {
  return /^[6-9]\d{9}$/.test(mobile);
}
