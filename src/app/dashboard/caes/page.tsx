import { redirect } from "next/navigation";
import {
  DogsClient,
  type DogListItem,
  type DogTutorOption,
} from "@/components/dashboard/dogs-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import {
  canManageCadastral,
  canManageOperationsAdmin,
  canManageVaccines,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function CaesPage() {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR" && !ctx.isSuperAdmin) {
    redirect("/tutor");
  }
  if (!canManageVaccines(ctx)) {
    redirect("/dashboard/presenca");
  }

  const [rawDogs, rawTutors, signedContracts] = await Promise.all([
    prisma.dog.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: {
        tutorLinks: {
          include: {
            tutor: {
              select: { id: true, name: true },
            },
          },
        },
        vaccineRecords: {
          orderBy: { expiresAt: "desc" },
        },
      },
    }),
    prisma.tutor.findMany({
      where: {
        tenantId: ctx.tenantId,
        OR: [{ branchId: ctx.branchId }, { isStaffOrPartnerBenefit: true }],
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        isStaffOrPartnerBenefit: true,
      },
    }),
    prisma.contract.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: "SIGNED",
      },
      select: { tutorId: true },
      distinct: ["tutorId"],
    }),
  ]);

  const signedTutorSet = new Set(signedContracts.map((c) => c.tutorId));

  const dogs: DogListItem[] = rawDogs.map((d) => ({
    id: d.id,
    name: d.name,
    breed: d.breed,
    size: d.size,
    birthDate: d.birthDate ? d.birthDate.toISOString().slice(0, 10) : null,
    photoUrl: d.photoUrl,
    allergies: d.allergies,
    feedingInstructions: d.feedingInstructions,
    hasBreakfast: d.hasBreakfast,
    hasLunch: d.hasLunch,
    hasDinner: d.hasDinner,
    fixedWeekdays: d.fixedWeekdays,
    isActive: d.isActive,
    hasSignedContract: d.tutorLinks.some((tl) =>
      signedTutorSet.has(tl.tutor.id)
    ),
    tutors: d.tutorLinks.map((tl) => ({
      id: tl.tutor.id,
      name: tl.tutor.name,
      isPrimary: tl.isPrimary,
    })),
    vaccines: d.vaccineRecords.map((v) => ({
      id: v.id,
      name: v.name,
      appliedAt: v.appliedAt.toISOString(),
      expiresAt: v.expiresAt.toISOString(),
      proofUrl: v.proofUrl,
      verifiedByVet: v.verifiedByVet,
    })),
  }));

  const tutorOptions: DogTutorOption[] = rawTutors;
  const canEditDogs = canManageCadastral(ctx);
  const canManageContracts = canManageOperationsAdmin(ctx);
  const canVerifyVet = canManageVaccines(ctx);

  return (
    <DogsClient
      dogs={dogs}
      tutorOptions={tutorOptions}
      canVerifyVet={canVerifyVet}
      canManageContracts={canManageContracts}
      canEditDogs={canEditDogs}
    />
  );
}
