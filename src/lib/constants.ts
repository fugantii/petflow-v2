import type { PlanType, UserRole } from "@prisma/client";

export const AVAILABLE_MODULES = [
  { id: "DAYCARE", label: "Creche" },
  { id: "HOTEL", label: "Hotel" },
  { id: "BATH", label: "Banho & Tosa" },
  { id: "CONTRACTS", label: "Contratos" },
  { id: "FINANCE", label: "Financeiro" },
  { id: "CHAT", label: "Comunicação" },
  { id: "NESCAU", label: "nescAU" },
] as const;

export const PLAN_OPTIONS: { value: PlanType; label: string }[] = [
  { value: "PILOT", label: "Piloto" },
  { value: "ESSENTIAL", label: "Essencial" },
  { value: "PRO", label: "Pro" },
  { value: "ENTERPRISE", label: "Enterprise" },
];

export const JOB_ROLES = [
  { id: "ADMIN", label: "Administrador" },
  { id: "MANAGER", label: "Gerente" },
  { id: "ADMINISTRATIVE", label: "Administrativo" },
  { id: "VET", label: "Veterinário(a)" },
  { id: "MONITOR", label: "Monitor de Pátio" },
  { id: "BATHER", label: "Banhista / Tosador" },
] as const;

export const JOB_ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  MANAGER: "Gerente",
  ADMINISTRATIVE: "Administrativo",
  VET: "Veterinário(a)",
  MONITOR: "Monitor de Pátio",
  BATHER: "Banhista / Tosador",
};

export const WEEKDAY_OPTIONS = [
  { value: 1, short: "Seg", label: "Segunda-feira" },
  { value: 2, short: "Ter", label: "Terça-feira" },
  { value: 3, short: "Qua", label: "Quarta-feira" },
  { value: 4, short: "Qui", label: "Quinta-feira" },
  { value: 5, short: "Sex", label: "Sexta-feira" },
  { value: 6, short: "Sáb", label: "Sábado" },
] as const;

export const DOG_SIZE_OPTIONS = [
  { value: "SMALL", label: "Pequeno" },
  { value: "MEDIUM", label: "Médio" },
  { value: "LARGE", label: "Grande" },
] as const;

export const DOG_SIZE_LABELS: Record<string, string> = {
  SMALL: "Pequeno",
  MEDIUM: "Médio",
  LARGE: "Grande",
};

export function deriveRoleFromJobRoles(jobRoles: string[]): UserRole {
  if (jobRoles.includes("ADMIN")) {
    return "TENANT_ADMIN";
  }
  if (jobRoles.includes("MANAGER")) {
    return "MANAGER";
  }
  return "STAFF";
}

export function isManagementRole(
  role: UserRole,
  jobRoles: string[],
  isSuperAdmin = false
): boolean {
  if (isSuperAdmin) return true;
  if (role === "TENANT_ADMIN" || role === "MANAGER") return true;
  return jobRoles.includes("ADMIN") || jobRoles.includes("MANAGER");
}

export function canAccessCareTabs(
  role: UserRole,
  jobRoles: string[],
  isSuperAdmin = false
): boolean {
  if (isManagementRole(role, jobRoles, isSuperAdmin)) return true;
  return (
    jobRoles.includes("ADMINISTRATIVE") ||
    jobRoles.includes("MONITOR") ||
    jobRoles.includes("VET")
  );
}

export function canAccessBaths(
  role: UserRole,
  jobRoles: string[],
  isSuperAdmin = false
): boolean {
  if (isManagementRole(role, jobRoles, isSuperAdmin)) return true;
  return (
    jobRoles.includes("ADMINISTRATIVE") ||
    jobRoles.includes("BATHER") ||
    jobRoles.includes("MONITOR") ||
    jobRoles.includes("VET")
  );
}

export function isBatherOnlyRole(
  role: UserRole,
  jobRoles: string[],
  isSuperAdmin = false
): boolean {
  if (isManagementRole(role, jobRoles, isSuperAdmin)) return false;
  if (canAccessCareTabs(role, jobRoles, isSuperAdmin)) return false;
  return jobRoles.includes("BATHER");
}

export const BATH_SERVICE_OPTIONS = [
  "Banho Simples",
  "Banho + Tosa Higiênica",
  "Banho + Tosa Completa",
  "Hidratação",
] as const;

export const BATH_SERVICE_DEFAULT_PRICES: Record<string, number> = {
  "Banho Simples": 80,
  "Banho + Tosa Higiênica": 100,
  "Banho + Tosa Completa": 130,
  "Hidratação": 60,
};

export const BATH_STATUS_LABELS: Record<string, string> = {
  REQUESTED: "Aguardando aprovação",
  SCHEDULED: "Agendado",
  CALLED_TO_TV: "Chamado na TV",
  IN_PROGRESS: "No banho",
  DONE: "Concluído",
  CANCELED: "Cancelado",
};

export const HOTEL_RESERVATION_STATUS_LABELS: Record<string, string> = {
  PENDING: "Aguardando aprovação",
  CONFIRMED: "Confirmada",
  CHECKED_IN: "Hospedado",
  COMPLETED: "Concluída",
  CANCELED: "Cancelada",
};

export type MealSlotKey = "breakfast" | "lunch" | "dinner";

export const MEAL_SLOT_LABELS: Record<MealSlotKey, string> = {
  breakfast: "Café da Manhã",
  lunch: "Almoço",
  dinner: "Jantar",
};

export const MEAL_STATUS_OPTIONS = [
  { value: "COMEU_TUDO", label: "Comeu tudo" },
  { value: "METADE", label: "Metade" },
  { value: "RECUSOU", label: "Recusou" },
] as const;

export const MEAL_STATUS_LABELS: Record<string, string> = {
  COMEU_TUDO: "Comeu tudo",
  METADE: "Metade",
  RECUSOU: "Recusou",
};

export const STOOL_STATUS_OPTIONS = [
  { value: "NORMAL", label: "Normal" },
  { value: "MOLE", label: "Mole" },
  { value: "DIARREIA", label: "Diarreia" },
  { value: "NAO_EVACUOU", label: "Não evacuou" },
] as const;

export const STOOL_STATUS_LABELS: Record<string, string> = {
  NORMAL: "Normal",
  MOLE: "Mole",
  DIARREIA: "Diarreia",
  NAO_EVACUOU: "Não evacuou",
};

export const DIARY_BEHAVIOR_OPTIONS = [
  "Sociável",
  "Brincou muito",
  "Agitado",
  "Calmo",
  "Cansado",
  "Brincou na água",
  "Dormiu bem",
  "Ansioso",
] as const;

export const BELONGING_OPTIONS = [
  "Mochila",
  "Guia / Peitoral",
  "Ração",
  "Potes",
  "Medicamentos",
  "Caminha",
  "Brinquedo",
  "Tapete Higiênico",
] as const;

export const ATTENDANCE_MODALITY_OPTIONS = [
  { value: "HOTEL", label: "Hotel" },
  { value: "DAYCARE", label: "Creche" },
  { value: "EXTRA", label: "Extra" },
  { value: "REPLACEMENT", label: "Reposição" },
  { value: "ADAPTATION", label: "Adaptação" },
] as const;

export const ATTENDANCE_MODALITY_LABELS: Record<string, string> = {
  HOTEL: "HOTEL",
  DAYCARE: "Dia fixo",
  EXTRA: "Extra",
  REPLACEMENT: "Reposição",
  ADAPTATION: "Adaptação",
};

export const MEDICATION_FORM_LABELS: Record<string, string> = {
  GOTAS: "Gotas",
  COMPRIMIDO: "Comprimido",
};
