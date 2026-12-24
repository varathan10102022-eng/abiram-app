import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { AttendanceView } from "@/components/attendance-view";

export const metadata: Metadata = { title: "Attendance" };

export default async function AccountantAttendancePage() {
  const user = await requireRole("ACCOUNTANT");
  return <AttendanceView user={user} />;
}
