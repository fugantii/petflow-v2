"use server";

import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { auth, signIn, signOut } from "@/auth";
import {
  ACTIVE_BRANCH_COOKIE,
  SUPPORT_BRANCH_COOKIE,
  SUPPORT_TENANT_COOKIE,
  requireAuthContext,
} from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";
import { validateStrongPassword } from "@/lib/password-policy";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export interface LoginActionState {
  error?: string;
}

export interface ResetPasswordActionState {
  error?: string;
}

export async function loginAction(
  _prevState: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const tenantSlug = String(formData.get("tenantSlug") ?? "").trim();

  if (!email || !password) {
    return { error: "Informe seu e-mail e senha." };
  }

  const headerStore = await headers();
  const ip = getClientIpFromHeaders(headerStore);
  const ipLimit = checkRateLimit({
    key: `login:action:ip:${ip}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!ipLimit.allowed) {
    return {
      error:
        "Muitas tentativas de login. Aguarde 1 minuto antes de tentar novamente.",
    };
  }

  try {
    await signIn("credentials", {
      email,
      password,
      tenantSlug: tenantSlug || undefined,
      redirectTo: "/dashboard",
    });
    return {};
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.type === "CredentialsSignin") {
        if ("code" in error && error.code === "inactive_account") {
          return {
            error:
              "Sua conta está desativada. Entre em contato com o administrador da plataforma.",
          };
        }
        return { error: "E-mail ou senha inválidos para esta unidade." };
      }
      return { error: "Não foi possível autenticar. Tente novamente." };
    }
    throw error;
  }
}

export async function logoutAction() {
  const session = await auth();
  const cookieStore = await cookies();
  cookieStore.delete(SUPPORT_TENANT_COOKIE);
  cookieStore.delete(SUPPORT_BRANCH_COOKIE);
  cookieStore.delete(ACTIVE_BRANCH_COOKIE);

  let redirectTo = "/login";

  if (session?.user && session.user.role !== "SUPER_ADMIN") {
    let slug = session.user.tenantSlug ?? null;
    if (!slug && session.user.tenantId) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: session.user.tenantId },
        select: { slug: true },
      });
      slug = tenant?.slug ?? null;
    }

    if (slug && /^[a-z0-9-]+$/.test(slug)) {
      redirectTo = `/login/${slug}`;
    }
  }

  await signOut({ redirectTo });
}

export async function setActiveBranchAction(branchId: string) {
  const ctx = await requireAuthContext();
  const isAllowed = ctx.allowedBranches.some((b) => b.id === branchId);

  if (!isAllowed) {
    throw new Error("Você não possui acesso à filial selecionada.");
  }

  const cookieStore = await cookies();
  const cookieName =
    ctx.isSuperAdmin && ctx.isSupportMode
      ? SUPPORT_BRANCH_COOKIE
      : ACTIVE_BRANCH_COOKIE;

  cookieStore.set(cookieName, branchId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/dashboard", "layout");
}

export async function resetPasswordWithTokenAction(
  _prevState: ResetPasswordActionState,
  formData: FormData
): Promise<ResetPasswordActionState> {
  const headerStore = await headers();
  const ip = getClientIpFromHeaders(headerStore);
  const resetLimit = checkRateLimit({
    key: `reset-password:ip:${ip}`,
    limit: 10,
    windowMs: 60_000,
  });
  if (!resetLimit.allowed) {
    return {
      error:
        "Muitas tentativas de redefinição em sequência. Aguarde 1 minuto e tente novamente.",
    };
  }

  const token = String(formData.get("token") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!token) {
    return { error: "Token de redefinição inválido." };
  }

  if (password !== confirmPassword) {
    return { error: "A confirmação da senha não confere." };
  }

  const tokenRecord = await prisma.passwordResetToken.findUnique({
    where: { token },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          tenant: { select: { slug: true } },
        },
      },
    },
  });

  if (
    !tokenRecord ||
    tokenRecord.usedAt !== null ||
    tokenRecord.expiresAt <= new Date() ||
    !tokenRecord.user.isActive
  ) {
    return {
      error:
        "Este link de redefinição é inválido ou expirou. Solicite um novo ao administrador da creche.",
    };
  }

  const pwdCheck = validateStrongPassword(password, {
    email: tokenRecord.user.email,
    name: tokenRecord.user.name,
  });
  if (!pwdCheck.valid) {
    return {
      error: pwdCheck.errors[0] ?? "A nova senha não atende aos requisitos de segurança.",
    };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    // Marca o token apenas se ainda não foi usado (evita race condition)
    const claim = await tx.passwordResetToken.updateMany({
      where: {
        id: tokenRecord.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (claim.count !== 1) {
      return false;
    }

    await tx.user.update({
      where: { id: tokenRecord.userId },
      data: {
        passwordHash,
        passwordChangedAt: now,
        mustChangePassword: false,
      },
    });

    return true;
  });

  if (!updated) {
    return {
      error:
        "Este link de redefinição já foi utilizado ou expirou. Solicite um novo ao administrador.",
    };
  }

  const tenantSlug = tokenRecord.user.tenant?.slug;
  redirect(tenantSlug ? `/login/${tenantSlug}?reset=1` : "/login?reset=1");
}
