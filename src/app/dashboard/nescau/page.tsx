import { redirect } from "next/navigation";
import {
  NescauTrainingClient,
  type NescauKnowledgeItem,
} from "@/components/nescau/nescau-training-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function DashboardNescauPage() {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    redirect("/dashboard");
  }

  const rawItems = await prisma.nescauKnowledge.findMany({
    where: {
      tenantId: ctx.tenantId,
    },
    include: {
      branch: {
        select: { name: true },
      },
    },
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
  });

  const items: NescauKnowledgeItem[] = rawItems.map((row) => ({
    id: row.id,
    branchId: row.branchId,
    branchName: row.branch?.name ?? null,
    title: row.title,
    content: row.content,
    category: row.category,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  }));

  return (
    <NescauTrainingClient
      tenantName={ctx.tenant.name}
      activeBranchId={ctx.branchId}
      activeBranchName={ctx.activeBranch.name}
      branches={ctx.allowedBranches.map((b) => ({ id: b.id, name: b.name }))}
      items={items}
    />
  );
}
