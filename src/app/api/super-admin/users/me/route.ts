import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { validateStrongPassword } from "@/lib/password-policy";
import { prisma } from "@/lib/prisma";

const updateMeSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome (mínimo 2 caracteres).").max(120),
  currentPassword: z.string().optional(),
  newPassword: z.string().optional(),
  confirmPassword: z.string().optional(),
});

export async function PATCH(request: Request) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const parsed = updateMeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const { name, currentPassword, newPassword, confirmPassword } = parsed.data;
  const wantsPasswordChange = Boolean(
    currentPassword || newPassword || confirmPassword
  );

  let nextPasswordHash: string | undefined;

  if (wantsPasswordChange) {
    if (!currentPassword) {
      return NextResponse.json(
        { error: "Informe sua senha atual para alterá-la." },
        { status: 400 }
      );
    }
    if (!newPassword) {
      return NextResponse.json(
        { error: "Informe a nova senha." },
        { status: 400 }
      );
    }
    const pwdCheck = validateStrongPassword(newPassword, {
      email: ctx.email,
      name,
    });
    if (!pwdCheck.valid) {
      return NextResponse.json(
        {
          error:
            pwdCheck.errors[0] ??
            "A nova senha não atende à política de senha forte.",
        },
        { status: 400 }
      );
    }
    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "A confirmação da nova senha não confere." },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { passwordHash: true },
    });
    if (!dbUser) {
      return NextResponse.json(
        { error: "Usuário não encontrado." },
        { status: 404 }
      );
    }

    const valid = await bcrypt.compare(currentPassword, dbUser.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Senha atual incorreta." },
        { status: 400 }
      );
    }

    nextPasswordHash = await bcrypt.hash(newPassword, 10);
  }

  const updated = await prisma.user.update({
    where: { id: ctx.userId },
    data: {
      name,
      ...(nextPasswordHash
        ? {
            passwordHash: nextPasswordHash,
            passwordChangedAt: new Date(),
            mustChangePassword: false,
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      createdAt: true,
    },
  });

  return NextResponse.json({
    user: {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
    },
    message: wantsPasswordChange
      ? "Nome e senha atualizados com sucesso."
      : "Nome atualizado com sucesso.",
  });
}
