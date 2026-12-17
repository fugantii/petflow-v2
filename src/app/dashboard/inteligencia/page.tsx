import { redirect } from "next/navigation";
import { InteligenciaClient } from "@/components/dashboard/inteligencia-client";
import { getBranchIntelligenceData } from "@/lib/analytics";
import { requireScopedAuthContext } from "@/lib/auth-context";
import {
  getTenantNescauFlags,
  resolveNescauAccess,
} from "@/lib/nescau-features";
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
  const [data, nescauFlags] = await Promise.all([
    getBranchIntelligenceData({
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      includeFinancial,
    }),
    getTenantNescauFlags(ctx.tenantId),
  ]);

  if (!data) {
    redirect("/dashboard");
  }

  const nescauAccess = resolveNescauAccess(nescauFlags, ctx);

  return (
    <InteligenciaClient
      initialData={data}
      tenantName={ctx.tenant?.name ?? "PetFlow"}
      canViewProactiveCenter={nescauAccess.canUseProactive}
      canUseExecutiveAnalysis={nescauAccess.canUseFinancial}
      canUseMarketRadar={nescauAccess.canUseMarketRadar}
    />
  );
}
