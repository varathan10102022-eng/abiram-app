import { DashboardShell } from "@/components/dashboard-shell";

// Every dashboard page reads the login session, so it renders per request.
export const instant = false;

export default function Layout({ children }: LayoutProps<"/account">) {
  return <DashboardShell area="account">{children}</DashboardShell>;
}
