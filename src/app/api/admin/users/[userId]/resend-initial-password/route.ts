import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { requireTenantAdminTargetUser } from "@/lib/admin-user-guard";
import { getAppBaseUrl, sendInitialPasswordEmail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const { userId } = await context.params;
  const guard = await requireTenantAdminTargetUser(userId);
  if (!guard.ok) {
    return guard.response;
  }

  const { ctx, targetUser } = guard.data;

  const digits = crypto.randomInt(1000, 10000);
  const tempPassword = `PetFlow@${digits}`;
  const passwordHash = await bcrypt.hash(tempPassword, 10);

  await prisma.user.update({
    where: { id: targetUser.id },
    data: {
      passwordHash,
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
}
