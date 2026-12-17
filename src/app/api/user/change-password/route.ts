import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { validateStrongPassword } from "@/lib/password-policy";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Informe sua senha atual."),
  newPassword: z.string().min(1, "Informe a nova senha."),
  confirmPassword: z.string().min(1, "Confirme a nova senha."),
});

export async function POST(request: Request) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const ip = getClientIpFromHeaders(request.headers);
    const limit = checkRateLimit({
      key: `user:change-password:${ctx.userId}:${ip}`,
      limit: 10,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Muitas tentativas em sequência. Aguarde 1 minuto." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const { currentPassword, newPassword, confirmPassword } = parsed.data;
    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "A confirmação da nova senha não confere." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { id: true, passwordHash: true, email: true, name: true },
    });
    if (!user) {
      return NextResponse.json(
        { error: "Usuário não encontrado." },
        { status: 404 }
      );
    }

    const currentMatches = await bcrypt.compare(
      currentPassword,
      user.passwordHash
    );
    if (!currentMatches) {
      return NextResponse.json(
        { error: "A senha atual informada está incorreta." },
        { status: 400 }
      );
    }

    const pwdCheck = validateStrongPassword(newPassword, {
      email: user.email,
      name: user.name,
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

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
        mustChangePassword: false,
      },
    });

    return NextResponse.json(
      { ok: true, message: "Senha atualizada com sucesso." },
      {
        status: 200,
        headers: { "Cache-Control": "private, no-store" },
      }
    );
  } catch (err) {
    console.error("Erro ao alterar senha:", err);
    return NextResponse.json(
      { error: "Erro interno ao alterar a senha." },
      { status: 500 }
    );
  }
}
