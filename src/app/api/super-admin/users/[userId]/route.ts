import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { validateStrongPassword } from "@/lib/password-policy";
import { prisma } from "@/lib/prisma";

const patchUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Informe o nome (mínimo 2 caracteres).")
    .max(120)
    .optional(),
  email: z.string().trim().email("Informe um e-mail válido.").max(180).optional(),
  newPassword: z
    .string()
    .min(8, "A nova senha deve ter no mínimo 8 caracteres.")
    .max(128)
    .optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403 }
    );
  }

  const { userId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, role: true, email: true, isActive: true },
  });

  if (!target || target.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Usuário Super-Admin não encontrado." },
      { status: 404 }
    );
  }

  const { name, email, newPassword, isActive } = parsed.data;

  if (isActive === false) {
    if (target.id === ctx.userId) {
      return NextResponse.json(
        { error: "Você não pode desativar sua própria conta." },
        { status: 400 }
      );
    }

    const otherActiveCount = await prisma.user.count({
      where: {
        role: "SUPER_ADMIN",
        isActive: true,
        id: { not: target.id },
      },
    });
    if (otherActiveCount === 0) {
      return NextResponse.json(
        {
          error:
            "Não é possível desativar o último Super-Admin ativo do sistema.",
        },
        { status: 400 }
      );
    }
  }

  const normalizedEmail = email ? email.toLowerCase() : undefined;
  if (normalizedEmail && normalizedEmail !== target.email.toLowerCase()) {
    const emailConflict = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (emailConflict && emailConflict.id !== target.id) {
      return NextResponse.json(
        { error: "Já existe outro usuário cadastrado com este e-mail." },
        { status: 409 }
      );
    }
  }

  if (newPassword) {
    const pwdCheck = validateStrongPassword(newPassword, {
      email: normalizedEmail ?? target.email,
      name: name ?? target.name,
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
  }

  const passwordHash = newPassword
    ? await bcrypt.hash(newPassword, 10)
    : undefined;

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
      ...(passwordHash !== undefined
        ? {
            passwordHash,
            passwordChangedAt: new Date(),
            mustChangePassword: false,
          }
        : {}),
      ...(isActive !== undefined ? { isActive } : {}),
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
    message: "Usuário Super-Admin atualizado com sucesso.",
  });
}
