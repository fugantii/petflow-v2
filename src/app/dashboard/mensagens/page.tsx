import { redirect } from "next/navigation";
import {
  MessagesClient,
  type AnnouncementItem,
  type DirectMessageItem,
  type MessagesTutorSummary,
} from "@/components/messages/messages-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function DashboardMensagensPage({
  searchParams,
}: {
  searchParams?: Promise<{ tutorId?: string }>;
}) {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR" && !ctx.isSuperAdmin) {
    redirect("/tutor");
  }

  const resolvedSearchParams = searchParams ? await searchParams : {};
  const initialTutorId = resolvedSearchParams.tutorId ?? null;
  const canManage = isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin);

  const [rawTutors, rawDirectMessages, rawAnnouncements] = await Promise.all([
    prisma.tutor.findMany({
      where: {
        tenantId: ctx.tenantId,
        OR: [
          { branchId: ctx.branchId },
          {
            dogLinks: {
              some: {
                dog: { tenantId: ctx.tenantId, branchId: ctx.branchId, isActive: true },
              },
            },
          },
        ],
      },
      include: {
        dogLinks: {
          where: {
            dog: { tenantId: ctx.tenantId, branchId: ctx.branchId, isActive: true },
          },
          include: {
            dog: { select: { name: true } },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.message.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        channel: "TUTOR_DIRECT",
        tutorId: { not: null },
      },
      include: {
        sender: { select: { role: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 400,
    }),
    prisma.message.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        channel: "ANNOUNCEMENT",
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  const lastMessageByTutorId = new Map<
    string,
    { createdAt: string; content: string }
  >();
  const unreadCountByTutorId = new Map<string, number>();
  for (const msg of rawDirectMessages) {
    if (!msg.tutorId) continue;
    lastMessageByTutorId.set(msg.tutorId, {
      createdAt: msg.createdAt.toISOString(),
      content: msg.content,
    });
    if (msg.sender.role === "TUTOR" && msg.readByStaffAt === null) {
      unreadCountByTutorId.set(
        msg.tutorId,
        (unreadCountByTutorId.get(msg.tutorId) ?? 0) + 1
      );
    }
  }

  const tutors: MessagesTutorSummary[] = rawTutors
    .map((t) => {
      const last = lastMessageByTutorId.get(t.id);
      return {
        id: t.id,
        name: t.name,
        phone: t.phone,
        dogNames: t.dogLinks.map((dl) => dl.dog.name),
        lastMessageAt: last?.createdAt ?? null,
        lastMessagePreview: last?.content ?? null,
        unreadCount: unreadCountByTutorId.get(t.id) ?? 0,
      };
    })
    .sort((a, b) => {
      if (a.unreadCount > 0 && b.unreadCount === 0) return -1;
      if (a.unreadCount === 0 && b.unreadCount > 0) return 1;
      if (a.lastMessageAt && b.lastMessageAt) {
        return b.lastMessageAt.localeCompare(a.lastMessageAt);
      }
      if (a.lastMessageAt) return -1;
      if (b.lastMessageAt) return 1;
      return a.name.localeCompare(b.name, "pt-BR");
    });

  const directMessages: DirectMessageItem[] = rawDirectMessages
    .filter((m) => Boolean(m.tutorId))
    .map((m) => ({
      id: m.id,
      tutorId: m.tutorId as string,
      senderUserId: m.senderUserId,
      senderName: m.senderName,
      isFromStaff: m.sender.role !== "TUTOR",
      content: m.content,
      attachmentUrl: m.attachmentUrl,
      createdAt: m.createdAt.toISOString(),
    }));

  const announcements: AnnouncementItem[] = rawAnnouncements.map((a) => ({
    id: a.id,
    senderUserId: a.senderUserId,
    senderName: a.senderName,
    content: a.content,
    attachmentUrl: a.attachmentUrl,
    createdAt: a.createdAt.toISOString(),
  }));

  return (
    <MessagesClient
      branchName={ctx.activeBranch.name}
      currentUserId={ctx.userId}
      canManage={canManage}
      initialTutorId={initialTutorId}
      tutors={tutors}
      directMessages={directMessages}
      announcements={announcements}
    />
  );
}
