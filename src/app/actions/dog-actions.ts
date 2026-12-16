"use server";

import { revalidatePath } from "next/cache";
import { ContractType, DogSize } from "@prisma/client";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import {
  generateDaycareScheduleAddendum,
  generateInitialOrDogAddendumContract,
} from "@/lib/contracts";
import {
  CADASTRAL_FORBIDDEN_MESSAGE,
  canManageCadastral,
  canManageVaccines,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_UPLOAD_MIMES,
  MAX_UPLOAD_BYTES,
  validateDataUrlUpload,
} from "@/lib/upload-security";

export interface DogActionResult {
  ok: boolean;
  message: string;
  generatedContract?: {
    id: string;
    type: ContractType;
  } | null;
  generatedAddendum?: {
    id: string;
  } | null;
}

const saveDogSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Informe o nome do cão."),
  breed: z.string().trim().min(1, "Informe a raça do cão."),
  size: z.nativeEnum(DogSize),
  birthDate: z.string().trim().optional().nullable(),
  photoUrl: z.string().trim().optional(),
  allergies: z.string().trim().optional(),
  fixedWeekdays: z.array(z.number().int().min(1).max(6)).default([]),
  hasBreakfast: z.boolean().default(false),
  hasLunch: z.boolean().default(true),
  hasDinner: z.boolean().default(false),
  feedingInstructions: z.string().trim().optional(),
  tutorIds: z
    .array(z.string().min(1))
    .min(1, "Vincule pelo menos um tutor ao cão."),
  isActive: z.boolean().default(true),
});

const addVaccineSchema = z.object({
  dogId: z.string().min(1),
  name: z.string().trim().min(2, "Informe o nome da vacina."),
  appliedAt: z.string().min(1, "Informe a data de aplicação."),
  expiresAt: z.string().min(1, "Informe a data de validade."),
  proofUrl: z.string().trim().optional(),
  verifiedByVet: z.boolean().default(false),
});

export async function saveDogAction(
  payload: z.infer<typeof saveDogSchema>
): Promise<DogActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageCadastral(ctx)) {
    return { ok: false, message: CADASTRAL_FORBIDDEN_MESSAGE };
  }

  const parsed = saveDogSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;
  const { tenantId, branchId } = ctx;

  const photoCheck = validateDataUrlUpload(data.photoUrl, {
    allowedMimes: ALLOWED_IMAGE_MIMES,
    maxBytes: MAX_UPLOAD_BYTES,
    allowHttps: true,
    allowRelativePath: true,
  });
  if (!photoCheck.ok) {
    return { ok: false, message: photoCheck.message };
  }

  const uniqueTutorIds = Array.from(new Set(data.tutorIds));

  // Valida que todos os tutores pertencem ao mesmo tenant
  const validTutors = await prisma.tutor.findMany({
    where: {
      tenantId,
      id: { in: uniqueTutorIds },
    },
    select: { id: true },
  });

  if (validTutors.length !== uniqueTutorIds.length) {
    return {
      ok: false,
      message: "Um ou mais tutores selecionados não pertencem a esta creche.",
    };
  }

  const uniqueWeekdays = Array.from(new Set(data.fixedWeekdays)).sort(
    (a, b) => a - b
  );

  let parsedBirthDate: Date | null = null;
  if (data.birthDate) {
    const cleanDate = data.birthDate.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      return { ok: false, message: "Data de nascimento inválida." };
    }
    const dt = new Date(`${cleanDate}T12:00:00-03:00`);
    if (Number.isNaN(dt.getTime())) {
      return { ok: false, message: "Data de nascimento inválida." };
    }
    parsedBirthDate = dt;
  }

  if (!data.id) {
    const createdDog = await prisma.$transaction(async (tx) => {
      const dog = await tx.dog.create({
        data: {
          tenantId,
          branchId,
          name: data.name,
          breed: data.breed,
          size: data.size,
          birthDate: parsedBirthDate,
          photoUrl: photoCheck.value,
          allergies: data.allergies || null,
          fixedWeekdays: uniqueWeekdays,
          hasBreakfast: data.hasBreakfast,
          hasLunch: data.hasLunch,
          hasDinner: data.hasDinner,
          feedingInstructions: data.feedingInstructions || null,
          isActive: data.isActive,
        },
      });

      await tx.dogTutorLink.createMany({
        data: uniqueTutorIds.map((tutorId, idx) => ({
          tenantId,
          dogId: dog.id,
          tutorId,
          isPrimary: idx === 0,
        })),
      });

      return dog;
    });

    const generated = await generateInitialOrDogAddendumContract({
      tenantId,
      branchId,
      tutorId: uniqueTutorIds[0],
      dogId: createdDog.id,
      createdByUserId: ctx.userId,
    });

    revalidatePath("/dashboard/caes");
    revalidatePath("/dashboard/tutores");
    revalidatePath("/dashboard/contratos");
    revalidatePath("/dashboard");
    revalidatePath("/tutor");
    return {
      ok: true,
      message: generated
        ? "Cão cadastrado e Contrato/Aditivo gerado automaticamente para assinatura do tutor!"
        : "Cão cadastrado com sucesso.",
      generatedContract: generated
        ? { id: generated.id, type: generated.type }
        : null,
    };
  }

  const existingDog = await prisma.dog.findFirst({
    where: {
      id: data.id,
      tenantId,
      branchId,
    },
    select: {
      id: true,
      fixedWeekdays: true,
    },
  });

  if (!existingDog) {
    return { ok: false, message: "Cão não encontrado nesta filial." };
  }

  const previousWeekdays = Array.from(new Set(existingDog.fixedWeekdays)).sort(
    (a, b) => a - b
  );
  const fixedWeekdaysChanged =
    previousWeekdays.length !== uniqueWeekdays.length ||
    previousWeekdays.some((d, idx) => d !== uniqueWeekdays[idx]);

  await prisma.$transaction(async (tx) => {
    await tx.dog.update({
      where: { id: existingDog.id },
      data: {
        name: data.name,
        breed: data.breed,
        size: data.size,
        birthDate: parsedBirthDate,
        photoUrl: photoCheck.value,
        allergies: data.allergies || null,
        fixedWeekdays: uniqueWeekdays,
        hasBreakfast: data.hasBreakfast,
        hasLunch: data.hasLunch,
        hasDinner: data.hasDinner,
        feedingInstructions: data.feedingInstructions || null,
        isActive: data.isActive,
      },
    });

    await tx.dogTutorLink.deleteMany({
      where: { tenantId, dogId: existingDog.id },
    });

    await tx.dogTutorLink.createMany({
      data: uniqueTutorIds.map((tutorId, idx) => ({
        tenantId,
        dogId: existingDog.id,
        tutorId,
        isPrimary: idx === 0,
      })),
    });
  });

  let generatedAddendum: DogActionResult["generatedAddendum"] = null;
  if (fixedWeekdaysChanged && data.isActive) {
    const generated = await generateDaycareScheduleAddendum({
      tenantId,
      branchId,
      tutorId: uniqueTutorIds[0],
      dogId: existingDog.id,
      previousWeekdays,
      newWeekdays: uniqueWeekdays,
      updatedByUserId: ctx.userId,
    });
    if (generated) {
      generatedAddendum = { id: generated.id };
    }
  }

  revalidatePath("/dashboard/caes");
  revalidatePath("/dashboard/tutores");
  revalidatePath("/dashboard/contratos");
  revalidatePath("/dashboard");
  revalidatePath("/tutor");
  return {
    ok: true,
    message: generatedAddendum
      ? "Dias fixos atualizados e Aditivo Contratual gerado automaticamente para assinatura do tutor!"
      : "Cadastro do cão atualizado com sucesso.",
    generatedAddendum,
  };
}

export async function addVaccineRecordAction(
  payload: z.infer<typeof addVaccineSchema>
): Promise<DogActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageVaccines(ctx)) {
    return {
      ok: false,
      message:
        "Apenas perfis Administrativo, Veterinário(a), Gerente ou Administrador podem lançar vacinas.",
    };
  }

  const parsed = addVaccineSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;
  const proofCheck = validateDataUrlUpload(data.proofUrl, {
    allowedMimes: ALLOWED_UPLOAD_MIMES,
    maxBytes: MAX_UPLOAD_BYTES,
    allowHttps: true,
  });
  if (!proofCheck.ok) {
    return { ok: false, message: proofCheck.message };
  }

  const dog = await prisma.dog.findFirst({
    where: {
      id: data.dogId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    select: { id: true },
  });

  if (!dog) {
    return { ok: false, message: "Cão não encontrado nesta filial." };
  }

  const canVerifyAsVet = canManageVaccines(ctx);

  const appliedAt = new Date(`${data.appliedAt}T12:00:00Z`);
  const expiresAt = new Date(`${data.expiresAt}T12:00:00Z`);

  if (Number.isNaN(appliedAt.getTime()) || Number.isNaN(expiresAt.getTime())) {
    return { ok: false, message: "Datas de vacina inválidas." };
  }

  await prisma.vaccineRecord.create({
    data: {
      tenantId: ctx.tenantId,
      dogId: dog.id,
      name: data.name,
      appliedAt,
      expiresAt,
      proofUrl: proofCheck.value,
      verifiedByVet: canVerifyAsVet ? data.verifiedByVet : false,
    },
  });

  revalidatePath("/dashboard/caes");
  revalidatePath("/tutor");
  return { ok: true, message: "Vacina adicionada à carteira." };
}

export async function toggleVaccineVetVerificationAction(
  vaccineId: string,
  verified: boolean
): Promise<DogActionResult> {
  const ctx = await requireScopedAuthContext();
  const canVerifyAsVet = canManageVaccines(ctx);

  if (!canVerifyAsVet) {
    return {
      ok: false,
      message: "Apenas Veterinário(a) ou Admin/Gerente pode conferir vacinas.",
    };
  }

  const record = await prisma.vaccineRecord.findFirst({
    where: {
      id: vaccineId,
      tenantId: ctx.tenantId,
      dog: { branchId: ctx.branchId },
    },
    select: { id: true },
  });

  if (!record) {
    return { ok: false, message: "Registro de vacina não encontrado." };
  }

  await prisma.vaccineRecord.update({
    where: { id: record.id },
    data: { verifiedByVet: verified },
  });

  revalidatePath("/dashboard/caes");
  revalidatePath("/tutor");
  return {
    ok: true,
    message: verified
      ? "Vacina conferida pelo veterinário."
      : "Conferência veterinária removida.",
  };
}

export async function deleteVaccineRecordAction(
  vaccineId: string
): Promise<DogActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageVaccines(ctx)) {
    return {
      ok: false,
      message:
        "Apenas perfis Administrativo, Veterinário(a), Gerente ou Administrador podem remover vacinas.",
    };
  }

  const record = await prisma.vaccineRecord.findFirst({
    where: {
      id: vaccineId,
      tenantId: ctx.tenantId,
      dog: { branchId: ctx.branchId },
    },
    select: { id: true },
  });

  if (!record) {
    return { ok: false, message: "Vacina não encontrada." };
  }

  await prisma.vaccineRecord.delete({ where: { id: record.id } });

  revalidatePath("/dashboard/caes");
  revalidatePath("/tutor");
  return { ok: true, message: "Registro de vacina removido." };
}
