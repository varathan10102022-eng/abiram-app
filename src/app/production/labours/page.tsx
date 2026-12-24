import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { LabourList } from "./labour-list";

export const metadata: Metadata = { title: "Labours" };

/** The production supervisor keeps the contract labourers here: name, phone, weekly allowance and piece rate. */
export default async function LaboursPage() {
  await requireRole("PRODUCTION", "MASTER_ADMIN");

  return (
    <>
      <h1 className="text-2xl font-semibold">Labours</h1>
      <p className="mb-4 text-sm text-muted">Contract labourers. Their weekly allowance shows on the accountant&apos;s Allowance page every week; the accountant can view this list but not change it.</p>

      <LabourList />
    </>
  );
}
