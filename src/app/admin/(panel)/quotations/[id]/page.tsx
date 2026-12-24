import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getProforma } from "@/lib/proforma";
import { ProformaDocument } from "@/components/proforma-document";

export const metadata: Metadata = { title: "Quotation" };

export default async function AdminProformaPage({ params }: PageProps<"/admin/quotations/[id]">) {
  await requireRole("MASTER_ADMIN");
  const pi = await getProforma((await params).id);
  if (!pi) notFound();
  return (
    <>
      <div className="mb-3 print:hidden">
        <Link href="/admin/billing" className="text-sm text-brand hover:underline">← Billing</Link>
      </div>
      <ProformaDocument pi={pi} canEdit base="/admin" />
    </>
  );
}
