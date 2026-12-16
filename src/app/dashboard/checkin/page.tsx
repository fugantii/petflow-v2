import { redirect } from "next/navigation";
import {
  CheckinClient,
  type CheckinDogOption,
} from "@/components/attendance/checkin-client";
import { requireAuthContext } from "@/lib/auth-context";
import {
  getSaoPauloCurrentTimeString,
  getSaoPauloDayBounds,
  getSaoPauloTodayDateString,
  getWeekdayFromDateString,
} from "@/lib/date";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function CheckinPage({
  searchParams,
}: {
  searchParams: Promise<{ dogId?: string; date?: string }>;
}) {
  const ctx = await requireAuthContext();
  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }
  if (!ctx.tenantId || !ctx.branchId) {
    return (
      <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6">
        <p className="text-sm text-[#6D4C41]">
          Selecione uma filial ativa para realizar check-ins.
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  const today =
    sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date)
      ? sp.date
      : getSaoPauloTodayDateString();
  const currentTime = getSaoPauloCurrentTimeString();
  const weekday = getWeekdayFromDateString(today);
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(today);

  const [dogs, todayAttendances, activeHotelReservations] = await Promise.all([
    prisma.dog.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        isActive: true,
      },
      include: {
        tutorLinks: {
          include: {
            tutor: {
              select: {
                name: true,
                phone: true,
              },
            },
          },
          orderBy: [{ isPrimary: "desc" }],
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.attendance.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        date: today,
      },
      select: {
        dogId: true,
        status: true,
        modality: true,
      },
    }),
    prisma.hotelReservation.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
        checkInDate: { lte: endOfDay },
        checkOutDate: { gte: startOfDay },
      },
      orderBy: { checkInDate: "asc" },
      select: {
        id: true,
        dogId: true,
        checkInDate: true,
        checkOutDate: true,
        status: true,
      },
    }),
  ]);

  const presentDogIds = new Set(
    todayAttendances
      .filter((a) => a.status === "PRESENT")
      .map((a) => a.dogId)
  );
  const expectedDaycareDogIds = new Set(
    todayAttendances
      .filter((a) => a.status === "EXPECTED" && a.modality === "DAYCARE")
      .map((a) => a.dogId)
  );
  const expectedReplacementDogIds = new Set(
    todayAttendances
      .filter((a) => a.status === "EXPECTED" && a.modality === "REPLACEMENT")
      .map((a) => a.dogId)
  );

  const reservationByDog = new Map<
    string,
    (typeof activeHotelReservations)[number]
  >();
  for (const r of activeHotelReservations) {
    if (!reservationByDog.has(r.dogId)) {
      reservationByDog.set(r.dogId, r);
    }
  }

  const dogOptions: CheckinDogOption[] = dogs.map((dog) => {
    const primaryTutor = dog.tutorLinks[0]?.tutor;
    const allTutorNames = dog.tutorLinks.map((l) => l.tutor.name).join(" ");
    const reservation = reservationByDog.get(dog.id) ?? null;
    const isFixedWeekday = dog.fixedWeekdays.includes(weekday);
    const hasExpectedDaycareAttendance = expectedDaycareDogIds.has(dog.id);
    const hasExpectedReplacementAttendance = expectedReplacementDogIds.has(dog.id);

    return {
      id: dog.id,
      name: dog.name,
      breed: dog.breed,
      size: dog.size,
      photoUrl: dog.photoUrl,
      allergies: dog.allergies,
      feedingInstructions: dog.feedingInstructions,
      hasBreakfast: dog.hasBreakfast,
      hasLunch: dog.hasLunch,
      hasDinner: dog.hasDinner,
      fixedWeekdays: dog.fixedWeekdays,
      primaryTutorName: primaryTutor?.name ?? "",
      primaryTutorPhone: primaryTutor?.phone ?? "",
      allTutorNames,
      isExpectedToday:
        isFixedWeekday ||
        hasExpectedDaycareAttendance ||
        hasExpectedReplacementAttendance ||
        Boolean(reservation),
      hasExpectedDaycareAttendance,
      hasExpectedReplacementAttendance,
      alreadyPresentToday: presentDogIds.has(dog.id),
      hotelReservation: reservation
        ? {
            id: reservation.id,
            checkInDate: reservation.checkInDate.toISOString(),
            checkOutDate: reservation.checkOutDate.toISOString(),
            status: reservation.status,
          }
        : null,
    };
  });

  return (
    <CheckinClient
      dogs={dogOptions}
      initialDate={today}
      initialTime={currentTime}
      initialDogId={sp.dogId}
    />
  );
}
