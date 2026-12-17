import {
  canManageFinancialAndHR,
  canManageOperationsAdmin,
  type PermissionUser,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export interface TenantNescauFlags {
  nescauEnabledForTutors: boolean;
  nescauEnabledForStaff: boolean;
  nescauPausedForTutorsByTenant: boolean;
  nescauBasicFaqEnabled: boolean;
  nescauOperationsEnabled: boolean;
  nescauFinancialEnabled: boolean;
  nescauProactiveEnabled: boolean;
  nescauMarketRadarEnabled: boolean;
}

export interface ResolvedNescauAccess {
  isTutor: boolean;
  isStaff: boolean;
  canUseBasicFaq: boolean;
  canUseOperations: boolean;
  canUseFinancial: boolean;
  canUseProactive: boolean;
  canUseMarketRadar: boolean;
}

export type NescauPresetKey = "DISABLED" | "ESSENTIAL" | "PRO" | "COMPLETE";

export const NESCAU_PRESETS: Record<
  NescauPresetKey,
  {
    label: string;
    description: string;
    flags: Omit<TenantNescauFlags, "nescauPausedForTutorsByTenant">;
  }
> = {
  DISABLED: {
    label: "Desativada",
    description: "Desliga a nescAU para tutores, equipe e rotinas automáticas.",
    flags: {
      nescauEnabledForTutors: false,
      nescauEnabledForStaff: false,
      nescauBasicFaqEnabled: false,
      nescauOperationsEnabled: false,
      nescauFinancialEnabled: false,
      nescauProactiveEnabled: false,
      nescauMarketRadarEnabled: false,
    },
  },
  ESSENTIAL: {
    label: "Essencial (Só Dúvidas)",
    description: "FAQ, preços públicos, horários e curiosidades para tutores e equipe.",
    flags: {
      nescauEnabledForTutors: true,
      nescauEnabledForStaff: true,
      nescauBasicFaqEnabled: true,
      nescauOperationsEnabled: false,
      nescauFinancialEnabled: false,
      nescauProactiveEnabled: false,
      nescauMarketRadarEnabled: false,
    },
  },
  PRO: {
    label: "Pro (Operacional)",
    description: "Essencial + Análise operacional (fluxo, picos, feriados e aniversariantes).",
    flags: {
      nescauEnabledForTutors: true,
      nescauEnabledForStaff: true,
      nescauBasicFaqEnabled: true,
      nescauOperationsEnabled: true,
      nescauFinancialEnabled: false,
      nescauProactiveEnabled: false,
      nescauMarketRadarEnabled: false,
    },
  },
  COMPLETE: {
    label: "Completa (Inteligência + Radar)",
    description: "Todos os níveis liberados, incluindo financeiro executivo, Central Proativa e Radar Google.",
    flags: {
      nescauEnabledForTutors: true,
      nescauEnabledForStaff: true,
      nescauBasicFaqEnabled: true,
      nescauOperationsEnabled: true,
      nescauFinancialEnabled: true,
      nescauProactiveEnabled: true,
      nescauMarketRadarEnabled: true,
    },
  },
};

export const DEFAULT_NESCAU_FLAGS: TenantNescauFlags = {
  nescauEnabledForTutors: true,
  nescauEnabledForStaff: true,
  nescauPausedForTutorsByTenant: false,
  nescauBasicFaqEnabled: true,
  nescauOperationsEnabled: true,
  nescauFinancialEnabled: true,
  nescauProactiveEnabled: true,
  nescauMarketRadarEnabled: true,
};

export async function getTenantNescauFlags(
  tenantId: string
): Promise<TenantNescauFlags> {
  const row = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      nescauEnabledForTutors: true,
      nescauEnabledForStaff: true,
      nescauPausedForTutorsByTenant: true,
      nescauBasicFaqEnabled: true,
      nescauOperationsEnabled: true,
      nescauFinancialEnabled: true,
      nescauProactiveEnabled: true,
      nescauMarketRadarEnabled: true,
    },
  });

  if (!row) {
    return { ...NESCAU_PRESETS.DISABLED.flags, nescauPausedForTutorsByTenant: false };
  }

  return row;
}

export function resolveNescauAccess(
  flags: TenantNescauFlags,
  auth: PermissionUser
): ResolvedNescauAccess {
  const isTutor =
    flags.nescauEnabledForTutors &&
    !flags.nescauPausedForTutorsByTenant &&
    flags.nescauBasicFaqEnabled;

  const isStaff =
    flags.nescauEnabledForStaff &&
    (flags.nescauBasicFaqEnabled ||
      flags.nescauOperationsEnabled ||
      flags.nescauFinancialEnabled);

  const canUseBasicFaq = flags.nescauBasicFaqEnabled;
  const canUseOperations =
    flags.nescauOperationsEnabled && canManageOperationsAdmin(auth);
  const canUseFinancial =
    flags.nescauFinancialEnabled && canManageFinancialAndHR(auth);
  const canUseProactive =
    flags.nescauProactiveEnabled && canManageFinancialAndHR(auth);
  const canUseMarketRadar =
    flags.nescauProactiveEnabled &&
    flags.nescauMarketRadarEnabled &&
    canManageFinancialAndHR(auth);

  return {
    isTutor,
    isStaff,
    canUseBasicFaq,
    canUseOperations,
    canUseFinancial,
    canUseProactive,
    canUseMarketRadar,
  };
}
