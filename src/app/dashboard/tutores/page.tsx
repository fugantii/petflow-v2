import { redirect } from "next/navigation";
import {
  TutorsClient,
  type TutorListItem,
} from "@/components/dashboard/tutors-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export default async function TutoresPage() {
  const ctx = await requireScopedAuthContext();

  const canViewTutors =
    isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin) ||
    ctx.jobRoles.includes("VET") ||
    ctx.jobRoles.includes("MONITOR");

  if (!canViewTutors) {
    redirect("/dashboard");
  }

  const rawTutors = await prisma.tutor.findMany({
    where: {
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    orderBy: { name: "asc" },
    include: {
      coTutors: {
        orderBy: { name: "asc" },
      },
      _count: {
        select: { dogLinks: true },
      },
    },
  });

  const tutors: TutorListItem[] = rawTutors.map((t) => ({
    id: t.id,
    name: t.name,
    email: t.email,
    phone: t.phone,
    cpf: t.cpf,
    address: t.address,
    authorizedPickups: t.authorizedPickups,
    isStaffOrPartnerBenefit: t.isStaffOrPartnerBenefit,
    exemptFromServiceFees: t.exemptFromServiceFees,
    dogsCount: t._count.dogLinks,
    coTutors: t.coTutors.map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      phone: c.phone,
      relationship: c.relationship,
      hasOwnUser: Boolean(c.userId),
    })),
  }));

  return <TutorsClient tutors={tutors} />;
}
