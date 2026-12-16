"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  requireAuthContext,
  requireScopedAuthContext,
} from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_IMAGE_MIMES,
  MAX_UPLOAD_BYTES,
  validateDataUrlUpload,
} from "@/lib/upload-security";

export interface MessageActionResult {
  ok: boolean;
  message: string;
}

const attachmentSchema = z
  .string()
  .max(4_500_000, "Imagem muito grande. Use um arquivo menor (máximo 3MB).")
  .optional()
  .nullable();

function validateMessageAttachment(
  rawUrl: string | null | undefined
): { ok: true; value: string | null } | { ok: false; message: string } {
  const res = validateDataUrlUpload(rawUrl, {
    allowedMimes: ALLOWED_IMAGE_MIMES,
    maxBytes: MAX_UPLOAD_BYTES,
    allowHttps: true,
  });
  if (!res.ok) {
    return { ok: false, message: res.message };
  }
  return { ok: true, value: res.value };
}

const directMessageStaffSchema = z.object({
  tutorId: z.string().min(1, "Selecione um tutor."),
  content: z.string().trim().max(3000, "Mensagem muito longa."),
  attachmentUrl: attachmentSchema,
});

const announcementOrNoteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Escreva o conteúdo da mensagem.")
    .max(3000, "Mensagem muito longa."),
  attachmentUrl: attachmentSchema,
});

const tutorDirectMessageSchema = z.object({
  tutorId: z.string().min(1).optional(),
  content: z.string().trim().max(3000, "Mensagem muito longa."),
  attachmentUrl: attachmentSchema,
});

export async function sendDirectMessageStaffAction(
  payload: z.infer<typeof directMessageStaffSchema>
): Promise<MessageActionResult> {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR" && !ctx.isSuperAdmin) {
    return { ok: false, message: "Acesso restrito à equipe da unidade." };
  }

  const parsed = directMessageStaffSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados da mensagem inválidos.",
    };
  }

  const { tutorId, content, attachmentUrl } = parsed.data;
  const attachmentCheck = validateMessageAttachment(attachmentUrl);
  if (!attachmentCheck.ok) {
    return { ok: false, message: attachmentCheck.message };
  }
  const safeAttachmentUrl = attachmentCheck.value;
  if (!content && !safeAttachmentUrl) {
    return {
      ok: false,
      message: "Digite uma mensagem ou anexe uma imagem para enviar.",
    };
  }

  const tutor = await prisma.tutor.findFirst({
    where: {
      id: tutorId,
      tenantId: ctx.tenantId,
      OR: [
        { branchId: ctx.branchId },
        {
          dogLinks: {
            some: {
              dog: { tenantId: ctx.tenantId, branchId: ctx.branchId },
            },
          },
        },
      ],
    },
    select: { id: true, name: true },
  });

  if (!tutor) {
    return {
      ok: false,
      message: "Tutor não encontrado nesta filial.",
    };
  }

  await prisma.message.create({
    data: {
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      channel: "TUTOR_DIRECT",
      tutorId: tutor.id,
      senderUserId: ctx.userId,
      senderName: ctx.name,
      content: content || "📷 Imagem enviada",
      attachmentUrl: safeAttachmentUrl,
      readByStaffAt: new Date(),
      readByTutorAt: null,
    },
  });

  revalidatePath("/dashboard/mensagens");
  revalidatePath("/tutor");
  return { ok: true, message: `Mensagem enviada para ${tutor.name}.` };
}

export async function publishAnnouncementAction(
  payload: z.infer<typeof announcementOrNoteSchema>
): Promise<MessageActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return {
      ok: false,
      message: "Apenas administradores e gerentes podem publicar avisos gerais.",
    };
  }

  const parsed = announcementOrNoteSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados do aviso inválidos.",
    };
  }

  const attachmentCheck = validateMessageAttachment(parsed.data.attachmentUrl);
  if (!attachmentCheck.ok) {
    return { ok: false, message: attachmentCheck.message };
  }

  await prisma.message.create({
    data: {
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      channel: "ANNOUNCEMENT",
      tutorId: null,
      senderUserId: ctx.userId,
      senderName: ctx.name,
      content: parsed.data.content,
      attachmentUrl: attachmentCheck.value,
    },
  });

  revalidatePath("/dashboard/mensagens");
  revalidatePath("/tutor");
  return { ok: true, message: "Aviso publicado no Mural da filial." };
}

export async function sendStaffInternalNoteAction(
  payload: z.infer<typeof announcementOrNoteSchema>
): Promise<MessageActionResult> {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR" && !ctx.isSuperAdmin) {
    return {
      ok: false,
      message: "Recados internos são exclusivos para a equipe da filial.",
    };
  }

  const parsed = announcementOrNoteSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados do recado inválidos.",
    };
  }

  const attachmentCheck = validateMessageAttachment(parsed.data.attachmentUrl);
  if (!attachmentCheck.ok) {
    return { ok: false, message: attachmentCheck.message };
  }

  await prisma.message.create({
    data: {
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      channel: "STAFF_INTERNAL",
      tutorId: null,
      senderUserId: ctx.userId,
      senderName: ctx.name,
      content: parsed.data.content,
      attachmentUrl: attachmentCheck.value,
    },
  });

  revalidatePath("/dashboard/recados");
  return { ok: true, message: "Recado interno registrado para a equipe." };
}

export async function deleteBoardMessageAction(
  messageId: string
): Promise<MessageActionResult> {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR" && !ctx.isSuperAdmin) {
    return { ok: false, message: "Sem permissão para remover mensagens." };
  }

  const existing = await prisma.message.findFirst({
    where: {
      id: messageId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      channel: { in: ["ANNOUNCEMENT", "STAFF_INTERNAL"] },
    },
    select: { id: true, senderUserId: true, channel: true },
  });

  if (!existing) {
    return { ok: false, message: "Mensagem não encontrada nesta filial." };
  }

  const canManage = isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin);
  if (!canManage && existing.senderUserId !== ctx.userId) {
    return {
      ok: false,
      message: "Você só pode excluir recados publicados por você.",
    };
  }

  await prisma.message.delete({
    where: { id: existing.id },
  });

  revalidatePath("/dashboard/mensagens");
  revalidatePath("/dashboard/recados");
  revalidatePath("/tutor");
  return { ok: true, message: "Registro removido com sucesso." };
}

export async function sendTutorDirectMessageAction(
  payload: z.infer<typeof tutorDirectMessageSchema>
): Promise<MessageActionResult> {
  const ctx = await requireAuthContext();
  const canAccessTutorPortal =
    ctx.role === "TUTOR" ||
    ctx.isAlsoTutor ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!canAccessTutorPortal || !ctx.tenantId) {
    return { ok: false, message: "Acesso restrito ao Portal do Tutor." };
  }

  const parsed = tutorDirectMessageSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Mensagem inválida.",
    };
  }

  const { tutorId, content, attachmentUrl } = parsed.data;
  const attachmentCheck = validateMessageAttachment(attachmentUrl);
  if (!attachmentCheck.ok) {
    return { ok: false, message: attachmentCheck.message };
  }
  const safeAttachmentUrl = attachmentCheck.value;
  if (!content && !safeAttachmentUrl) {
    return {
      ok: false,
      message: "Digite uma mensagem ou selecione uma imagem.",
    };
  }

  const [directTutor, coTutorLinks] = await Promise.all([
    prisma.tutor.findFirst({
      where: { tenantId: ctx.tenantId, userId: ctx.userId },
      select: { id: true, branchId: true },
    }),
    prisma.coTutor.findMany({
      where: { tenantId: ctx.tenantId, userId: ctx.userId },
      select: {
        tutorId: true,
        tutor: { select: { id: true, branchId: true } },
      },
    }),
  ]);

  const allowedTutors = new Map<string, { id: string; branchId: string }>();
  if (directTutor) {
    allowedTutors.set(directTutor.id, directTutor);
  }
  for (const link of coTutorLinks) {
    allowedTutors.set(link.tutor.id, link.tutor);
  }

  const targetTutor = tutorId
    ? allowedTutors.get(tutorId)
    : directTutor ?? Array.from(allowedTutors.values())[0];

  if (!targetTutor) {
    return {
      ok: false,
      message: "Perfil de tutor não encontrado para enviar mensagens.",
    };
  }

  await prisma.message.create({
    data: {
      tenantId: ctx.tenantId,
      branchId: targetTutor.branchId,
      channel: "TUTOR_DIRECT",
      tutorId: targetTutor.id,
      senderUserId: ctx.userId,
      senderName: ctx.name,
      content: content || "📷 Imagem enviada",
      attachmentUrl: safeAttachmentUrl,
      readByStaffAt: null,
      readByTutorAt: new Date(),
    },
  });

  revalidatePath("/tutor");
  revalidatePath("/dashboard/mensagens");
  return { ok: true, message: "Mensagem enviada para a equipe da creche." };
}
