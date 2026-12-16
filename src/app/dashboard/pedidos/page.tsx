import { redirect } from "next/navigation";
import {
  OrdersClient,
  type BathRequestItem,
  type HotelOrderItem,
} from "@/components/orders/orders-client";
import { requireAuthContext } from "@/lib/auth-context";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PedidosPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const ctx = await requireAuthContext();
  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }
  if (!canManageOperationsAdmin(ctx)) {
    redirect("/dashboard");
  }

  if (!ctx.tenantId || !ctx.branchId) {
    return (
      <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6">
        <p className="text-sm text-[#6D4C41]">
          Selecione uma filial ativa para visualizar os pedidos.
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  const [rawHotels, rawBaths] = await Promise.all([
    prisma.hotelReservation.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN", "COMPLETED"] },
      },
      include: {
        dog: { select: { id: true, name: true, breed: true } },
        tutor: {
          select: { name: true, phone: true, exemptFromServiceFees: true },
        },
      },
      orderBy: [{ checkInDate: "desc" }],
      take: 60,
    }),
    prisma.bathAppointment.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: "REQUESTED",
      },
      include: {
        dog: { select: { id: true, name: true, breed: true } },
        tutor: {
          select: { name: true, phone: true, exemptFromServiceFees: true },
        },
      },
      orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }],
    }),
  ]);

  // Ordena PENDING primeiro no Hotel
  const statusOrder: Record<string, number> = {
    PENDING: 0,
    CONFIRMED: 1,
    CHECKED_IN: 2,
    COMPLETED: 3,
  };
  rawHotels.sort(
    (a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9)
  );

  const hotelReservations: HotelOrderItem[] = rawHotels.map((r) => {
    const diffDays = Math.max(
      1,
      Math.ceil(
        (r.checkOutDate.getTime() - r.checkInDate.getTime()) /
          (1000 * 60 * 60 * 24)
      )
    );
    return {
      id: r.id,
      dogId: r.dog.id,
      dogName: r.dog.name,
      dogBreed: r.dog.breed,
      tutorName: r.tutor.name,
      tutorPhone: r.tutor.phone,
      exemptFromServiceFees: r.tutor.exemptFromServiceFees,
      checkInDate: r.checkInDate.toISOString(),
      checkOutDate: r.checkOutDate.toISOString(),
      nightsCount: diffDays,
      dailyRate: Number(r.dailyRate),
      status: r.status,
      notes: r.notes,
    };
  });

  const bathRequests: BathRequestItem[] = rawBaths.map((b) => ({
    id: b.id,
    dogId: b.dog.id,
    dogName: b.dog.name,
    dogBreed: b.dog.breed,
    tutorName: b.tutor.name,
    tutorPhone: b.tutor.phone,
    exemptFromServiceFees: b.tutor.exemptFromServiceFees,
    scheduledDate: b.scheduledDate,
    scheduledTime: b.scheduledTime,
    serviceType: b.serviceType,
    coatDetails: b.coatDetails,
    price: Number(b.price),
  }));

  const pendingHotelCount = rawHotels.filter(
    (r) => r.status === "PENDING"
  ).length;
  const initialTab: "hotel" | "banhos" =
    sp.tab === "banhos"
      ? "banhos"
      : sp.tab === "hotel"
        ? "hotel"
        : pendingHotelCount === 0 && rawBaths.length > 0
          ? "banhos"
          : "hotel";

  return (
    <OrdersClient
      initialTab={initialTab}
      hotelReservations={hotelReservations}
      bathRequests={bathRequests}
    />
  );
}
