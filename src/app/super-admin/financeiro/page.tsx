import { SaasFinanceClient } from "@/components/super-admin/saas-finance-client";
import { requireSuperAdminContext } from "@/lib/auth-context";
import { getSaoPauloCurrentMonthString } from "@/lib/pricing";

export const dynamic = "force-dynamic";

export default async function SuperAdminFinanceiroPage() {
  const ctx = await requireSuperAdminContext();
  const initialMonth = getSaoPauloCurrentMonthString();

  return (
    <SaasFinanceClient
      userName={ctx.name}
      initialMonth={initialMonth}
    />
  );
}
