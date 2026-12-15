"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import {
  ACTIVE_BRANCH_COOKIE,
  SUPPORT_BRANCH_COOKIE,
  SUPPORT_TENANT_COOKIE,
  requireAuthContext,
} from "@/lib/auth-context";

export interface LoginActionState {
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
        return { error: "E-mail ou senha inválidos para esta unidade." };
      }
      return { error: "Não foi possível autenticar. Tente novamente." };
    }
    throw error;
  }
}

export async function logoutAction() {
  const cookieStore = await cookies();
  cookieStore.delete(SUPPORT_TENANT_COOKIE);
  cookieStore.delete(SUPPORT_BRANCH_COOKIE);
  cookieStore.delete(ACTIVE_BRANCH_COOKIE);
  await signOut({ redirectTo: "/login" });
}

export async function setActiveBranchAction(branchId: string) {
  const ctx = await requireAuthContext();
  const isAllowed = ctx.allowedBranches.some((b) => b.id === branchId);

  if (!isAllowed) {
    throw new Error("Você não possui acesso à filial selecionada.");
  }

  const cookieStore = await cookies();
  const cookieName = ctx.isSupportMode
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
