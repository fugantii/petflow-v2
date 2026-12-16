import { redirect } from "next/navigation";
import {
  CheckoutPageClient,
  type CheckoutQueueItem,
} from "@/components/attendance/checkout-page-client";
import { requireAuthContext } from "@/lib/auth-context";
import { getSaoPauloTodayDateString } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const ctx = await requireAuthContext();
  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }
  if (!ctx.tenantId || !ctx.branchId) {
    return (
      <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6">
        <p className="text-sm text-[#6D4C41]">
          Selecione uma filial ativa para gerenciar o check-out.
        </p>
      </div>
    );
  }

  const todaySP = getSaoPauloTodayDateString();

  const [presentRows, checkedOutRows] = await Promise.all([
    prisma.attendance.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: "PRESENT",
        checkInAt: { not: null },
        checkOutAt: null,
      },
      include: {
        dog: {
          include: {
            tutorLinks: {
              include: {
                tutor: { select: { name: true, phone: true } },
              },
              orderBy: [{ isPrimary: "desc" }],
            },
          },
        },
        _count: {
          select: { medicationItems: true },
        },
      },
      orderBy: [{ checkInAt: "desc" }],
    }),
    prisma.attendance.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: "CHECKED_OUT",
        date: todaySP,
      },
      include: {
        dog: {
          include: {
            tutorLinks: {
              include: {
                tutor: { select: { name: true, phone: true } },
              },
              orderBy: [{ isPrimary: "desc" }],
            },
          },
        },
        _count: {
          select: { medicationItems: true },
        },
      },
      orderBy: [{ checkOutAt: "desc" }],
    }),
  ]);

  const mapRow = (
    row: (typeof presentRows)[number]
  ): CheckoutQueueItem => {
    const primaryTutor = row.dog.tutorLinks[0]?.tutor;
    return {
      id: row.id,
      dogId: row.dogId,
      dogName: row.dog.name,
      dogBreed: row.dog.breed,
      dogPhotoUrl: row.dog.photoUrl,
      tutorName: primaryTutor?.name ?? "",
      tutorPhone: primaryTutor?.phone ?? "",
      modality: row.modality,
      status: row.status,
      date: row.date,
      checkInAt: row.checkInAt ? row.checkInAt.toISOString() : null,
      checkOutAt: row.checkOutAt ? row.checkOutAt.toISOString() : null,
      belongingsCount: row.belongings.length,
      medicationCount: row._count.medicationItems,
      checkoutConfirmedByName: row.checkoutConfirmedByName,
    };
  };

  return (
    <CheckoutPageClient
      presentItems={presentRows.map(mapRow)}
      checkedOutTodayItems={checkedOutRows.map(mapRow)}
    />
  );
}
