import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { PlanType, UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const ACTIVE_BRANCH_COOKIE = "petflow_branch_id";
export const SUPPORT_TENANT_COOKIE = "petflow_support_tenant_id";
export const SUPPORT_BRANCH_COOKIE = "petflow_support_branch_id";

export interface AuthBranchSummary {
  id: string;
  name: string;
  closingTime: string;
}

export interface AuthTenantSummary {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  plan: PlanType;
  activeModules: string[];
  isActive: boolean;
}

export interface AuthContext {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  jobRoles: string[];
  isAlsoTutor: boolean;
  exemptFromServiceFees: boolean;
  mustChangePassword: boolean;
  lgpdAcceptedAt: Date | null;
  lgpdTermVersion: string | null;
  lgpdMarketingOptIn: boolean;
  isSuperAdmin: boolean;
  isSupportMode: boolean;
  tenantId: string | null;
  branchId: string | null;
  tenant: AuthTenantSummary | null;
  activeBranch: AuthBranchSummary | null;
  allowedBranches: AuthBranchSummary[];
}

export interface ScopedAuthContext extends AuthContext {
  tenantId: string;
  branchId: string;
  tenant: AuthTenantSummary;
  activeBranch: AuthBranchSummary;
}

export const resolveAuthContextOrNull = cache(
  async (): Promise<AuthContext | null> => {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      jobRoles: true,
      tenantId: true,
      allowedBranchIds: true,
      isAlsoTutor: true,
      exemptFromServiceFees: true,
      mustChangePassword: true,
      lgpdAcceptedAt: true,
      lgpdTermVersion: true,
      lgpdMarketingOptIn: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    return null;
  }

  const cookieStore = await cookies();
  // Cookies de Modo Suporte só podem ser lidos quando session.user.role === "SUPER_ADMIN" (validado também no banco)
  const isSuperAdmin =
    session.user.role === "SUPER_ADMIN" && user.role === "SUPER_ADMIN";

  let targetTenantId = user.tenantId;
  let isSupportMode = false;

  if (isSuperAdmin && !targetTenantId) {
    const supportTenantId = cookieStore.get(SUPPORT_TENANT_COOKIE)?.value;
    if (supportTenantId) {
      const exists = await prisma.tenant.findUnique({
        where: { id: supportTenantId },
        select: { id: true },
      });
      if (exists) {
        targetTenantId = exists.id;
        isSupportMode = true;
      }
    }
  }

  if (!targetTenantId) {
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      jobRoles: user.jobRoles,
      isAlsoTutor: user.isAlsoTutor,
      exemptFromServiceFees: user.exemptFromServiceFees,
      mustChangePassword: user.mustChangePassword,
      lgpdAcceptedAt: user.lgpdAcceptedAt,
      lgpdTermVersion: user.lgpdTermVersion,
      lgpdMarketingOptIn: user.lgpdMarketingOptIn,
      isSuperAdmin,
      isSupportMode: false,
      tenantId: null,
      branchId: null,
      tenant: null,
      activeBranch: null,
      allowedBranches: [],
    };
  }

  const [tenant, allBranches] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: targetTenantId },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        plan: true,
        activeModules: true,
        isActive: true,
      },
    }),
    prisma.branch.findMany({
      where: { tenantId: targetTenantId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        closingTime: true,
      },
    }),
  ]);

  if (!tenant || (!tenant.isActive && !isSuperAdmin)) {
    return null;
  }

  const allowedBranches =
    !isSuperAdmin && user.allowedBranchIds.length > 0
      ? user.allowedBranchIds
          .map((id) => allBranches.find((b) => b.id === id))
          .filter((b): b is AuthBranchSummary => Boolean(b))
      : allBranches;

  const cookieBranchId =
    isSuperAdmin && isSupportMode
      ? cookieStore.get(SUPPORT_BRANCH_COOKIE)?.value
      : cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value;

  const activeBranch =
    allowedBranches.find((b) => b.id === cookieBranchId) ??
    allowedBranches[0] ??
    null;

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    jobRoles: user.jobRoles,
    isAlsoTutor: user.isAlsoTutor,
    exemptFromServiceFees: user.exemptFromServiceFees,
    mustChangePassword: user.mustChangePassword,
    lgpdAcceptedAt: user.lgpdAcceptedAt,
    lgpdTermVersion: user.lgpdTermVersion,
    lgpdMarketingOptIn: user.lgpdMarketingOptIn,
    isSuperAdmin,
    isSupportMode,
    tenantId: tenant.id,
    branchId: activeBranch?.id ?? null,
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      logoUrl: tenant.logoUrl,
      plan: tenant.plan,
      activeModules: tenant.activeModules,
      isActive: tenant.isActive,
    },
    activeBranch,
    allowedBranches,
  };
});

export async function requireAuthContext(): Promise<AuthContext> {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx) {
    redirect("/login");
  }
  return ctx;
}

export async function requireScopedAuthContext(): Promise<ScopedAuthContext> {
  const ctx = await requireAuthContext();
  if (!ctx.tenantId || !ctx.branchId || !ctx.tenant || !ctx.activeBranch) {
    throw new Error(
      "Contexto de tenant e filial obrigatório não encontrado para esta operação."
    );
  }
  return ctx as ScopedAuthContext;
}

export async function requireSuperAdminContext(): Promise<AuthContext> {
  const ctx = await requireAuthContext();
  if (!ctx.isSuperAdmin) {
    redirect(ctx.role === "TUTOR" ? "/tutor" : "/dashboard");
  }
  return ctx;
}
