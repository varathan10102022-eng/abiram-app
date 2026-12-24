"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  markAllNotificationsRead,
  markNotificationRead,
  pollNotifications,
  type NotificationSummary,
} from "./notification-actions";

const POLL_MS = 20_000;
const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

/** 🔔 with the unread count. Checks for new notifications every 20 seconds while the tab is open. */
export function NotificationBell({ initial }: { initial: NotificationSummary }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const lastUnread = useRef(initial.unread);

  const refreshBell = useCallback(async () => {
    const next = await pollNotifications().catch(() => null);
    if (!next) return;
    if (next.unread > lastUnread.current) {
      setFlash(true);
      setTimeout(() => setFlash(false), 4000);
      router.refresh(); // new order / lead: update the page underneath too
    }
    lastUnread.current = next.unread;
    setData(next);
  }, [router]);

  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) refreshBell();
    }, POLL_MS);
    const onVisible = () => !document.hidden && refreshBell();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshBell]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function go(id: string, link: string | null) {
    setOpen(false);
    await markNotificationRead(id);
    if (link) router.push(link);
    refreshBell();
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${data.unread ? `, ${data.unread} unread` : ""}`}
        aria-expanded={open}
        className={`relative flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-lg hover:bg-brand-soft ${flash ? "animate-bounce ring-2 ring-accent" : ""}`}
      >
        <span aria-hidden>🔔</span>
        {data.unread > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1.5 text-center text-xs font-semibold leading-5 text-white">
            {data.unread > 99 ? "99+" : data.unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-50 max-h-[70vh] overflow-y-auto rounded-xl border border-border bg-surface shadow-xl md:absolute md:inset-x-auto md:right-0 md:top-12 md:w-96">
          <div className="sticky top-0 flex items-center justify-between border-b border-border bg-surface px-4 py-3">
            <p className="font-semibold">Notifications</p>
            {data.unread > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await markAllNotificationsRead();
                  refreshBell();
                }}
                className="text-sm text-brand hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>
          {data.items.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted">No notifications yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => go(n.id, n.link)}
                    className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-brand-soft ${n.read ? "" : "bg-accent-soft/40"}`}
                  >
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-brand"}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${n.read ? "" : "font-semibold"}`}>{n.title}</span>
                      {n.body && <span className="block text-xs text-muted">{n.body}</span>}
                      <span className="mt-0.5 block text-xs text-muted">{ago(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
