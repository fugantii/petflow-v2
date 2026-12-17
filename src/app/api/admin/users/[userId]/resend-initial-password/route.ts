import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { requireTenantAdminTargetUser } from "@/lib/admin-user-guard";
import { getAppBaseUrl, sendInitialPasswordEmail } from "@/lib/mailer";
import { generateStrongTempPassword } from "@/lib/password-generator";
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
      key: `admin:resend-initial:ip:${ip}`,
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
      key: `admin:resend-initial:user:${ctx.userId}`,
      limit: 15,
      windowMs: 60_000,
    });
    if (!actorLimit.allowed) {
      return NextResponse.json(
        { error: "Limite de reenvios por minuto atingido. Aguarde e tente novamente." },
        {
          status: 429,
          headers: { "Retry-After": String(actorLimit.retryAfterSeconds) },
        }
      );
    }

    const tempPassword = generateStrongTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    await prisma.user.update({
      where: { id: targetUser.id },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
        mustChangePassword: true,
      },
    });

    const loginUrl = `${getAppBaseUrl()}/login/${ctx.tenant.slug}`;
    const mailResult = await sendInitialPasswordEmail({
      to: targetUser.email,
      recipientName: targetUser.name,
      tenantName: ctx.tenant.name,
      tenantSlug: ctx.tenant.slug,
      tempPassword,
    });

    const whatsappText = [
      `Olá, ${targetUser.name}! Seguem seus dados de acesso ao ${ctx.tenant.name} (PetFlow):`,
      "",
      `Link de acesso: ${loginUrl}`,
      `E-mail: ${targetUser.email}`,
      `Senha temporária: ${tempPassword}`,
      "",
      "Por segurança, recomendamos alterar sua senha após o acesso.",
    ].join("\n");

    return NextResponse.json({
      ok: true,
      email: targetUser.email,
      recipientName: targetUser.name,
      tempPassword,
      loginUrl,
      whatsappText,
      emailSent: mailResult.sent,
      emailError: mailResult.error,
    });
  } catch (err) {
    console.error("Erro ao reenviar senha inicial:", err);
    return NextResponse.json(
      { error: "Erro interno ao gerar nova senha inicial." },
      { status: 500 }
    );
  }
}
