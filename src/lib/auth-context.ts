import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { PlanType, UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const ACTIVE_BRANCH_COOKIE = "petflow_branch_id";
export const ACTIVE_TENANT_COOKIE = "petflow_tenant_id";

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
}

export interface AuthContext {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  jobRoles: string[];
  isAlsoTutor: boolean;
  isSuperAdmin: boolean;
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

export async function requireAuthContext(): Promise<AuthContext> {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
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
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    redirect("/login");
  }

  const cookieStore = await cookies();
  const isSuperAdmin = user.role === "SUPER_ADMIN";

  let targetTenantId = user.tenantId;
  if (isSuperAdmin && !targetTenantId) {
    const cookieTenantId = cookieStore.get(ACTIVE_TENANT_COOKIE)?.value;
    if (cookieTenantId) {
      const exists = await prisma.tenant.findFirst({
        where: { id: cookieTenantId, isActive: true },
        select: { id: true },
      });
      if (exists) {
        targetTenantId = exists.id;
      }
    }

    if (!targetTenantId) {
      const firstTenant = await prisma.tenant.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      targetTenantId = firstTenant?.id ?? null;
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
      isSuperAdmin,
      tenantId: null,
      branchId: null,
      tenant: null,
      activeBranch: null,
      allowedBranches: [],
    };
  }

  const tenant = await prisma.tenant.findUnique({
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
  });

  if (!tenant || !tenant.isActive) {
    redirect("/login");
  }

  const allBranches = await prisma.branch.findMany({
    where: { tenantId: tenant.id },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      closingTime: true,
    },
  });

  const allowedBranches =
    !isSuperAdmin && user.allowedBranchIds.length > 0
      ? allBranches.filter((b) => user.allowedBranchIds.includes(b.id))
      : allBranches;

  const cookieBranchId = cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value;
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
    isSuperAdmin,
    tenantId: tenant.id,
    branchId: activeBranch?.id ?? null,
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      logoUrl: tenant.logoUrl,
      plan: tenant.plan,
      activeModules: tenant.activeModules,
    },
    activeBranch,
    allowedBranches,
  };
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
