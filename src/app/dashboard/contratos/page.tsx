import { redirect } from "next/navigation";
import {
  ContractsClient,
  type ContractListItem,
  type ContractTutorOption,
  type PendingAdaptationItem,
} from "@/components/contracts/contracts-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { sanitizeContractHtml } from "@/lib/html-security";
import { extractBranchPricing } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ContratosPage() {
  const ctx = await requireScopedAuthContext();

  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    redirect("/dashboard");
  }

  const [branch, rawPendingAdaptations, rawTutors, rawContracts] =
    await Promise.all([
      prisma.branch.findFirst({
        where: { id: ctx.branchId, tenantId: ctx.tenantId },
      }),
      prisma.attendance.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          modality: "ADAPTATION",
          adaptationReport: { not: null },
          adaptationApprovedAt: null,
        },
        include: {
          dog: {
            include: {
              tutorLinks: {
                include: {
                  tutor: {
                    select: { id: true, name: true, email: true },
                  },
                },
                orderBy: [{ isPrimary: "desc" }],
              },
            },
          },
        },
        orderBy: [{ date: "desc" }, { checkOutAt: "desc" }],
      }),
      prisma.tutor.findMany({
        where: {
          tenantId: ctx.tenantId,
          OR: [
            { branchId: ctx.branchId },
            {
              dogLinks: {
                some: {
                  dog: { branchId: ctx.branchId, isActive: true },
                },
              },
            },
          ],
        },
        orderBy: { name: "asc" },
        include: {
          dogLinks: {
            where: {
              dog: {
                tenantId: ctx.tenantId,
                branchId: ctx.branchId,
                isActive: true,
              },
            },
            include: {
              dog: {
                select: {
                  id: true,
                  name: true,
                  breed: true,
                  fixedWeekdays: true,
                  isActive: true,
                },
              },
            },
          },
          contracts: {
            where: {
              tenantId: ctx.tenantId,
              branchId: ctx.branchId,
              status: "SIGNED",
            },
            select: { id: true },
            take: 1,
          },
        },
      }),
      prisma.contract.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
        },
        include: {
          tutor: {
            select: { name: true, email: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

  if (!branch) {
    redirect("/dashboard");
  }

  const pricing = extractBranchPricing(branch);

  const pendingAdaptations: PendingAdaptationItem[] = rawPendingAdaptations.map(
    (att) => {
      const primaryTutor = att.dog.tutorLinks[0]?.tutor ?? null;
      return {
        attendanceId: att.id,
        dogId: att.dogId,
        dogName: att.dog.name,
        dogBreed: att.dog.breed,
        date: att.date,
        adaptationReport: att.adaptationReport ?? "",
        primaryTutorId: primaryTutor?.id ?? null,
        primaryTutorName: primaryTutor?.name ?? null,
        primaryTutorEmail: primaryTutor?.email ?? null,
      };
    }
  );

  const tutorOptions: ContractTutorOption[] = rawTutors.map((t) => ({
    id: t.id,
    name: t.name,
    email: t.email,
    phone: t.phone,
    exemptFromServiceFees: t.exemptFromServiceFees,
    hasSignedContract: t.contracts.length > 0,
    dogs: t.dogLinks.map((l) => l.dog),
  }));

  const contracts: ContractListItem[] = rawContracts.map((c) => ({
    id: c.id,
    tutorId: c.tutorId,
    tutorName: c.tutor.name,
    tutorEmail: c.tutor.email,
    type: c.type,
    title: c.title,
    contentHtml: sanitizeContractHtml(c.contentHtml),
    monthlyAmount: Number(c.monthlyAmount),
    status: c.status,
    signedAt: c.signedAt ? c.signedAt.toISOString() : null,
    signedIp: c.signedIp,
    createdAt: c.createdAt.toISOString(),
  }));

  return (
    <ContractsClient
      tenantName={ctx.tenant.name}
      branchName={branch.name}
      pricing={pricing}
      pendingAdaptations={pendingAdaptations}
      tutorOptions={tutorOptions}
      contracts={contracts}
    />
  );
}
