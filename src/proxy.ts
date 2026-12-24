import { NextResponse, type NextRequest } from "next/server";
import { AREA_ROLES, ROLE_HOME, areaFor } from "@/lib/roles";
import { SESSION_COOKIE, verifySession } from "@/lib/session-token";

/**
 * Optimistic check only: bounce signed-out users to a sign-in page (staff areas → /admin/login,
 * customer account → /login) and send users to their own dashboard. Pages still call
 * requireRole(), which re-checks the DB.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next(); // the staff sign-in page itself
  const area = areaFor(pathname);
  if (!area) return NextResponse.next();
  // Note: the sign-in pages are never redirected here. A cookie can be validly signed but belong to a
  // suspended or deleted user; bouncing it away from /login would loop with requireRole().

  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

  if (!session) return NextResponse.redirect(new URL(area === "/account" ? "/login" : "/admin/login", request.url));
  if (!AREA_ROLES[area].includes(session.role)) {
    return NextResponse.redirect(new URL(ROLE_HOME[session.role], request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/seller/:path*", "/catalog/:path*", "/production/:path*", "/admin/:path*"],
};
