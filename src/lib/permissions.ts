import type { UserRole } from "@prisma/client";

export interface PermissionUser {
  role: UserRole;
  jobRoles: string[];
  isSuperAdmin?: boolean;
  isSupportMode?: boolean;
}

export const CADASTRAL_FORBIDDEN_MESSAGE =
  "Apenas perfis Administrativo, Gerente ou Administrador podem realizar alterações cadastrais de tutores e cães.";

function isSupportSuperAdmin(user: PermissionUser): boolean {
  return (
    (user.role === "SUPER_ADMIN" || Boolean(user.isSuperAdmin)) &&
    Boolean(user.isSupportMode)
  );
}

/**
 * Criar, editar ou excluir Tutores, Co-tutores e Cães.
 * Bloqueia MONITOR puro, BATHER puro e VET puro.
 */
export function canManageCadastral(user: PermissionUser): boolean {
  if (isSupportSuperAdmin(user)) return true;
  if (user.role === "TENANT_ADMIN" || user.role === "MANAGER") return true;
  return (
    user.jobRoles.includes("ADMIN") ||
    user.jobRoles.includes("MANAGER") ||
    user.jobRoles.includes("ADMINISTRATIVE")
  );
}

/**
 * Lançar, conferir ou remover vacinas.
 */
export function canManageVaccines(user: PermissionUser): boolean {
  return canManageCadastral(user) || user.jobRoles.includes("VET");
}

/**
 * Operações administrativas do dia a dia: Check-in, Check-out, Pedidos, Mensagens, Contratos, Loja/PDV.
 */
export function canManageOperationsAdmin(user: PermissionUser): boolean {
  return canManageCadastral(user);
}

/**
 * Gestão Financeira, RH & Folha, Equipe & Filiais, Configurações e Treinamento nescAU.
 * Exclusivo de ADMIN, MANAGER e SUPER_ADMIN em Modo Suporte.
 */
export function canManageFinancialAndHR(user: PermissionUser): boolean {
  if (isSupportSuperAdmin(user)) return true;
  if (user.role === "TENANT_ADMIN" || user.role === "MANAGER") return true;
  return user.jobRoles.includes("ADMIN") || user.jobRoles.includes("MANAGER");
}

/**
 * Reenviar Senha Inicial / Enviar Troca de Senha.
 * Exclusivo de TENANT_ADMIN e SUPER_ADMIN em Modo Suporte.
 */
export function canResetUserPasswords(user: PermissionUser): boolean {
  return user.role === "TENANT_ADMIN" || isSupportSuperAdmin(user);
}
