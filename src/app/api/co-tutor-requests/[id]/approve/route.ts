import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { sendCoTutorWelcomeEmail } from "@/lib/mailer";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const approveSchema = z.object({
  adminNote: z.string().trim().max(500).optional(),
});

function generateStrongTempPassword(): string {
  const bytes = crypto.randomBytes(6).toString("base64url");
  return `Pf@${bytes}9`;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.tenantId || !ctx.branchId) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (!canManageOperationsAdmin(ctx)) {
    return NextResponse.json(
      { error: "Sem permissão para aprovar solicitações de co-tutor." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const parsed = approveSchema.safeParse(body);
  const adminNote = parsed.success ? parsed.data.adminNote?.trim() || null : null;

  const tempPassword = generateStrongTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  const now = new Date();

  try {
    const result = await prisma.$transaction(async (tx) => {
      const reqRow = await tx.coTutorRequest.findFirst({
        where: {
          id,
          tenantId: ctx.tenantId!,
          branchId: ctx.branchId!,
        },
        include: {
          requestedByTutor: { select: { id: true, name: true } },
          tenant: { select: { name: true, slug: true } },
        },
      });

      if (!reqRow) {
        return { error: "Solicitação não encontrada.", status: 404 as const };
      }

      if (reqRow.status !== "PENDING") {
        return {
          error: "Esta solicitação já foi processada.",
          status: 409 as const,
        };
      }

      const existingUser = await tx.user.findUnique({
        where: { email: reqRow.email },
        select: {
          id: true,
          tenantId: true,
          coTutorProfile: { select: { id: true } },
        },
      });

      if (existingUser && existingUser.tenantId !== ctx.tenantId) {
        return {
          error: "Este e-mail pertence a uma conta de outra creche.",
          status: 409 as const,
        };
      }

      if (existingUser?.coTutorProfile) {
        return {
          error: "Este e-mail já está vinculado a outro co-tutor.",
          status: 409 as const,
        };
      }

      if (reqRow.cpfHash) {
        const dupCpf = await tx.coTutor.findFirst({
          where: {
            tenantId: ctx.tenantId!,
            cpfHash: reqRow.cpfHash,
          },
          select: { id: true },
        });
        if (dupCpf) {
          return {
            error: "Já existe um co-tutor cadastrado com este CPF nesta creche.",
            status: 409 as const,
          };
        }
      }

      let coTutorUserId = existingUser?.id ?? null;
      let createdNewUser = false;

      if (!coTutorUserId) {
        const newUser = await tx.user.create({
          data: {
            tenantId: ctx.tenantId!,
            name: reqRow.fullName,
            email: reqRow.email,
            phone: reqRow.phone,
            passwordHash,
            role: UserRole.TUTOR,
            jobRoles: [],
            allowedBranchIds: [ctx.branchId!],
            mustChangePassword: true,
            isActive: true,
          },
          select: { id: true },
        });
        coTutorUserId = newUser.id;
        createdNewUser = true;
      }

      await tx.coTutor.create({
        data: {
          tenantId: ctx.tenantId!,
          tutorId: reqRow.requestedByTutorId,
          userId: coTutorUserId,
          name: reqRow.fullName,
          email: reqRow.email,
          phone: reqRow.phone,
          relationship: reqRow.relationship || "Autorizado(a)",
          cpfEncrypted: reqRow.cpfEncrypted,
          cpfHash: reqRow.cpfHash,
          cpfMasked: reqRow.cpfMasked,
          cpfConsentAt: reqRow.cpfConsentAt ?? now,
          cpfPurpose: "IDENTIFICACAO_RETIRADA_AUTORIZADA",
        },
      });

      const lockUpdate = await tx.coTutorRequest.updateMany({
        where: { id: reqRow.id, status: "PENDING" },
        data: {
          status: "APPROVED",
          adminNote,
          reviewedByUserId: ctx.userId,
          reviewedAt: now,
          createdCoTutorUserId: coTutorUserId,
        },
      });

      if (lockUpdate.count === 0) {
        throw new Error("CONCURRENT_MODIFICATION");
      }

      await tx.message.create({
        data: {
          tenantId: ctx.tenantId!,
          branchId: ctx.branchId!,
          channel: "TUTOR_DIRECT",
          tutorId: reqRow.requestedByTutorId,
          senderUserId: ctx.userId,
          senderName: ctx.name,
          content: `Sua solicitação de co-tutor para ${reqRow.fullName} foi aprovada! O acesso já foi liberado.`,
          readByStaffAt: now,
          readByTutorAt: null,
        },
      });

      return {
        status: 200 as const,
        reqRow,
        createdNewUser,
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    let emailSent = false;
    if (result.createdNewUser) {
      try {
        const mailRes = await sendCoTutorWelcomeEmail({
          to: result.reqRow.email,
          recipientName: result.reqRow.fullName,
          tenantName: result.reqRow.tenant.name,
          tenantSlug: result.reqRow.tenant.slug,
          tempPassword,
          primaryTutorName: result.reqRow.requestedByTutor.name,
        });
        emailSent = mailRes.sent;
      } catch (mailErr) {
        console.error("Falha ao enviar e-mail de boas-vindas ao co-tutor:", mailErr);
        emailSent = false;
      }
    }

    revalidatePath("/dashboard/pedidos");
    revalidatePath("/dashboard/tutores");
    revalidatePath("/dashboard/checkout");
    revalidatePath("/tutor");

    return NextResponse.json({
      ok: true,
      emailSent,
      oneTimeTempPassword:
        result.createdNewUser && !emailSent ? tempPassword : null,
      message: emailSent
        ? "Co-tutor aprovado e e-mail de boas-vindas enviado."
        : result.createdNewUser
          ? "Co-tutor aprovado! Como o envio de e-mail falhou ou não está configurado, anote a senha temporária exibida."
          : "Co-tutor aprovado e vinculado à conta existente.",
    });
  } catch (err) {
    console.error("Erro ao aprovar solicitação de co-tutor:", err);
    return NextResponse.json(
      { error: "Erro interno ao aprovar solicitação de co-tutor." },
      { status: 500 }
    );
  }
}
