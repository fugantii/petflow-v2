import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import {
  requireAuthContext,
  resolveAuthContextOrNull,
} from "@/lib/auth-context";

export async function generateMetadata(): Promise<Metadata> {
  const ctx = await resolveAuthContextOrNull();
  if (ctx?.tenant?.slug) {
    return {
      manifest: `/api/manifest/${ctx.tenant.slug}`,
      appleWebApp: {
        capable: true,
        title: ctx.tenant.name,
        statusBarStyle: "default",
      },
    };
  }
  return {
    manifest: "/api/manifest",
  };
}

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
