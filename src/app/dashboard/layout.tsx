import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireAuthContext } from "@/lib/auth-context";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const ctx = await requireAuthContext();

  return <DashboardShell ctx={ctx}>{children}</DashboardShell>;
}
