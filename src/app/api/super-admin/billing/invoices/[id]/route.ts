import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { formatDateBR } from "@/lib/date";
import { sendSaasInvoiceEmail } from "@/lib/mailer";
import { generatePixBrCode, normalizePixKey } from "@/lib/pix";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const patchInvoiceSchema = z.object({
  action: z.enum([
    "APPROVE_PROOF",
    "REJECT_PROOF",
    "MARK_PAID",
    "CANCEL",
    "SEND_EMAIL",
  ]),
  paymentMethod: z.enum(["PIX", "TRANSFER", "CARD", "OTHER"]).optional(),
  adminNote: z.string().trim().max(500).optional(),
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
  const parsed = patchInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Ação inválida." },
      { status: 400 }
    );
  }

  const invoice = await prisma.saasInvoice.findUnique({
    where: { id },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          users: {
            where: { role: "TENANT_ADMIN", isActive: true },
            select: { name: true, email: true },
            orderBy: { createdAt: "asc" },
            take: 1,
          },
        },
      },
    },
  });

  if (!invoice) {
    return NextResponse.json(
      { error: "Fatura não encontrada." },
      { status: 404 }
    );
  }

  const { action, paymentMethod, adminNote } = parsed.data;
  const now = new Date();

  if (action === "APPROVE_PROOF") {
    await prisma.$transaction([
      prisma.saasInvoice.update({
        where: { id },
        data: {
          status: "PAID",
          paidAt: now,
          paymentMethod: paymentMethod ?? "PIX",
          paymentProofStatus: "APPROVED",
          adminNote: adminNote ?? invoice.adminNote,
        },
      }),
      prisma.tenant.update({
        where: { id: invoice.tenantId },
        data: { billingStatus: "ACTIVE" },
      }),
    ]);
    return NextResponse.json({ ok: true, message: "Comprovante aprovado e fatura quitada." });
  }

  if (action === "REJECT_PROOF") {
    await prisma.saasInvoice.update({
      where: { id },
      data: {
        paymentProofStatus: "REJECTED",
        adminNote: adminNote || "Comprovante recusado. Envie um novo comprovante.",
      },
    });
    return NextResponse.json({ ok: true, message: "Comprovante recusado." });
  }

  if (action === "MARK_PAID") {
    await prisma.$transaction([
      prisma.saasInvoice.update({
        where: { id },
        data: {
          status: "PAID",
          paidAt: now,
          paymentMethod: paymentMethod ?? "PIX",
          adminNote: adminNote ?? invoice.adminNote,
        },
      }),
      prisma.tenant.update({
        where: { id: invoice.tenantId },
        data: { billingStatus: "ACTIVE" },
      }),
    ]);
    return NextResponse.json({ ok: true, message: "Baixa manual registrada." });
  }

  if (action === "CANCEL") {
    await prisma.saasInvoice.update({
      where: { id },
      data: {
        status: "CANCELLED",
        adminNote: adminNote ?? invoice.adminNote,
      },
    });
    return NextResponse.json({ ok: true, message: "Fatura cancelada." });
  }

  // SEND_EMAIL
  const adminUser = invoice.tenant.users[0];
  if (!adminUser?.email) {
    return NextResponse.json(
      { error: "Nenhum administrador ativo com e-mail encontrado para esta creche." },
      { status: 400 }
    );
  }

  const settings = await prisma.platformBillingSettings.findUnique({
    where: { id: "default" },
  });

  const normalizedKey = settings?.pixKey
    ? normalizePixKey(settings.pixKey, settings.pixKeyType)
    : "";

  const pixCode =
    normalizedKey && invoice.amount > 0
      ? generatePixBrCode({
          pixKey: normalizedKey,
          merchantName: settings?.pixRecipientName || settings?.companyName || "PetFlow",
          merchantCity: settings?.pixCity || "SAO PAULO",
          amount: invoice.amount,
          txid: `PFSAAS${invoice.id.slice(-16)}`,
        })
      : null;

  const amountLabel = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(invoice.amount);

  try {
    const mailRes = await sendSaasInvoiceEmail({
      to: adminUser.email,
      recipientName: adminUser.name,
      tenantName: invoice.tenant.name,
      referenceMonth: invoice.referenceMonth,
      description: invoice.description,
      amountLabel,
      dueDateLabel: formatDateBR(invoice.dueDate),
      pixCode,
    });

    if (!mailRes.sent) {
      return NextResponse.json(
        { error: mailRes.error ?? "Não foi possível enviar o e-mail da fatura." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: `Fatura enviada para ${adminUser.email}.`,
    });
  } catch (err) {
    console.error("Erro ao enviar e-mail de fatura SaaS:", err);
    return NextResponse.json(
      { error: "Erro ao disparar e-mail da fatura." },
      { status: 500 }
    );
  }
}
