import type { Metadata } from "next";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { parseMoneyPeriod } from "@/lib/money-summary";
import { MoneyCards } from "@/components/money-cards";

export const metadata: Metadata = { title: "Overview" };

/** Accountant home: the same business overview the owner sees — money in and out, then each showroom. */
export default async function AccountsOverviewPage({ searchParams }: PageProps<"/accounts/overview">) {
  await connection();
  await requireRole("ACCOUNTANT", "MASTER_ADMIN");
  const money = parseMoneyPeriod(await searchParams);
  return (
    <>
      <h1 className="sr-only">Overview</h1>
      <MoneyCards {...money} base="/accounts/overview" />
    </>
  );
}
