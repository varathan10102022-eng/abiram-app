import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { variantLabel } from "@/lib/variants";
import { toNumber } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ChallanForm, type StockOption } from "./challan-form";

export const metadata: Metadata = { title: "New delivery challan" };

export default async function NewChallanPage({ searchParams }: PageProps<"/seller/transfers/new">) {
  const user = await requireRole("SELLER");
  const { variant } = await searchParams;
  if (!user.branchId) {
    return <p className="text-sm text-red-700">Your account has no branch assigned. Ask the master admin.</p>;
  }

  const [branches, stock] = await Promise.all([
    db.branch.findMany({ where: { id: { not: user.branchId }, opened: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.stock.findMany({
      where: { branchId: user.branchId, quantity: { gt: 0 }, product: { status: "PUBLISHED" } },
      include: {
        variant: { include: { images: { where: { kind: "CATALOG", angle: "FRONT" }, take: 1 } } },
        product: { include: { images: { where: { isPrimary: true }, take: 1 } } },
      },
      orderBy: [{ product: { name: "asc" } }, { variant: { sortOrder: "asc" } }],
    }),
  ]);

  const options: StockOption[] = stock.map((s) => ({
    variantId: s.variantId,
    sku: s.variant.sku,
    name: s.product.name,
    colorName: variantLabel(s.variant),
    colorHex: s.variant.colorHex,
    available: s.quantity,
    sellingPrice: toNumber(s.variant.sellingPrice ?? s.product.sellingPrice),
    imageUrl: s.variant.images[0]?.url ?? s.product.images[0]?.url ?? null,
  }));

  return (
    <>
      <PageHeader
        title="New delivery challan"
        subtitle={`Send stock from ${user.branchName} to another branch. Items leave your stock now and reach theirs when they mark it received.`}
        actions={<Link href="/seller/transfers" className="text-sm text-brand hover:underline">← Transfers</Link>}
      />
      <ChallanForm
        fromBranch={user.branchName ?? "Your branch"}
        branches={branches}
        stock={options}
        preselect={typeof variant === "string" ? variant : null}
      />
    </>
  );
}
