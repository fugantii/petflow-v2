import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const settingsSchema = z.object({
  companyName: z.string().trim().min(2).max(120).default("PetFlow"),
  pixKey: z.string().trim().max(140).nullable().optional(),
  pixKeyType: z
    .enum(["CNPJ", "CPF", "EMAIL", "PHONE", "RANDOM"])
    .nullable()
    .optional(),
  pixRecipientName: z.string().trim().max(120).nullable().optional(),
  pixCity: z.string().trim().max(60).nullable().optional(),
  defaultDueDay: z.coerce.number().int().min(1).max(28).default(10),
  billingEmail: z.string().trim().email().nullable().optional().or(z.literal("")),
  notes: z.string().trim().max(1000).nullable().optional(),
});

async function requireSuperAdminApi() {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx) {
    return {
      error: NextResponse.json({ error: "Não autenticado." }, { status: 401 }),
    };
  }
  if (!ctx.isSuperAdmin && ctx.role !== "SUPER_ADMIN") {
    return {
      error: NextResponse.json(
        { error: "Acesso restrito ao Super-Admin." },
        { status: 403 }
      ),
    };
  }
  return { ctx };
}

export async function GET() {
  const auth = await requireSuperAdminApi();
  if ("error" in auth) return auth.error;

  const settings = await prisma.platformBillingSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      companyName: "PetFlow",
      pixCity: "SAO PAULO",
      defaultDueDay: 10,
    },
  });

  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  const auth = await requireSuperAdminApi();
  if ("error" in auth) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const settings = await prisma.platformBillingSettings.upsert({
    where: { id: "default" },
    update: {
      companyName: d.companyName,
      pixKey: d.pixKey?.trim() || null,
      pixKeyType: d.pixKeyType || null,
      pixRecipientName: d.pixRecipientName?.trim() || null,
      pixCity: d.pixCity?.trim() || "SAO PAULO",
      defaultDueDay: d.defaultDueDay,
      billingEmail: d.billingEmail?.trim() || null,
      notes: d.notes?.trim() || null,
    },
    create: {
      id: "default",
      companyName: d.companyName,
      pixKey: d.pixKey?.trim() || null,
      pixKeyType: d.pixKeyType || null,
      pixRecipientName: d.pixRecipientName?.trim() || null,
      pixCity: d.pixCity?.trim() || "SAO PAULO",
      defaultDueDay: d.defaultDueDay,
      billingEmail: d.billingEmail?.trim() || null,
      notes: d.notes?.trim() || null,
    },
  });

  return NextResponse.json({ settings });
}
