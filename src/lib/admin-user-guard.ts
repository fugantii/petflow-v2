import { NextResponse } from "next/server";
import { resolveAuthContextOrNull, type AuthContext } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export interface AdminUserTargetResult {
  ctx: AuthContext & {
    tenantId: string;
    tenant: NonNullable<AuthContext["tenant"]>;
  };
  targetUser: {
    id: string;
    name: string;
    email: string;
    role: string;
    tenantId: string | null;
  };
}

/**
 * Garante que apenas TENANT_ADMIN (ou SUPER_ADMIN em Modo Suporte) execute
 * ações administrativas de senha sobre usuários do mesmo tenant (nunca SUPER_ADMIN).
 */
export async function requireTenantAdminTargetUser(
  userId: string
): Promise<
  | { ok: true; data: AdminUserTargetResult }
  | { ok: false; response: NextResponse }
> {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Não autenticado." }, { status: 401 }),
    };
  }

  const isAllowedAdmin =
    ctx.role === "TENANT_ADMIN" || (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!isAllowedAdmin || !ctx.tenantId || !ctx.tenant) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Apenas administradores da creche podem gerenciar senhas." },
        { status: 403 }
      ),
    };
  }

  const cleanUserId = userId?.trim();
  if (!cleanUserId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Identificador de usuário inválido." },
        { status: 400 }
      ),
    };
  }

  let targetUser: AdminUserTargetResult["targetUser"] | null = null;
  try {
    targetUser = await prisma.user.findUnique({
      where: { id: cleanUserId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        tenantId: true,
      },
    });
  } catch (err) {
    console.error("Erro ao consultar usuário alvo:", err);
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Erro interno ao validar usuário." },
        { status: 500 }
      ),
    };
  }

  if (!targetUser) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Usuário não encontrado." },
        { status: 404 }
      ),
    };
  }

  if (
    targetUser.role === "SUPER_ADMIN" ||
    targetUser.tenantId !== ctx.tenantId
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sem permissão para alterar a senha deste usuário." },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    data: {
      ctx: ctx as AdminUserTargetResult["ctx"],
      targetUser,
    },
  };
}
