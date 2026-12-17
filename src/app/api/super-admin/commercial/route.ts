import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import {
  generateCommercialProposalHtml,
  generateSaasContractHtml,
} from "@/lib/legal-templates";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

const createCommercialDocSchema = z.object({
  tenantId: z.string().trim().optional().nullable(),
  sourceProposalId: z.string().trim().optional().nullable(),
  type: z.enum(["PROPOSAL", "SAAS_CONTRACT"]),
  title: z.string().trim().min(3, "Informe o título do documento.").max(180),
  recipientCompanyName: z
    .string()
    .trim()
    .min(2, "Informe o nome da creche/empresa.")
    .max(180),
  recipientCnpj: z.string().trim().max(30).optional().nullable(),
  recipientContactName: z
    .string()
    .trim()
    .min(2, "Informe o nome do contato responsável.")
    .max(140),
  recipientEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Informe um e-mail válido."),
  recipientPhone: z.string().trim().max(40).optional().nullable(),
  planName: z.string().trim().min(2, "Informe o plano.").max(80),
  monthlyFee: z.coerce.number().min(0, "Mensalidade inválida."),
  setupFee: z.coerce.number().min(0).default(0),
  trialDays: z.coerce.number().int().min(0).max(180).default(14),
  billingDueDay: z.coerce.number().int().min(1).max(28).default(10),
  includedModulesJson: z.record(z.string(), z.boolean()).default({}),
  customNotes: z.string().trim().max(4000).optional().nullable(),
  expiresInDays: z.coerce.number().int().min(1).max(180).optional().nullable(),
});

export async function GET() {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const [settings, tenants, documents] = await Promise.all([
    prisma.platformBillingSettings.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default", companyName: "PetFlow" },
    }),
    prisma.tenant.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        plan: true,
        planName: true,
        monthlyFee: true,
        billingDueDay: true,
        nescauBasicFaqEnabled: true,
        nescauOperationsEnabled: true,
        nescauFinancialEnabled: true,
        nescauProactiveEnabled: true,
        nescauMarketRadarEnabled: true,
      },
    }),
    // Nunca retornar contentHtml pesado em listagens findMany
    prisma.saasCommercialDocument.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        tenantId: true,
        type: true,
        status: true,
        version: true,
        title: true,
        recipientCompanyName: true,
        recipientCnpj: true,
        recipientContactName: true,
        recipientEmail: true,
        recipientPhone: true,
        planName: true,
        monthlyFee: true,
        setupFee: true,
        trialDays: true,
        billingDueDay: true,
        includedModulesJson: true,
        customNotes: true,
        contentSha256: true,
        expiresAt: true,
        sentAt: true,
        viewedAt: true,
        acceptedAt: true,
        acceptedByName: true,
        acceptedByRole: true,
        acceptedByEmail: true,
        acceptedByDocumentMasked: true,
        createdAt: true,
        updatedAt: true,
        tenant: { select: { name: true, slug: true } },
      },
    }),
  ]);

  return NextResponse.json(
    {
      settings,
      tenants,
      documents: documents.map((d) => ({
        ...d,
        expiresAt: d.expiresAt ? d.expiresAt.toISOString() : null,
        sentAt: d.sentAt ? d.sentAt.toISOString() : null,
        viewedAt: d.viewedAt ? d.viewedAt.toISOString() : null,
        acceptedAt: d.acceptedAt ? d.acceptedAt.toISOString() : null,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      })),
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = createCommercialDocSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const data = parsed.data;
  const settings = await prisma.platformBillingSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default", companyName: "PetFlow" },
  });

  const resolvedTenantId: string | null = data.tenantId || null;
  if (resolvedTenantId) {
    const exists = await prisma.tenant.findUnique({
      where: { id: resolvedTenantId },
      select: { id: true },
    });
    if (!exists) {
      return NextResponse.json(
        { error: "Creche selecionada não encontrada." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
  }

  const expiresAt =
    data.expiresInDays && data.expiresInDays > 0
      ? new Date(Date.now() + data.expiresInDays * 24 * 60 * 60 * 1000)
      : data.type === "PROPOSAL"
        ? new Date(Date.now() + 15 * 24 * 60 * 60 * 1000)
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const builderInput = {
    type: data.type,
    version: "1.0",
    title: data.title,
    recipientCompanyName: data.recipientCompanyName,
    recipientCnpj: data.recipientCnpj || null,
    recipientContactName: data.recipientContactName,
    recipientEmail: data.recipientEmail,
    recipientPhone: data.recipientPhone || null,
    planName: data.planName,
    monthlyFee: data.monthlyFee,
    setupFee: data.setupFee,
    trialDays: data.trialDays,
    billingDueDay: data.billingDueDay,
    includedModulesJson: data.includedModulesJson,
    customNotes: data.customNotes || null,
    expiresAt,
  };

  const built =
    data.type === "SAAS_CONTRACT"
      ? generateSaasContractHtml(builderInput, settings)
      : generateCommercialProposalHtml(builderInput, settings);

  const created = await prisma.saasCommercialDocument.create({
    data: {
      tenantId: resolvedTenantId,
      type: data.type,
      status: "DRAFT",
      version: "1.0",
      title: data.title,
      recipientCompanyName: data.recipientCompanyName,
      recipientCnpj: data.recipientCnpj || null,
      recipientContactName: data.recipientContactName,
      recipientEmail: data.recipientEmail,
      recipientPhone: data.recipientPhone || null,
      planName: data.planName,
      monthlyFee: data.monthlyFee,
      setupFee: data.setupFee,
      trialDays: data.trialDays,
      billingDueDay: data.billingDueDay,
      includedModulesJson: data.includedModulesJson,
      customNotes: data.customNotes || null,
      contentHtml: built.html,
      contentSha256: built.sha256,
      expiresAt,
      createdByUserId: ctx.userId,
    },
    select: {
      id: true,
      type: true,
      status: true,
      title: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      document: {
        ...created,
        createdAt: created.createdAt.toISOString(),
      },
      message: "Documento comercial gerado com sucesso.",
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
