import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getShowrooms } from "@/lib/shop";
import { db } from "@/lib/db";
import { invoiceCodeOf } from "@/lib/doc-numbers";
import { PageHeader } from "@/components/ui";
import { ShowroomForm } from "./showroom-form";

export const metadata: Metadata = { title: "Showrooms" };

export default async function AdminShowroomsPage() {
  await requireRole("MASTER_ADMIN");
  const [showrooms, settings] = await Promise.all([
    getShowrooms({ withUnopened: true }),
    db.branch.findMany({ select: { id: true, name: true, latitude: true, longitude: true, attendanceRadius: true, workStart: true, invoiceCode: true } }),
  ]);
  const attendance = new Map(settings.map((b) => [b.id, b]));
  return (
    <>
      <PageHeader
        title="Showrooms"
        subtitle={
          <>
            Address, phone, opening hours and map link shown on the{" "}
            <Link href="/showrooms" target="_blank" className="text-brand hover:underline">website showrooms page</Link>.
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {showrooms.map((s) => (
          <ShowroomForm
            key={s.id}
            showroom={s}
            invoiceCode={invoiceCodeOf(attendance.get(s.id) ?? { invoiceCode: null, name: s.name })}
            attendance={attendance.get(s.id) ?? { latitude: null, longitude: null, attendanceRadius: 150, workStart: null }}
          />
        ))}
      </div>
    </>
  );
}
