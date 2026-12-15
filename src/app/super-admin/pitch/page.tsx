import { SuperAdminPitchClient } from "@/components/super-admin/pitch-client";
import { requireSuperAdminContext } from "@/lib/auth-context";

export const dynamic = "force-dynamic";

export default async function SuperAdminPitchPage() {
  await requireSuperAdminContext();
  return <SuperAdminPitchClient />;
}
