import { redirect } from "next/navigation";
import {
  TutorsClient,
  type TutorListItem,
} from "@/components/dashboard/tutors-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { canManageCadastral, canResetUserPasswords } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function TutoresPage() {
  const ctx = await requireScopedAuthContext();

  if (!canManageCadastral(ctx)) {
    redirect("/dashboard/presenca");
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

  const canManagePasswords = canResetUserPasswords(ctx);

  const tutors: TutorListItem[] = rawTutors.map((t) => ({
    id: t.id,
    userId: t.userId,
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
      userId: c.userId,
      name: c.name,
      email: c.email,
      phone: c.phone,
      relationship: c.relationship,
      hasOwnUser: Boolean(c.userId),
      cpfMasked: c.cpfMasked,
      hasCpf: Boolean(c.cpfEncrypted),
    })),
  }));

  return (
    <TutorsClient tutors={tutors} canManagePasswords={canManagePasswords} />
  );
}
