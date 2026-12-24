"use server";

import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export type NotificationItem = { id: string; title: string; body: string | null; link: string | null; read: boolean; createdAt: string };
export type NotificationSummary = { unread: number; items: NotificationItem[] };

/** The signed-in user's latest notifications (the bell polls this). */
export async function pollNotifications(): Promise<NotificationSummary> {
  const user = await getCurrentUser();
  if (!user) return { unread: 0, items: [] };
  const [unread, rows] = await Promise.all([
    db.notification.count({ where: { userId: user.id, readAt: null } }),
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 15 }),
  ]);
  return {
    unread,
    items: rows.map((n) => ({
      id: n.id, title: n.title, body: n.body, link: n.link, read: n.readAt !== null, createdAt: n.createdAt.toISOString(),
    })),
  };
}

export async function markNotificationRead(id: string) {
  const user = await getCurrentUser();
  if (!user) return;
  await db.notification.updateMany({ where: { id: String(id), userId: user.id, readAt: null }, data: { readAt: new Date() } });
}

export async function markAllNotificationsRead() {
  const user = await getCurrentUser();
  if (!user) return;
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
}
