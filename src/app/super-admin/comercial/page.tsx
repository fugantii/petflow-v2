import { SaasCommercialClient } from "@/components/super-admin/saas-commercial-client";
import { requireSuperAdminContext } from "@/lib/auth-context";

export const dynamic = "force-dynamic";

export default async function SuperAdminComercialPage() {
  const ctx = await requireSuperAdminContext();

  return <SaasCommercialClient userName={ctx.name} />;
}
