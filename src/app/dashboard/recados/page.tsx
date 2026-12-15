import { redirect } from "next/navigation";
import {
  StaffNotesClient,
  type StaffInternalNoteItem,
} from "@/components/messages/staff-notes-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { JOB_ROLE_LABELS, isManagementRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function DashboardRecadosPage() {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR" && !ctx.isSuperAdmin) {
    redirect("/tutor");
  }

  const canManage = isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin);

  const rawNotes = await prisma.message.findMany({
    where: {
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      channel: "STAFF_INTERNAL",
    },
    include: {
      sender: {
        select: { jobRoles: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 80,
  });

  const notes: StaffInternalNoteItem[] = rawNotes.map((n) => ({
    id: n.id,
    senderUserId: n.senderUserId,
    senderName: n.senderName,
    senderRolesLabel: n.sender.jobRoles
      .map((jr) => JOB_ROLE_LABELS[jr] ?? jr)
      .join(" / "),
    content: n.content,
    attachmentUrl: n.attachmentUrl,
    createdAt: n.createdAt.toISOString(),
  }));

  return (
    <StaffNotesClient
      branchName={ctx.activeBranch.name}
      currentUserId={ctx.userId}
      canManage={canManage}
      notes={notes}
    />
  );
}
