import Link from "next/link";
import type { ShopMenu } from "@/lib/shop";

/**
 * "Shop by room" bar under the shop header. Phones: one row of rooms that scrolls sideways.
 * Desktop: hovering (or tabbing to) a room opens its categories.
 */
export function RoomMenu({ menu }: { menu: ShopMenu }) {
  return (
    <nav aria-label="Shop by room" className="border-t border-border">
      <ul className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-2 [scrollbar-width:none] lg:overflow-visible">
        <li className="shrink-0">
          <Link href="/shop" className="block whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-semibold text-brand hover:underline">
            All furniture
          </Link>
        </li>
        {menu.map((r, i) => (
          <li key={r.slug} className="group relative shrink-0">
            <Link
              href={`/shop?room=${r.slug}`}
              className="block whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium text-foreground/80 hover:text-brand group-hover:text-brand"
            >
              {r.name}
              <span aria-hidden className="ml-1 hidden text-xs text-muted lg:inline">▾</span>
            </Link>
            <div
              className={`invisible absolute top-full z-30 hidden w-60 rounded-xl border border-border bg-surface p-2 opacity-0 shadow-lg transition lg:block group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 ${
                i >= menu.length - 2 ? "right-0" : "left-0"
              }`}
            >
              <Link href={`/shop?room=${r.slug}`} className="block rounded-lg px-3 py-2 text-sm font-medium text-brand hover:bg-brand-soft">
                All {r.name.toLowerCase()}
              </Link>
              {r.categories.map((c) => (
                <Link
                  key={c.slug}
                  href={`/shop?category=${c.slug}`}
                  className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm hover:bg-brand-soft"
                >
                  {c.name}
                  <span className="text-xs text-muted">{c.count}</span>
                </Link>
              ))}
            </div>
          </li>
        ))}
        <li className="shrink-0 lg:ml-auto">
          <Link href="/gallery" className="block whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium text-brand hover:underline">
            🖼 Gallery
          </Link>
        </li>
        <li className="shrink-0">
          <Link href="/showrooms" className="block whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium text-brand hover:underline">
            📍 Showrooms
          </Link>
        </li>
      </ul>
    </nav>
  );
}
