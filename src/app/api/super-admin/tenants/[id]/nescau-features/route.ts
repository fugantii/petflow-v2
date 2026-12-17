import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { NESCAU_PRESETS, type NescauPresetKey } from "@/lib/nescau-features";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const featuresSchema = z.object({
  preset: z.enum(["DISABLED", "ESSENTIAL", "PRO", "COMPLETE"]).optional(),
  nescauEnabledForTutors: z.boolean().optional(),
  nescauEnabledForStaff: z.boolean().optional(),
  nescauBasicFaqEnabled: z.boolean().optional(),
  nescauOperationsEnabled: z.boolean().optional(),
  nescauFinancialEnabled: z.boolean().optional(),
  nescauProactiveEnabled: z.boolean().optional(),
  nescauMarketRadarEnabled: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (!ctx.isSuperAdmin && ctx.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = featuresSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const presetFlags = d.preset
    ? NESCAU_PRESETS[d.preset as NescauPresetKey].flags
    : null;

  const updateData = {
    ...(presetFlags ?? {}),
    ...(d.nescauEnabledForTutors !== undefined
      ? { nescauEnabledForTutors: d.nescauEnabledForTutors }
      : {}),
    ...(d.nescauEnabledForStaff !== undefined
      ? { nescauEnabledForStaff: d.nescauEnabledForStaff }
      : {}),
    ...(d.nescauBasicFaqEnabled !== undefined
      ? { nescauBasicFaqEnabled: d.nescauBasicFaqEnabled }
      : {}),
    ...(d.nescauOperationsEnabled !== undefined
      ? { nescauOperationsEnabled: d.nescauOperationsEnabled }
      : {}),
    ...(d.nescauFinancialEnabled !== undefined
      ? { nescauFinancialEnabled: d.nescauFinancialEnabled }
      : {}),
    ...(d.nescauProactiveEnabled !== undefined
      ? { nescauProactiveEnabled: d.nescauProactiveEnabled }
      : {}),
    ...(d.nescauMarketRadarEnabled !== undefined
      ? { nescauMarketRadarEnabled: d.nescauMarketRadarEnabled }
      : {}),
  };

  const tenant = await prisma.tenant.update({
    where: { id },
    data: updateData,
    select: {
      id: true,
      nescauEnabledForTutors: true,
      nescauEnabledForStaff: true,
      nescauPausedForTutorsByTenant: true,
      nescauBasicFaqEnabled: true,
      nescauOperationsEnabled: true,
      nescauFinancialEnabled: true,
      nescauProactiveEnabled: true,
      nescauMarketRadarEnabled: true,
    },
  });

  return NextResponse.json({ tenant });
}
