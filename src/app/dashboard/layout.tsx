import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireAuthContext } from "@/lib/auth-context";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const ctx = await requireAuthContext();

  if (ctx.isSuperAdmin && !ctx.isSupportMode) {
    redirect("/super-admin");
  }

  if (ctx.role === "TUTOR" && !ctx.isSuperAdmin) {
    redirect("/tutor");
  }

  return <DashboardShell ctx={ctx}>{children}</DashboardShell>;
}
