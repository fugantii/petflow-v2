import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const toggleSchema = z.object({
  showNescauForTutors: z.boolean(),
});

export async function PATCH(request: Request) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.tenantId) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const isAllowed =
    ctx.role === "TENANT_ADMIN" ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!isAllowed) {
    return NextResponse.json(
      { error: "Apenas o Administrador da creche pode alterar esta opção." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = toggleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: ctx.tenantId },
    select: { id: true, nescauEnabledForTutors: true },
  });

  if (!tenant) {
    return NextResponse.json(
      { error: "Creche não encontrada." },
      { status: 404 }
    );
  }

  if (!tenant.nescauEnabledForTutors) {
    return NextResponse.json(
      { error: "A nescAU para tutores não está liberada no seu plano atual." },
      { status: 403 }
    );
  }

  const paused = !parsed.data.showNescauForTutors;
  await prisma.tenant.update({
    where: { id: ctx.tenantId },
    data: { nescauPausedForTutorsByTenant: paused },
  });

  revalidatePath("/dashboard/configuracoes");
  revalidatePath("/tutor");

  return NextResponse.json({
    ok: true,
    nescauPausedForTutorsByTenant: paused,
  });
}
