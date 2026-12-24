import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { ROLE_HOME, type RoleName } from "./roles";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "./session-token";

export type CurrentUser = {
  id: string;
  name: string;
  mobile: string;
  role: RoleName;
  branchId: string | null;
  branchName: string | null;
};

export async function createSession(userId: string, role: RoleName) {
  const token = await signSession({ userId, role });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * Reads the session cookie and re-checks the user in the database, so a
 * suspended account is locked out immediately. Returns null when signed out.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;

  const user = await db.user.findUnique({
    where: { id: session.userId },
    include: { branch: { select: { name: true } } },
  });
  if (!user || user.status !== "ACTIVE") return null;

  return {
    id: user.id,
    name: user.name,
    mobile: user.mobile,
    role: user.role,
    branchId: user.branchId,
    branchName: user.branch?.name ?? null,
  };
}

/** Use at the top of every protected page and server action. */
export async function requireRole(...roles: RoleName[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  // Staff pages send signed-out visitors to the staff sign-in; customer pages to the website's.
  if (!user) redirect(roles.includes("CUSTOMER") ? "/login" : "/admin/login");
  if (!roles.includes(user.role)) redirect(ROLE_HOME[user.role]);
  return user;
}
