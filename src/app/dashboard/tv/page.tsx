import { redirect } from "next/navigation";
import { TvModeClient } from "@/components/tv/tv-mode-client";
import { requireAuthContext } from "@/lib/auth-context";
import { getTvStatusData } from "@/lib/tv-data";

export const dynamic = "force-dynamic";

export default async function TvModePage() {
  const ctx = await requireAuthContext();

  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }

  if (!ctx.tenantId || !ctx.branchId) {
    return (
      <div className="min-h-screen bg-[#FAF6F0] p-8 text-[#3E2723]">
        <div className="mx-auto max-w-lg rounded-2xl border border-[#E6D9C8] bg-white p-6">
          <p className="text-sm text-[#6D4C41]">
            Selecione uma filial ativa para abrir o Modo TV do Pátio.
          </p>
        </div>
      </div>
    );
  }

  const data = await getTvStatusData(ctx.tenantId, ctx.branchId);
  if (!data) {
    redirect("/dashboard");
  }

  return <TvModeClient initialData={data} />;
}
