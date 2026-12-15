"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export interface NescauActionResult {
  ok: boolean;
  message: string;
}

const knowledgeSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Informe um título com pelo menos 3 caracteres.")
    .max(140, "Título muito longo."),
  category: z.string().trim().min(2, "Selecione uma categoria.").max(50),
  content: z
    .string()
    .trim()
    .min(5, "Descreva a regra ou orientação.")
    .max(4000, "Conteúdo muito longo."),
  branchId: z.string().trim().nullable().optional(),
  isActive: z.boolean().optional(),
});

const DEFAULT_KNOWLEDGE_EXAMPLES = [
  {
    category: "Horários",
    title: "Horário de funcionamento, entrada e retirada",
    content:
      "Funcionamos de segunda a sexta-feira das 07h30 às 19h00. Recomendamos a chegada até 09h30 para aproveitamento das atividades. Após o horário de fechamento, aplica-se a regra de tolerância e taxa por bloco da filial.",
  },
  {
    category: "Regras",
    title: "Vacinas obrigatórias e política de faltas/reposição",
    content:
      "Todos os cães devem estar com V8/V10, Antirrábica, Gripe Canina, vermífugo e antipulgas em dia. Faltas avisadas com antecedência mínima de 24h podem ser repostas dentro do mês vigente conforme disponibilidade.",
  },
  {
    category: "Adaptação",
    title: "Como funciona a avaliação de adaptação",
    content:
      "Antes da matrícula fixa ou hospedagem, realizamos um período de adaptação monitorado para avaliar sociabilidade, conforto no pátio e rotina alimentar, com relatório aprovado pela veterinária ou gerência.",
  },
];

async function validateBranchBelongsToTenant(
  tenantId: string,
  branchId: string | null | undefined
): Promise<string | null> {
  if (!branchId) return null;
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, tenantId },
    select: { id: true },
  });
  return branch ? branch.id : null;
}

export async function createNescauKnowledgeAction(
  payload: z.infer<typeof knowledgeSchema>
): Promise<NescauActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return {
      ok: false,
      message: "Apenas administradores e gerentes podem treinar a nescAU.",
    };
  }

  const parsed = knowledgeSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const validBranchId = await validateBranchBelongsToTenant(
    ctx.tenantId,
    parsed.data.branchId
  );

  await prisma.nescauKnowledge.create({
    data: {
      tenantId: ctx.tenantId,
      branchId: validBranchId,
      title: parsed.data.title,
      category: parsed.data.category,
      content: parsed.data.content,
      isActive: parsed.data.isActive ?? true,
    },
  });

  revalidatePath("/dashboard/nescau");
  return { ok: true, message: "Conhecimento salvo para a nescAU!" };
}

export async function updateNescauKnowledgeAction(
  id: string,
  payload: z.infer<typeof knowledgeSchema>
): Promise<NescauActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return {
      ok: false,
      message: "Apenas administradores e gerentes podem editar regras da nescAU.",
    };
  }

  const parsed = knowledgeSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const existing = await prisma.nescauKnowledge.findFirst({
    where: { id, tenantId: ctx.tenantId },
    select: { id: true },
  });

  if (!existing) {
    return { ok: false, message: "Item de treinamento não encontrado." };
  }

  const validBranchId = await validateBranchBelongsToTenant(
    ctx.tenantId,
    parsed.data.branchId
  );

  await prisma.nescauKnowledge.update({
    where: { id: existing.id },
    data: {
      branchId: validBranchId,
      title: parsed.data.title,
      category: parsed.data.category,
      content: parsed.data.content,
      isActive: parsed.data.isActive ?? true,
    },
  });

  revalidatePath("/dashboard/nescau");
  return { ok: true, message: "Regra atualizada com sucesso!" };
}

export async function toggleNescauKnowledgeAction(
  id: string,
  isActive: boolean
): Promise<NescauActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para alterar este item." };
  }

  const existing = await prisma.nescauKnowledge.findFirst({
    where: { id, tenantId: ctx.tenantId },
    select: { id: true },
  });

  if (!existing) {
    return { ok: false, message: "Item não encontrado." };
  }

  await prisma.nescauKnowledge.update({
    where: { id: existing.id },
    data: { isActive },
  });

  revalidatePath("/dashboard/nescau");
  return {
    ok: true,
    message: isActive ? "Item ativado na nescAU." : "Item pausado na nescAU.",
  };
}

export async function deleteNescauKnowledgeAction(
  id: string
): Promise<NescauActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para excluir este item." };
  }

  const existing = await prisma.nescauKnowledge.findFirst({
    where: { id, tenantId: ctx.tenantId },
    select: { id: true },
  });

  if (!existing) {
    return { ok: false, message: "Item não encontrado." };
  }

  await prisma.nescauKnowledge.delete({
    where: { id: existing.id },
  });

  revalidatePath("/dashboard/nescau");
  return { ok: true, message: "Item removido da base da nescAU." };
}

export async function seedDefaultNescauKnowledgeAction(): Promise<NescauActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para carregar exemplos." };
  }

  const existingItems = await prisma.nescauKnowledge.findMany({
    where: { tenantId: ctx.tenantId },
    select: { title: true },
  });
  const existingTitles = new Set(
    existingItems.map((item) => item.title.toLowerCase())
  );

  const toCreate = DEFAULT_KNOWLEDGE_EXAMPLES.filter(
    (ex) => !existingTitles.has(ex.title.toLowerCase())
  );

  if (toCreate.length === 0) {
    return {
      ok: true,
      message: "Os exemplos padrão já estão carregados nesta creche.",
    };
  }

  await prisma.nescauKnowledge.createMany({
    data: toCreate.map((item) => ({
      tenantId: ctx.tenantId,
      branchId: null,
      category: item.category,
      title: item.title,
      content: item.content,
      isActive: true,
    })),
  });

  revalidatePath("/dashboard/nescau");
  return {
    ok: true,
    message: `${toCreate.length} exemplo(s) padrão carregado(s) com sucesso!`,
  };
}
