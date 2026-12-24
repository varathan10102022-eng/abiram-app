"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/login/actions";

/** `group`: the drop-down this link sits in (the master admin's menu, by department). */
export type StaffLink = { label: string; href: string; group?: string };

type Section = { group: string | null; items: StaffLink[] };

/** Links in order, with the ones of a group together. */
function sections(items: StaffLink[]): Section[] {
  const out: Section[] = [];
  for (const i of items) {
    const same = i.group && out.find((s) => s.group === i.group);
    if (same) same.items.push(i);
    else out.push({ group: i.group ?? null, items: [i] });
  }
  return out;
}

/** The department of the page you are on (its deeper pages too). */
const groupAt = (items: StaffLink[], pathname: string) => items.find((i) => i.group && (pathname === i.href || pathname.startsWith(`${i.href}/`)))?.group ?? null;

/**
 * Top right of the store for signed-in staff: their name, opening their menu and Log out.
 * `pinLogout` (master admin, whose menu is long): the menu ends above the phone tab bar and only
 * its links scroll, so Log out is always in view.
 */
export function StaffMenu({ name, detail, items, pinLogout = false }: { name: string; detail: string; items: StaffLink[]; pinLogout?: boolean }) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<string | null>(null); // the open department, one at a time
  const box = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // Close on a click outside or Escape (menu links close it themselves).
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", click);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const first = name.trim().split(/\s+/)[0] || name;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => {
          setGroup(groupAt(items, pathname));
          setOpen(!open);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Menu — ${name}`}
        className="flex h-10 items-center gap-2 rounded-full border border-border bg-surface px-2.5 text-sm font-medium hover:bg-brand-soft sm:py-1 sm:pl-1 sm:pr-3"
      >
        {/* Phones: a plain three-line menu button. */}
        <svg viewBox="0 0 24 24" className="h-5 w-5 sm:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        <span aria-hidden className="hidden h-7 w-7 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white sm:flex">
          {first.charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-[8rem] truncate sm:inline">{first}</span>
        <span aria-hidden className={`hidden text-xs text-muted transition sm:inline ${open ? "rotate-180" : ""}`}>▾</span>
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute right-0 top-full z-40 mt-2 w-64 rounded-xl border border-border bg-surface p-2 shadow-lg ${
            pinLogout ? "flex max-h-[calc(100dvh-5rem-var(--tabbar-h,0px))] flex-col" : "max-h-[calc(100dvh-5rem)] overflow-y-auto"
          }`}
        >
          <div className="shrink-0 border-b border-border px-3 pb-2 pt-1">
            <p className="truncate font-medium">{name}</p>
            <p className="truncate text-xs text-muted">{detail}</p>
          </div>
          <div className={`py-1 ${pinLogout ? "min-h-0 overflow-y-auto overscroll-contain" : ""}`}>
            {sections(items).map((s) => {
              const links = s.items.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={`block rounded-lg px-3 py-2 text-sm hover:bg-brand-soft ${pathname === i.href ? "font-medium text-brand" : ""}`}
                >
                  {i.label}
                </Link>
              ));
              if (!s.group) return links;
              const shown = group === s.group;
              return (
                <div key={s.group}>
                  <button
                    type="button"
                    role="menuitem"
                    aria-expanded={shown}
                    onClick={() => setGroup(shown ? null : s.group)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-semibold hover:bg-brand-soft ${shown ? "text-brand" : ""}`}
                  >
                    {s.group}
                    <span aria-hidden className={`text-xs text-muted transition ${shown ? "rotate-180" : ""}`}>▾</span>
                  </button>
                  {shown && <div className="mb-1 ml-3 border-l border-border pl-1">{links}</div>}
                </div>
              );
            })}
          </div>
          <form action={logoutAction} className="shrink-0 border-t border-border pt-1">
            <input type="hidden" name="portal" value="staff" />
            <button role="menuitem" className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50">
              Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

/** Replaces the "shop by room" bar for staff: their own menu, one tap away; groups open as drop-downs. Phones: the items wrap onto two lines. */
export function StaffBar({ items }: { items: StaffLink[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const bar = useRef<HTMLUListElement>(null);
  const here = groupAt(items, pathname);

  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => {
      if (!bar.current?.contains(e.target as Node)) setOpen(null);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", click);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const top = (active: boolean) =>
    `block whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium hover:text-brand md:px-3 md:py-2.5 ${
      active ? "bg-brand-soft text-brand md:bg-transparent md:underline md:decoration-2 md:underline-offset-8" : "text-foreground/80"
    }`;

  return (
    <nav aria-label="Staff menu" className="border-t border-border">
      <ul ref={bar} className="mx-auto flex max-w-6xl flex-wrap items-center gap-1 px-2 py-1.5 md:py-0">
        {sections(items).map((s) => {
          const link = (i: StaffLink, className: string) => (
            <Link key={i.href} href={i.href} onClick={() => setOpen(null)} aria-current={pathname === i.href ? "page" : undefined} className={className}>
              {i.label}
            </Link>
          );
          if (!s.group) return <li key={s.items[0].href}>{link(s.items[0], top(pathname === s.items[0].href))}</li>;
          const shown = open === s.group;
          return (
            <li key={s.group} className="relative">
              <button type="button" aria-expanded={shown} onClick={() => setOpen(shown ? null : s.group)} className={top(here === s.group)}>
                {s.group} <span aria-hidden className={`inline-block text-xs text-muted transition ${shown ? "rotate-180" : ""}`}>▾</span>
              </button>
              {shown && (
                <div className="absolute left-0 top-full z-40 min-w-52 rounded-xl border border-border bg-surface p-2 shadow-lg">
                  {s.items.map((i) => link(i, `block whitespace-nowrap rounded-lg px-3 py-2 text-sm hover:bg-brand-soft ${pathname === i.href ? "font-medium text-brand" : ""}`))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
