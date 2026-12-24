import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { PROMPT_TO, attendanceReminder } from "@/lib/attendance";
import { AttendancePrompt } from "./attendance-prompt";

const to12h = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};

/** Shows the morning attendance pop-up to staff who haven't marked present yet (render inside Suspense). */
export async function AttendancePromptGate() {
  await connection();
  const user = await getCurrentUser();
  if (!user) return null;
  const due = await attendanceReminder(user);
  return due ? <AttendancePrompt date={due.date} name={user.name} branchName={due.branchName} until={to12h(PROMPT_TO)} /> : null;
}
