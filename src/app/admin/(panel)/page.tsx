import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { parseMoneyPeriod } from "@/lib/money-summary";
import { countWaiting } from "@/lib/upload-report";
import { MoneyCards } from "@/components/money-cards";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverview({ searchParams }: PageProps<"/admin">) {
  await connection();
  await requireRole("MASTER_ADMIN");
  const money = parseMoneyPeriod(await searchParams);
  const waiting = await countWaiting();

  return (
    <>
      <h1 className="sr-only">Overview</h1>
      <Link
        href="/admin/uploads?show=waiting"
        className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
          waiting > 0 ? "border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-400" : "border-border bg-surface hover:border-brand"
        }`}
      >
        <span className="min-w-0 text-sm">
          <span className="block font-medium">Pending review</span>
          <span className="block text-xs">{waiting > 0 ? "Products waiting for the catalog admin" : "Nothing is waiting for the catalog admin"}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-2xl font-semibold tabular-nums">{waiting}</span>
          <span aria-hidden>→</span>
        </span>
      </Link>
      <MoneyCards {...money} />
    </>
  );
}
