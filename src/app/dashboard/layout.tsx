import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MustChangePasswordBanner } from "@/components/auth/must-change-password-banner";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { LgpdFirstAccessModal } from "@/components/legal/lgpd-first-access-modal";
import {
  requireAuthContext,
  resolveAuthContextOrNull,
} from "@/lib/auth-context";
import {
  getLegalTermDocument,
  STAFF_TERM_VERSION,
} from "@/lib/legal-templates";
import { prisma } from "@/lib/prisma";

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

  const requiresStaffLgpd =
    !(ctx.isSuperAdmin && ctx.isSupportMode) &&
    (!ctx.lgpdAcceptedAt || ctx.lgpdTermVersion !== STAFF_TERM_VERSION);

  let staffTermDoc: ReturnType<typeof getLegalTermDocument> | null = null;
  if (requiresStaffLgpd) {
    const settings = await prisma.platformBillingSettings.findUnique({
      where: { id: "default" },
      select: { dpoEmail: true, billingEmail: true },
    });
    staffTermDoc = getLegalTermDocument("STAFF", {
      tenantName: ctx.tenant?.name ?? null,
      dpoEmail: settings?.dpoEmail ?? settings?.billingEmail ?? null,
    });
  }

  return (
    <>
      <MustChangePasswordBanner
        mustChangePassword={ctx.mustChangePassword && !(ctx.isSuperAdmin && ctx.isSupportMode)}
        userEmail={ctx.email}
        userName={ctx.name}
      />
      <DashboardShell ctx={ctx}>{children}</DashboardShell>
      {requiresStaffLgpd && staffTermDoc ? (
        <LgpdFirstAccessModal
          open={true}
          profileType="STAFF"
          termVersion={staffTermDoc.version}
          title={staffTermDoc.title}
          termHtml={staffTermDoc.html}
          tenantName={ctx.tenant?.name ?? "PetFlow"}
        />
      ) : null}
    </>
  );
}
