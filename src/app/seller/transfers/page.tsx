import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { countIncomingInTransit, listChallans } from "@/lib/challans";
import { ChallanList } from "@/components/challan-list";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Transfers" };

const TABS = [
  { key: "all", label: "All" },
  { key: "in", label: "Incoming" },
  { key: "out", label: "Outgoing" },
] as const;

export default async function SellerTransfersPage({ searchParams }: PageProps<"/seller/transfers">) {
  const user = await requireRole("SELLER");
  if (!user.branchId) return <p className="text-sm text-red-700">Your account has no branch assigned.</p>;
  const { tab: tabParam } = await searchParams;
  const tab = TABS.find((t) => t.key === tabParam)?.key ?? "all";

  const [rows, waiting] = await Promise.all([listChallans(user.branchId, tab), countIncomingInTransit(user.branchId)]);

  return (
    <>
      <PageHeader
        title="Transfers & delivery challans"
        subtitle={`Stock moving between ${user.branchName} and other branches.`}
        actions={
          <Link href="/seller/transfers/new" className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
            🚚 New delivery challan
          </Link>
        }
      />
      {waiting > 0 && (
        <p className="mb-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          {waiting} delivery{waiting === 1 ? " is" : "ies are"} on the way to your branch. Open it and press{" "}
          <strong>Mark received</strong> when the vehicle arrives — the items are added to your stock then.
        </p>
      )}
      <nav className="mb-4 flex gap-1 border-b border-border" aria-label="Direction">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "all" ? "/seller/transfers" : `/seller/transfers?tab=${t.key}`}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              t.key === tab ? "border-brand font-medium text-brand" : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <ChallanList rows={rows} basePath="/seller/transfers" ownBranchId={user.branchId} />
    </>
  );
}
