import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Executa operações Prisma dentro de uma transação com contexto RLS
 * estritamente vinculado a um `tenantId` (compatível com PgBouncer / Neon
 * Transaction Pooling via `set_config(..., true)`).
 */
export async function withTenantRls<T>(
  tenantId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  const normalizedTenantId = tenantId?.trim();
  if (!normalizedTenantId) {
    throw new Error("withTenantRls requer um tenantId válido e não vazio.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${normalizedTenantId}, true), set_config('app.rls_bypass', 'off', true)`;
    return fn(tx);
  });
}

/**
 * Executa operações Prisma dentro de uma transação com `app.rls_bypass = 'on'`
 * (compatível com PgBouncer / Neon Transaction Pooling via `set_config(..., true)`).
 *
 * USO RESTRITO EXCLUSIVAMENTE A:
 * 1. Auth.js / login por e-mail / redefinição de senha (`/redefinir-senha`);
 * 2. Branding público em `/login/[slug]`, `/api/manifest/[slug]` e `/apresentacao`;
 * 3. Rotas `/api/super-admin/**` e `super-admin-actions.ts` (após `requireSuperAdminContext()`);
 * 4. Listagem inicial de tenants/filiais ativos em cron jobs (`/api/cron/**`);
 * 5. Lookup eventual de nome de usuário `SUPER_ADMIN` em Modo Suporte.
 *
 * Nunca utilizar para dados operacionais de creches/tutores quando houver `tenantId` na sessão.
 */
export async function withPlatformRls<T>(
  reason: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (!reason || !reason.trim()) {
    throw new Error("withPlatformRls requer um motivo (reason) explícito para auditoria.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', '', true), set_config('app.rls_bypass', 'on', true)`;
    return fn(tx);
  });
}
