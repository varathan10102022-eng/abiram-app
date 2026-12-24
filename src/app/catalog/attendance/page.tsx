import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { AttendanceView } from "@/components/attendance-view";

export const metadata: Metadata = { title: "Attendance" };

export default async function CatalogAttendancePage() {
  const user = await requireRole("CATALOG_ADMIN");
  return <AttendanceView user={user} />;
}
