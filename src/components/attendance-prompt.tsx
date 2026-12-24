"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MarkButton } from "@/app/seller/attendance/mark-button";

const KEY = "abf_attendance_later";

/**
 * Morning pop-up (see attendanceReminder): "Mark your attendance". Marking closes it for good today
 * (the page refreshes and the server stops sending it). "Later" hides it for today on this phone;
 * attendance can still be marked from the menu.
 */
export function AttendancePrompt({ date, name, branchName, until }: { date: string; name: string; branchName: string; until: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    // Read after mounting: the server can't see what was dismissed on this phone.
    const t = setTimeout(() => setShow(localStorage.getItem(KEY) !== date), 0);
    return () => clearTimeout(t);
  }, [date]);
  if (!show) return null;

  const later = () => {
    localStorage.setItem(KEY, date);
    setShow(false);
  };
  const first = name.trim().split(/\s+/)[0] || name;

  // Rendered into <body>, so it covers the screen even when placed inside the blurred header.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center print:hidden" role="dialog" aria-modal="true" aria-labelledby="att-title">
      <div className="w-full max-w-sm rounded-2xl bg-surface p-5 shadow-xl">
        <p className="text-3xl" aria-hidden>👋</p>
        <h2 id="att-title" className="mt-2 text-lg font-semibold">Good morning, {first}!</h2>
        <p className="mt-1 text-sm text-muted">
          Mark your attendance for today at <b className="text-foreground">{branchName}</b>. Turn on Location — your phone must be at
          the showroom.
        </p>
        <div className="mt-4">
          <MarkButton kind="in" label="📍 Mark present" />
        </div>
        <button type="button" onClick={later} className="mt-3 w-full rounded-xl px-4 py-2.5 text-sm font-medium text-muted hover:bg-brand-soft">
          Later
        </button>
        <p className="mt-1 text-center text-xs text-muted">This reminder shows until {until}. After that, use the menu → Attendance.</p>
      </div>
    </div>,
    document.body,
  );
}
