import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireTenantAdminTargetUser } from "@/lib/admin-user-guard";
import { getAppBaseUrl, sendPasswordResetEmail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const ipLimit = checkRateLimit({
      key: `admin:send-reset:ip:${ip}`,
      limit: 20,
      windowMs: 60_000,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Muitas solicitações em sequência. Aguarde alguns segundos." },
        {
          status: 429,
          headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
        }
      );
    }

    const { userId } = await context.params;
    const guard = await requireTenantAdminTargetUser(userId);
    if (!guard.ok) {
      return guard.response;
    }

    const { ctx, targetUser } = guard.data;
    const actorLimit = checkRateLimit({
      key: `admin:send-reset:user:${ctx.userId}`,
      limit: 15,
      windowMs: 60_000,
    });
    if (!actorLimit.allowed) {
      return NextResponse.json(
        { error: "Limite de envios de redefinição por minuto atingido." },
        {
          status: 429,
          headers: { "Retry-After": String(actorLimit.retryAfterSeconds) },
        }
      );
    }

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: {
          userId: targetUser.id,
          usedAt: null,
        },
        data: {
          usedAt: now,
        },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: targetUser.id,
          token,
          expiresAt,
        },
      });
    });

    const resetUrl = `${getAppBaseUrl()}/redefinir-senha?token=${token}`;
    const mailResult = await sendPasswordResetEmail({
      to: targetUser.email,
      recipientName: targetUser.name,
      tenantName: ctx.tenant.name,
      resetUrl,
    });

    const whatsappText = [
      `Olá, ${targetUser.name}! Use o link abaixo para definir uma nova senha no ${ctx.tenant.name} (PetFlow). O link é válido por 24 horas:`,
      "",
      resetUrl,
    ].join("\n");

    return NextResponse.json({
      ok: true,
      email: targetUser.email,
      recipientName: targetUser.name,
      resetUrl,
      whatsappText,
      emailSent: mailResult.sent,
      emailError: mailResult.error,
    });
  } catch (err) {
    console.error("Erro ao enviar link de redefinição:", err);
    return NextResponse.json(
      { error: "Erro interno ao gerar link de redefinição de senha." },
      { status: 500 }
    );
  }
}
