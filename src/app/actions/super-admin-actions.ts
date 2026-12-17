"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DogSize, PlanType, UserRole } from "@prisma/client";
import { z } from "zod";
import {
  SUPPORT_BRANCH_COOKIE,
  SUPPORT_TENANT_COOKIE,
  requireSuperAdminContext,
} from "@/lib/auth-context";
import { validateStrongPassword } from "@/lib/password-policy";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_IMAGE_MIMES,
  MAX_UPLOAD_BYTES,
  validateDataUrlUpload,
} from "@/lib/upload-security";

export interface ActionResult {
  ok: boolean;
  message: string;
}

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const createTenantSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da creche."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(slugRegex, "Slug deve conter apenas letras minúsculas, números e hífens."),
  logoUrl: z.string().trim().optional(),
  plan: z.nativeEnum(PlanType),
  activeModules: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
  firstBranchName: z.string().trim().min(2, "Informe o nome da primeira filial."),
  firstBranchAddress: z.string().trim().optional(),
  firstBranchPhone: z.string().trim().optional(),
  adminName: z.string().trim().min(2, "Informe o nome do administrador inicial."),
  adminEmail: z.string().trim().toLowerCase().email("Informe um e-mail válido para o admin."),
  adminPassword: z
    .string()
    .min(8, "A senha do administrador inicial deve ter pelo menos 8 caracteres."),
});

const updateTenantSchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().trim().min(2, "Informe o nome da creche."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(slugRegex, "Slug deve conter apenas letras minúsculas, números e hífens."),
  logoUrl: z.string().trim().optional(),
  plan: z.nativeEnum(PlanType),
  activeModules: z.array(z.string()).default([]),
  isActive: z.boolean(),
});

export async function createTenantAction(
  payload: z.infer<typeof createTenantSchema>
): Promise<ActionResult> {
  await requireSuperAdminContext();

  const parsed = createTenantSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;

  const logoCheck = validateDataUrlUpload(data.logoUrl, {
    allowedMimes: ALLOWED_IMAGE_MIMES,
    maxBytes: MAX_UPLOAD_BYTES,
    allowHttps: true,
    allowRelativePath: true,
  });
  if (!logoCheck.ok) {
    return { ok: false, message: logoCheck.message };
  }

  const [existingSlug, existingAdminEmail] = await Promise.all([
    prisma.tenant.findUnique({ where: { slug: data.slug }, select: { id: true } }),
    prisma.user.findUnique({ where: { email: data.adminEmail }, select: { id: true } }),
  ]);

  if (existingSlug) {
    return { ok: false, message: "Já existe uma creche com este slug." };
  }
  if (existingAdminEmail) {
    return {
      ok: false,
      message: "O e-mail do administrador já está cadastrado no sistema.",
    };
  }

  const pwdCheck = validateStrongPassword(data.adminPassword, {
    email: data.adminEmail,
    name: data.adminName,
  });
  if (!pwdCheck.valid) {
    return {
      ok: false,
      message:
        pwdCheck.errors[0] ??
        "A senha do administrador não atende à política de senha forte.",
    };
  }

  const passwordHash = await bcrypt.hash(data.adminPassword, 10);

  try {
    await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: data.name,
          slug: data.slug,
          logoUrl: logoCheck.value,
          plan: data.plan,
          activeModules: data.activeModules,
          isActive: data.isActive,
        },
      });

      const branch = await tx.branch.create({
        data: {
          tenantId: tenant.id,
          name: data.firstBranchName,
          address: data.firstBranchAddress || null,
          phone: data.firstBranchPhone || null,
        },
      });

      await tx.user.create({
        data: {
          tenantId: tenant.id,
          name: data.adminName,
          email: data.adminEmail,
          passwordHash,
          passwordChangedAt: new Date(),
          role: UserRole.TENANT_ADMIN,
          jobRoles: ["ADMIN", "MANAGER"],
          allowedBranchIds: [branch.id],
          isActive: true,
        },
      });
    });
  } catch (err) {
    console.error("Erro ao criar creche:", err);
    return {
      ok: false,
      message: "Erro interno ao criar a creche. Verifique os dados e tente novamente.",
    };
  }

  revalidatePath("/super-admin");
  revalidatePath("/super-admin/migracao");
  return { ok: true, message: "Creche, filial inicial e administrador criados com sucesso." };
}

export async function updateTenantAction(
  payload: z.infer<typeof updateTenantSchema>
): Promise<ActionResult> {
  await requireSuperAdminContext();

  const parsed = updateTenantSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;

  const logoCheck = validateDataUrlUpload(data.logoUrl, {
    allowedMimes: ALLOWED_IMAGE_MIMES,
    maxBytes: MAX_UPLOAD_BYTES,
    allowHttps: true,
    allowRelativePath: true,
  });
  if (!logoCheck.ok) {
    return { ok: false, message: logoCheck.message };
  }

  const existingSlug = await prisma.tenant.findFirst({
    where: {
      slug: data.slug,
      id: { not: data.tenantId },
    },
    select: { id: true },
  });

  if (existingSlug) {
    return { ok: false, message: "Já existe outra creche usando este slug." };
  }

  try {
    await prisma.tenant.update({
      where: { id: data.tenantId },
      data: {
        name: data.name,
        slug: data.slug,
        logoUrl: logoCheck.value,
        plan: data.plan,
        activeModules: data.activeModules,
        isActive: data.isActive,
      },
    });
  } catch (err) {
    console.error("Erro ao atualizar creche:", err);
    return { ok: false, message: "Erro interno ao atualizar a creche." };
  }

  revalidatePath("/super-admin");
  revalidatePath("/super-admin/migracao");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Creche atualizada com sucesso." };
}

export async function toggleTenantStatusAction(
  tenantId: string,
  isActive: boolean
): Promise<ActionResult> {
  await requireSuperAdminContext();

  try {
    await prisma.tenant.update({
      where: { id: tenantId },
      data: { isActive },
    });
  } catch (err) {
    console.error("Erro ao alterar status da creche:", err);
    return { ok: false, message: "Não foi possível alterar o status da creche." };
  }

  revalidatePath("/super-admin");
  return {
    ok: true,
    message: isActive ? "Creche ativada." : "Creche suspensa.",
  };
}

export async function enterSupportModeAction(
  tenantId: string,
  branchId?: string
): Promise<void> {
  await requireSuperAdminContext();

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      branches: {
        orderBy: { name: "asc" },
        select: { id: true },
      },
    },
  });

  if (!tenant) {
    throw new Error("Creche não encontrada.");
  }

  const targetBranchId =
    tenant.branches.find((b) => b.id === branchId)?.id ??
    tenant.branches[0]?.id ??
    null;

  const cookieStore = await cookies();
  cookieStore.set(SUPPORT_TENANT_COOKIE, tenant.id, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 12,
  });

  if (targetBranchId) {
    cookieStore.set(SUPPORT_BRANCH_COOKIE, targetBranchId, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 12,
    });
  } else {
    cookieStore.delete(SUPPORT_BRANCH_COOKIE);
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function exitSupportModeAction(): Promise<void> {
  await requireSuperAdminContext();

  const cookieStore = await cookies();
  cookieStore.delete(SUPPORT_TENANT_COOKIE);
  cookieStore.delete(SUPPORT_BRANCH_COOKIE);

  revalidatePath("/", "layout");
  redirect("/super-admin");
}

export interface CsvImportReport {
  ok: boolean;
  message: string;
  created: number;
  updated: number;
  ignored: number;
  tutorsCreated: number;
  dogsCreated: number;
  dogsUpdated: number;
  details: string[];
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function mapDogSize(raw: string): DogSize {
  const normalized = raw.trim().toUpperCase();
  if (
    normalized === "SMALL" ||
    normalized === "PEQUENO" ||
    normalized === "P" ||
    normalized === "MINI"
  ) {
    return DogSize.SMALL;
  }
  if (
    normalized === "LARGE" ||
    normalized === "GRANDE" ||
    normalized === "G" ||
    normalized === "GIGANTE"
  ) {
    return DogSize.LARGE;
  }
  return DogSize.MEDIUM;
}

function parseFixedWeekdays(raw: string): number[] {
  if (!raw.trim()) return [];
  const nums = raw
    .split(/[,|\s/]+/)
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 6);
  return Array.from(new Set(nums)).sort((a, b) => a - b);
}

export async function importLegacyCsvAction(formData: FormData): Promise<CsvImportReport> {
  await requireSuperAdminContext();

  const tenantId = String(formData.get("tenantId") ?? "").trim();
  const branchId = String(formData.get("branchId") ?? "").trim();
  const defaultPassword =
    String(formData.get("defaultPassword") ?? "").trim() || "Tutor@2026";
  const file = formData.get("file");

  if (!tenantId || !branchId) {
    return {
      ok: false,
      message: "Selecione a creche e a filial de destino.",
      created: 0,
      updated: 0,
      ignored: 0,
      tutorsCreated: 0,
      dogsCreated: 0,
      dogsUpdated: 0,
      details: [],
    };
  }

  if (defaultPassword.length < 6) {
    return {
      ok: false,
      message: "A senha inicial dos tutores deve ter pelo menos 6 caracteres.",
      created: 0,
      updated: 0,
      ignored: 0,
      tutorsCreated: 0,
      dogsCreated: 0,
      dogsUpdated: 0,
      details: [],
    };
  }

  if (!(file instanceof File) || file.size === 0) {
    return {
      ok: false,
      message: "Envie um arquivo CSV válido.",
      created: 0,
      updated: 0,
      ignored: 0,
      tutorsCreated: 0,
      dogsCreated: 0,
      dogsUpdated: 0,
      details: [],
    };
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      message: "O arquivo CSV excede o limite máximo de 3MB.",
      created: 0,
      updated: 0,
      ignored: 0,
      tutorsCreated: 0,
      dogsCreated: 0,
      dogsUpdated: 0,
      details: [],
    };
  }

  const allowedCsvMime =
    file.type === "" ||
    file.type === "text/csv" ||
    file.type === "text/plain" ||
    file.type === "application/vnd.ms-excel";
  if (!file.name.toLowerCase().endsWith(".csv") || !allowedCsvMime) {
    return {
      ok: false,
      message: "Formato inválido. Envie apenas arquivo .csv.",
      created: 0,
      updated: 0,
      ignored: 0,
      tutorsCreated: 0,
      dogsCreated: 0,
      dogsUpdated: 0,
      details: [],
    };
  }

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, tenantId },
    select: { id: true },
  });

  if (!branch) {
    return {
      ok: false,
      message: "A filial selecionada não pertence à creche informada.",
      created: 0,
      updated: 0,
      ignored: 0,
      tutorsCreated: 0,
      dogsCreated: 0,
      dogsUpdated: 0,
      details: [],
    };
  }

  const rawText = (await file.text()).replace(/^\uFEFF/, "");
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      ok: false,
      message: "O CSV precisa conter o cabeçalho e pelo menos uma linha de dados.",
      created: 0,
      updated: 0,
      ignored: 0,
      tutorsCreated: 0,
      dogsCreated: 0,
      dogsUpdated: 0,
      details: [],
    };
  }

  const headerLine = lines[0];
  const delimiter = headerLine.includes(";") ? ";" : ",";
  const headers = parseCsvLine(headerLine, delimiter).map((h) =>
    h.toLowerCase().replace(/\s+/g, "_")
  );

  const requiredCols = [
    "tutor_nome",
    "tutor_email",
    "tutor_telefone",
    "cao_nome",
  ];
  const missingCols = requiredCols.filter((col) => !headers.includes(col));
  if (missingCols.length > 0) {
    return {
      ok: false,
      message: `Colunas obrigatórias ausentes no CSV: ${missingCols.join(", ")}.`,
      created: 0,
      updated: 0,
      ignored: 0,
      tutorsCreated: 0,
      dogsCreated: 0,
      dogsUpdated: 0,
      details: [],
    };
  }

  const colIndex = (name: string) => headers.indexOf(name);
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  interface GroupedRow {
    lineNumber: number;
    tutorName: string;
    tutorEmail: string;
    tutorPhone: string;
    tutorCpf: string;
    dogName: string;
    dogBreed: string;
    dogSize: DogSize;
    fixedWeekdays: number[];
  }

  const groupedByEmail = new Map<string, GroupedRow[]>();
  const details: string[] = [];
  let ignored = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const row = parseCsvLine(lines[i], delimiter);
    const get = (col: string) => {
      const idx = colIndex(col);
      return idx >= 0 ? (row[idx] ?? "").trim() : "";
    };

    const tutorName = get("tutor_nome");
    const tutorEmail = get("tutor_email").toLowerCase();
    const tutorPhone = get("tutor_telefone");
    const tutorCpf = get("tutor_cpf");
    const dogName = get("cao_nome");
    const dogBreed = get("cao_raca") || "SRD";
    const dogSize = mapDogSize(get("cao_porte"));
    const fixedWeekdays = parseFixedWeekdays(get("dias_fixos"));

    if (!tutorName || !tutorEmail || !tutorEmail.includes("@") || !dogName) {
      ignored += 1;
      details.push(
        `Linha ${i + 1}: ignorada (tutor_nome, tutor_email válido e cao_nome são obrigatórios).`
      );
      continue;
    }

    const list = groupedByEmail.get(tutorEmail) ?? [];
    list.push({
      lineNumber: i + 1,
      tutorName,
      tutorEmail,
      tutorPhone: tutorPhone || "Não informado",
      tutorCpf,
      dogName,
      dogBreed,
      dogSize,
      fixedWeekdays,
    });
    groupedByEmail.set(tutorEmail, list);
  }

  let tutorsCreated = 0;
  let tutorsUpdated = 0;
  let dogsCreated = 0;
  let dogsUpdated = 0;

  for (const [email, rows] of groupedByEmail.entries()) {
    const primaryRow = rows[0];

    // Localiza ou cria User + Tutor para este email no tenant
    let tutor = await prisma.tutor.findFirst({
      where: {
        tenantId,
        email: { equals: email, mode: "insensitive" },
      },
    });

    let linkedUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true, tenantId: true },
    });

    if (!linkedUser) {
      linkedUser = await prisma.user.create({
        data: {
          tenantId,
          name: primaryRow.tutorName,
          email,
          phone: primaryRow.tutorPhone,
          passwordHash,
          role: UserRole.TUTOR,
          jobRoles: [],
          allowedBranchIds: [branchId],
          isActive: true,
        },
        select: { id: true, tenantId: true },
      });
    } else if (linkedUser.tenantId && linkedUser.tenantId !== tenantId) {
      details.push(
        `Tutor ${email}: e-mail já pertence a outro tenant; cadastro de Tutor criado sem sobrescrever acesso global.`
      );
      linkedUser = null;
    }

    if (!tutor) {
      tutor = await prisma.tutor.create({
        data: {
          tenantId,
          branchId,
          userId: linkedUser?.id ?? null,
          name: primaryRow.tutorName,
          email,
          phone: primaryRow.tutorPhone,
          cpf: primaryRow.tutorCpf || null,
        },
      });
      tutorsCreated += 1;
    } else {
      tutor = await prisma.tutor.update({
        where: { id: tutor.id },
        data: {
          name: primaryRow.tutorName,
          phone: primaryRow.tutorPhone || tutor.phone,
          cpf: primaryRow.tutorCpf || tutor.cpf,
          userId: tutor.userId ?? linkedUser?.id ?? null,
        },
      });
      tutorsUpdated += 1;
    }

    // Evita duplicação de cães com mesmo nome na mesma planilha para o mesmo tutor
    const seenDogNames = new Set<string>();

    for (const dogRow of rows) {
      const normalizedDogName = dogRow.dogName.toLowerCase();
      if (seenDogNames.has(normalizedDogName)) {
        ignored += 1;
        details.push(
          `Linha ${dogRow.lineNumber}: cão "${dogRow.dogName}" duplicado na planilha para ${email} — ignorado.`
        );
        continue;
      }
      seenDogNames.add(normalizedDogName);

      const existingLink = await prisma.dogTutorLink.findFirst({
        where: {
          tenantId,
          tutorId: tutor.id,
          dog: {
            name: { equals: dogRow.dogName, mode: "insensitive" },
          },
        },
        include: { dog: true },
      });

      if (existingLink) {
        await prisma.dog.update({
          where: { id: existingLink.dog.id },
          data: {
            breed: dogRow.dogBreed,
            size: dogRow.dogSize,
            fixedWeekdays: dogRow.fixedWeekdays,
          },
        });
        dogsUpdated += 1;
      } else {
        const createdDog = await prisma.dog.create({
          data: {
            tenantId,
            branchId,
            name: dogRow.dogName,
            breed: dogRow.dogBreed,
            size: dogRow.dogSize,
            fixedWeekdays: dogRow.fixedWeekdays,
            hasLunch: true,
            isActive: true,
          },
        });

        await prisma.dogTutorLink.create({
          data: {
            tenantId,
            dogId: createdDog.id,
            tutorId: tutor.id,
            isPrimary: true,
          },
        });
        dogsCreated += 1;
      }
    }
  }

  revalidatePath("/super-admin");
  revalidatePath("/dashboard", "layout");

  return {
    ok: true,
    message: "Importação concluída.",
    created: tutorsCreated + dogsCreated,
    updated: tutorsUpdated + dogsUpdated,
    ignored,
    tutorsCreated,
    dogsCreated,
    dogsUpdated,
    details,
  };
}
