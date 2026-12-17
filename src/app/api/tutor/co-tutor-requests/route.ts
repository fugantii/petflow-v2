import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { encryptCpf, hashCpf } from "@/lib/cpf-crypto";
import { isValidCpf, maskCpfLgpd, normalizeCpf } from "@/lib/cpf-format";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const createRequestSchema = z.object({
  fullName: z.string().trim().min(2, "Informe o nome completo do co-tutor."),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  phone: z.string().trim().min(8, "Informe o telefone / WhatsApp."),
  relationship: z.string().trim().min(2, "Informe o parentesco / vínculo.").max(60),
  dogIds: z.array(z.string().min(1)).min(1, "Selecione pelo menos um cão."),
  cpf: z.string().trim().min(11, "Informe o CPF completo."),
  thirdPartyAuthConfirmed: z.boolean().refine((v) => v === true, {
    message:
      "Confirme a autorização de terceiros (LGPD) antes de enviar a solicitação.",
  }),
  tutorNote: z.string().trim().max(500).optional(),
});

export async function POST(request: Request) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.tenantId) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const canAccessTutorPortal =
    ctx.role === "TUTOR" ||
    ctx.isAlsoTutor ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!canAccessTutorPortal) {
    return NextResponse.json(
      { error: "Sem permissão para solicitar cadastro de co-tutor." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const cpfDigits = normalizeCpf(d.cpf);
  if (!isValidCpf(cpfDigits)) {
    return NextResponse.json(
      { error: "CPF inválido. Verifique os 11 dígitos informados." },
      { status: 400 }
    );
  }

  // Resolve tutor titular exclusivamente a partir da sessão (proteção IDOR)
  const tutor = await prisma.tutor.findFirst({
    where: {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
    },
    select: {
      id: true,
      branchId: true,
      name: true,
      dogLinks: {
        where: { dog: { isActive: true } },
        select: { dogId: true },
      },
    },
  });

  if (!tutor) {
    return NextResponse.json(
      { error: "Apenas o tutor titular pode solicitar novos co-tutores." },
      { status: 403 }
    );
  }

  const allowedDogIds = new Set(tutor.dogLinks.map((l) => l.dogId));
  const uniqueDogIds = Array.from(new Set(d.dogIds));
  if (uniqueDogIds.some((id) => !allowedDogIds.has(id))) {
    return NextResponse.json(
      { error: "Um ou mais cães selecionados não pertencem ao seu cadastro." },
      { status: 403 }
    );
  }

  // Anti-spam: máximo 3 pedidos PENDING simultâneos
  const pendingCount = await prisma.coTutorRequest.count({
    where: {
      tenantId: ctx.tenantId,
      requestedByTutorId: tutor.id,
      status: "PENDING",
    },
  });
  if (pendingCount >= 3) {
    return NextResponse.json(
      {
        error:
          "Você já possui 3 solicitações de co-tutor aguardando aprovação. Aguarde a análise da creche.",
      },
      { status: 429 }
    );
  }

  const cpfHashValue = hashCpf(cpfDigits, ctx.tenantId);

  // Checa duplicidade por e-mail ou cpfHash no mesmo tenant
  const [dupCoTutorEmail, dupCoTutorCpf, dupReq] = await Promise.all([
    prisma.coTutor.findFirst({
      where: {
        tenantId: ctx.tenantId,
        email: { equals: d.email, mode: "insensitive" },
      },
      select: { id: true },
    }),
    prisma.coTutor.findFirst({
      where: {
        tenantId: ctx.tenantId,
        cpfHash: cpfHashValue,
      },
      select: { id: true },
    }),
    prisma.coTutorRequest.findFirst({
      where: {
        tenantId: ctx.tenantId,
        status: "PENDING",
        OR: [
          { email: { equals: d.email, mode: "insensitive" } },
          { cpfHash: cpfHashValue },
        ],
      },
      select: { id: true },
    }),
  ]);

  if (dupCoTutorEmail || dupCoTutorCpf || dupReq) {
    return NextResponse.json(
      {
        error:
          "Já existe um co-tutor ativo ou uma solicitação pendente com este e-mail ou CPF nesta creche.",
      },
      { status: 409 }
    );
  }

  const now = new Date();
  const created = await prisma.coTutorRequest.create({
    data: {
      tenantId: ctx.tenantId,
      branchId: tutor.branchId,
      requestedByTutorId: tutor.id,
      requestedByUserId: ctx.userId,
      dogIdsJson: uniqueDogIds,
      fullName: d.fullName,
      email: d.email,
      phone: d.phone,
      relationship: d.relationship,
      cpfEncrypted: encryptCpf(cpfDigits),
      cpfHash: cpfHashValue,
      cpfMasked: maskCpfLgpd(cpfDigits),
      cpfConsentAt: now,
      thirdPartyAuthConfirmed: true,
      tutorNote: d.tutorNote?.trim() || null,
      status: "PENDING",
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      relationship: true,
      cpfMasked: true,
      status: true,
      createdAt: true,
    },
  });

  // Notifica a equipe no TUTOR_DIRECT
  await prisma.message.create({
    data: {
      tenantId: ctx.tenantId,
      branchId: tutor.branchId,
      channel: "TUTOR_DIRECT",
      tutorId: tutor.id,
      senderUserId: ctx.userId,
      senderName: ctx.name,
      content: `Solicitei o cadastro de um novo co-tutor (${d.fullName} • ${d.relationship}) para análise na Central de Pedidos.`,
      readByStaffAt: null,
      readByTutorAt: now,
    },
  });

  revalidatePath("/tutor");
  revalidatePath("/dashboard/pedidos");

  return NextResponse.json({ request: created }, { status: 201 });
}
