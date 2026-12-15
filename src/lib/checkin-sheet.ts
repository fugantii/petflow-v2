import type {
  AttendanceModality,
  AttendanceStatus,
  DogSize,
  MedicationFormType,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface CheckinSheetDoseLog {
  id: string;
  scheduledDate: string;
  scheduledTime: string;
  scheduledDateTime: string;
  administeredAt: string | null;
  administeredByName: string | null;
}

export interface CheckinSheetMedicationItem {
  id: string;
  slotIndex: number;
  medicationName: string;
  timesPerDay: number;
  schedules: string[];
  formType: MedicationFormType;
  dosage: string;
  notes: string | null;
  doseLogs: CheckinSheetDoseLog[];
}

export interface CheckinSheetTutor {
  id: string;
  name: string;
  phone: string;
  email: string;
  isPrimary: boolean;
  authorizedPickups: string | null;
}

export interface CheckinSheetData {
  attendance: {
    id: string;
    date: string;
    modality: AttendanceModality;
    status: AttendanceStatus;
    checkInAt: string | null;
    checkOutAt: string | null;
    belongings: string[];
    belongingsNotes: string | null;
    tutorInstructions: string | null;
    emergencyName: string | null;
    emergencyPhone: string | null;
    prescriptionAttachmentUrl: string | null;
    prescriptionAttachmentName: string | null;
    prescriptionAttachmentType: string | null;
    breakfastEnabled: boolean;
    lunchEnabled: boolean;
    dinnerEnabled: boolean;
    checkoutBelongingsConfirmed: boolean;
    checkoutConfirmedByName: string | null;
    checkoutConfirmedAt: string | null;
    adaptationReport: string | null;
  };
  dog: {
    id: string;
    name: string;
    breed: string;
    size: DogSize;
    photoUrl: string | null;
    allergies: string | null;
    feedingInstructions: string | null;
  };
  tutors: CheckinSheetTutor[];
  medications: CheckinSheetMedicationItem[];
  tenant: {
    name: string;
    logoUrl: string | null;
  };
  branch: {
    name: string;
    phone: string | null;
    address: string | null;
  };
}

export async function getStaffCheckinSheet(
  attendanceId: string,
  tenantId: string,
  branchId: string
): Promise<CheckinSheetData | null> {
  const attendance = await prisma.attendance.findFirst({
    where: {
      id: attendanceId,
      tenantId,
      branchId,
    },
    include: {
      tenant: {
        select: {
          name: true,
          logoUrl: true,
        },
      },
      branch: {
        select: {
          name: true,
          phone: true,
          address: true,
        },
      },
      dog: {
        include: {
          tutorLinks: {
            include: {
              tutor: {
                select: {
                  id: true,
                  name: true,
                  phone: true,
                  email: true,
                  authorizedPickups: true,
                },
              },
            },
            orderBy: [{ isPrimary: "desc" }],
          },
        },
      },
      medicationItems: {
        orderBy: { slotIndex: "asc" },
        include: {
          doseLogs: {
            orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }],
          },
        },
      },
    },
  });

  if (!attendance) {
    return null;
  }

  return mapAttendanceToCheckinSheet(attendance);
}

export async function getTutorCheckinSheet(
  attendanceId: string,
  tenantId: string,
  userId: string
): Promise<{ status: "ok"; data: CheckinSheetData } | { status: "not_found" } | { status: "forbidden" }> {
  const [directTutor, coTutorLinks] = await Promise.all([
    prisma.tutor.findFirst({
      where: { tenantId, userId },
      select: { id: true },
    }),
    prisma.coTutor.findMany({
      where: { tenantId, userId },
      select: { tutorId: true },
    }),
  ]);

  const tutorIds = Array.from(
    new Set([
      ...(directTutor ? [directTutor.id] : []),
      ...coTutorLinks.map((c) => c.tutorId),
    ])
  );

  if (tutorIds.length === 0) {
    return { status: "forbidden" };
  }

  const attendance = await prisma.attendance.findFirst({
    where: {
      id: attendanceId,
      tenantId,
    },
    include: {
      tenant: {
        select: {
          name: true,
          logoUrl: true,
        },
      },
      branch: {
        select: {
          name: true,
          phone: true,
          address: true,
        },
      },
      dog: {
        include: {
          tutorLinks: {
            include: {
              tutor: {
                select: {
                  id: true,
                  name: true,
                  phone: true,
                  email: true,
                  authorizedPickups: true,
                },
              },
            },
            orderBy: [{ isPrimary: "desc" }],
          },
        },
      },
      medicationItems: {
        orderBy: { slotIndex: "asc" },
        include: {
          doseLogs: {
            orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }],
          },
        },
      },
    },
  });

  if (!attendance) {
    return { status: "not_found" };
  }

  // Valida vínculo obrigatório via DogTutorLink dentro do mesmo tenant
  const link = await prisma.dogTutorLink.findFirst({
    where: {
      tenantId,
      dogId: attendance.dogId,
      tutorId: { in: tutorIds },
    },
    select: { id: true },
  });

  if (!link) {
    return { status: "forbidden" };
  }

  return { status: "ok", data: mapAttendanceToCheckinSheet(attendance) };
}

function mapAttendanceToCheckinSheet(
  attendance: NonNullable<
    Awaited<
      ReturnType<
        typeof prisma.attendance.findFirst<{
          include: {
            tenant: { select: { name: true; logoUrl: true } };
            branch: { select: { name: true; phone: true; address: true } };
            dog: {
              include: {
                tutorLinks: {
                  include: {
                    tutor: {
                      select: {
                        id: true;
                        name: true;
                        phone: true;
                        email: true;
                        authorizedPickups: true;
                      };
                    };
                  };
                };
              };
            };
            medicationItems: {
              include: {
                doseLogs: true;
              };
            };
          };
        }>
      >
    >
  >
): CheckinSheetData {
  return {
    attendance: {
      id: attendance.id,
      date: attendance.date,
      modality: attendance.modality,
      status: attendance.status,
      checkInAt: attendance.checkInAt ? attendance.checkInAt.toISOString() : null,
      checkOutAt: attendance.checkOutAt
        ? attendance.checkOutAt.toISOString()
        : null,
      belongings: attendance.belongings,
      belongingsNotes: attendance.belongingsNotes,
      tutorInstructions: attendance.tutorInstructions,
      emergencyName: attendance.emergencyName,
      emergencyPhone: attendance.emergencyPhone,
      prescriptionAttachmentUrl: attendance.prescriptionAttachmentUrl,
      prescriptionAttachmentName: attendance.prescriptionAttachmentName,
      prescriptionAttachmentType: attendance.prescriptionAttachmentType,
      breakfastEnabled: attendance.breakfastEnabled,
      lunchEnabled: attendance.lunchEnabled,
      dinnerEnabled: attendance.dinnerEnabled,
      checkoutBelongingsConfirmed: attendance.checkoutBelongingsConfirmed,
      checkoutConfirmedByName: attendance.checkoutConfirmedByName,
      checkoutConfirmedAt: attendance.checkoutConfirmedAt
        ? attendance.checkoutConfirmedAt.toISOString()
        : null,
      adaptationReport: attendance.adaptationReport,
    },
    dog: {
      id: attendance.dog.id,
      name: attendance.dog.name,
      breed: attendance.dog.breed,
      size: attendance.dog.size,
      photoUrl: attendance.dog.photoUrl,
      allergies: attendance.dog.allergies,
      feedingInstructions: attendance.dog.feedingInstructions,
    },
    tutors: attendance.dog.tutorLinks.map((link) => ({
      id: link.tutor.id,
      name: link.tutor.name,
      phone: link.tutor.phone,
      email: link.tutor.email,
      isPrimary: link.isPrimary,
      authorizedPickups: link.tutor.authorizedPickups,
    })),
    medications: attendance.medicationItems.map((item) => ({
      id: item.id,
      slotIndex: item.slotIndex,
      medicationName: item.medicationName,
      timesPerDay: item.timesPerDay,
      schedules: item.schedules,
      formType: item.formType,
      dosage: item.dosage,
      notes: item.notes,
      doseLogs: item.doseLogs.map((log) => ({
        id: log.id,
        scheduledDate: log.scheduledDate,
        scheduledTime: log.scheduledTime,
        scheduledDateTime: log.scheduledDateTime.toISOString(),
        administeredAt: log.administeredAt
          ? log.administeredAt.toISOString()
          : null,
        administeredByName: log.administeredByName,
      })),
    })),
    tenant: {
      name: attendance.tenant.name,
      logoUrl: attendance.tenant.logoUrl,
    },
    branch: {
      name: attendance.branch.name,
      phone: attendance.branch.phone,
      address: attendance.branch.address,
    },
  };
}
