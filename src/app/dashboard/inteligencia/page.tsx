import { redirect } from "next/navigation";
import { InteligenciaClient } from "@/components/dashboard/inteligencia-client";
import { getBranchIntelligenceData } from "@/lib/analytics";
import { requireScopedAuthContext } from "@/lib/auth-context";
import {
  canManageFinancialAndHR,
  canManageOperationsAdmin,
} from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function InteligenciaPage() {
  const ctx = await requireScopedAuthContext();

  if (ctx.role === "TUTOR" && !ctx.isSuperAdmin) {
    redirect("/tutor");
  }

  if (!canManageOperationsAdmin(ctx)) {
    redirect("/dashboard/presenca");
  }

  const includeFinancial = canManageFinancialAndHR(ctx);
  const data = await getBranchIntelligenceData({
    tenantId: ctx.tenantId,
    branchId: ctx.branchId,
    includeFinancial,
  });

  if (!data) {
    redirect("/dashboard");
  }

  return (
    <InteligenciaClient
      initialData={data}
      tenantName={ctx.tenant?.name ?? "PetFlow"}
      canViewProactiveCenter={includeFinancial}
    />
  );
}
