import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

const updateLegalSettingsSchema = z.object({
  legalName: z.string().trim().max(180).optional().nullable(),
  documentNumber: z.string().trim().max(40).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  forumCity: z.string().trim().max(120).optional().nullable(),
  dpoEmail: z
    .string()
    .trim()
    .email("Informe um e-mail LGPD/DPO válido.")
    .max(180)
    .or(z.literal(""))
    .optional()
    .nullable(),
  billingEmail: z
    .string()
    .trim()
    .email("Informe um e-mail financeiro válido.")
    .max(180)
    .or(z.literal(""))
    .optional()
    .nullable(),
  defaultSetupFee: z.coerce.number().min(0).default(0),
  defaultTrialDays: z.coerce.number().int().min(0).max(180).default(14),
  defaultReadjustmentIndex: z.string().trim().max(40).optional().nullable(),
  incidentNoticeHours: z.coerce.number().int().min(1).max(168).default(48),
});

export async function PATCH(request: Request) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = updateLegalSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const d = parsed.data;
  const updated = await prisma.platformBillingSettings.upsert({
    where: { id: "default" },
    update: {
      legalName: d.legalName || null,
      documentNumber: d.documentNumber || null,
      address: d.address || null,
      forumCity: d.forumCity || "São Paulo/SP",
      dpoEmail: d.dpoEmail || null,
      billingEmail: d.billingEmail || null,
      defaultSetupFee: d.defaultSetupFee,
      defaultTrialDays: d.defaultTrialDays,
      defaultReadjustmentIndex: d.defaultReadjustmentIndex || "IPCA",
      incidentNoticeHours: d.incidentNoticeHours,
    },
    create: {
      id: "default",
      companyName: "PetFlow",
      legalName: d.legalName || null,
      documentNumber: d.documentNumber || null,
      address: d.address || null,
      forumCity: d.forumCity || "São Paulo/SP",
      dpoEmail: d.dpoEmail || null,
      billingEmail: d.billingEmail || null,
      defaultSetupFee: d.defaultSetupFee,
      defaultTrialDays: d.defaultTrialDays,
      defaultReadjustmentIndex: d.defaultReadjustmentIndex || "IPCA",
      incidentNoticeHours: d.incidentNoticeHours,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      settings: updated,
      message: "Dados legais e padrões comerciais atualizados.",
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
