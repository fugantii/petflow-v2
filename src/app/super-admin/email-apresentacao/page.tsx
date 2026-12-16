import { PresentationEmailClient } from "@/components/super-admin/presentation-email-client";
import { requireSuperAdminContext } from "@/lib/auth-context";
import { getAppBaseUrl, getMailProviderInfo } from "@/lib/mailer";

export const dynamic = "force-dynamic";

export default async function SuperAdminEmailApresentacaoPage() {
  await requireSuperAdminContext();
  const appBaseUrl = getAppBaseUrl();
  const mailProviderInfo = getMailProviderInfo();

  return (
    <PresentationEmailClient
      appBaseUrl={appBaseUrl}
      mailProviderInfo={mailProviderInfo}
    />
  );
}
