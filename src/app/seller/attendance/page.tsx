import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { AttendanceView } from "@/components/attendance-view";

export const metadata: Metadata = { title: "Attendance" };

export default async function SellerAttendancePage() {
  const user = await requireRole("SELLER");
  return <AttendanceView user={user} />;
}
