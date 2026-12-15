import { redirect } from "next/navigation";
import {
  MedicationClient,
  type MedicationDoseItem,
} from "@/components/attendance/medication-client";
import { requireAuthContext } from "@/lib/auth-context";
import { canAccessCareTabs } from "@/lib/constants";
import { formatDateBR, getSaoPauloTodayDateString } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function MedicacaoPage() {
  const ctx = await requireAuthContext();
  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }
  if (!canAccessCareTabs(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    redirect("/dashboard");
  }
  if (!ctx.tenantId || !ctx.branchId) {
    return (
      <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6">
        <p className="text-sm text-[#6D4C41]">
          Selecione uma filial ativa para gerenciar as medicações.
        </p>
      </div>
    );
  }

  const todaySP = getSaoPauloTodayDateString();

  const [branch, rawDoses] = await Promise.all([
    prisma.branch.findFirst({
      where: { id: ctx.branchId, tenantId: ctx.tenantId },
      select: {
        name: true,
        medicationAdminAlertMinutes: true,
      },
    }),
    prisma.stayMedicationDoseLog.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        scheduledDate: todaySP,
        attendance: {
          status: "PRESENT",
        },
      },
      include: {
        dog: {
          select: {
            id: true,
            name: true,
            breed: true,
            photoUrl: true,
          },
        },
        attendance: {
          select: {
            id: true,
            modality: true,
            prescriptionAttachmentUrl: true,
            prescriptionAttachmentName: true,
          },
        },
        medicationItem: {
          select: {
            medicationName: true,
            formType: true,
            dosage: true,
          },
        },
      },
      orderBy: [{ scheduledTime: "asc" }, { scheduledDateTime: "asc" }],
    }),
  ]);

  const doses: MedicationDoseItem[] = rawDoses.map((d) => ({
    id: d.id,
    attendanceId: d.attendanceId,
    dogId: d.dogId,
    dogName: d.dog.name,
    dogBreed: d.dog.breed,
    dogPhotoUrl: d.dog.photoUrl,
    modality: d.attendance.modality,
    medicationName: d.medicationItem.medicationName,
    formType: d.medicationItem.formType,
    dosage: d.medicationItem.dosage,
    scheduledDate: d.scheduledDate,
    scheduledTime: d.scheduledTime,
    scheduledDateTime: d.scheduledDateTime.toISOString(),
    administeredAt: d.administeredAt ? d.administeredAt.toISOString() : null,
    administeredByName: d.administeredByName,
    prescriptionAttachmentUrl: d.attendance.prescriptionAttachmentUrl,
    prescriptionAttachmentName: d.attendance.prescriptionAttachmentName,
  }));

  return (
    <MedicationClient
      doses={doses}
      branchName={branch?.name ?? ctx.activeBranch?.name ?? "Unidade"}
      todayFormatted={formatDateBR(todaySP)}
      medicationAdminAlertMinutes={branch?.medicationAdminAlertMinutes ?? 60}
    />
  );
}
