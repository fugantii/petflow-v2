import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { getSaoPauloDayBounds, getSaoPauloTodayDateString } from "@/lib/date";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const staffArrivedSchema = z
  .object({
    dogId: z.string().min(1).optional(),
    attendanceId: z.string().min(1).optional(),
  })
  .refine((v) => Boolean(v.dogId || v.attendanceId), {
    message: "Informe dogId ou attendanceId.",
  });

export async function POST(req: Request) {
  try {
    const auth = await resolveAuthContextOrNull();
    if (!auth) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (
      auth.role === "TUTOR" ||
      !auth.tenantId ||
      !auth.branchId ||
      !canManageOperationsAdmin(auth)
    ) {
      return NextResponse.json(
        {
          error:
            "Sem permissão. Apenas Administrativo, Gerente ou Administrador podem confirmar chegada na portaria.",
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = staffArrivedSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const { dogId, attendanceId } = parsed.data;
    const now = new Date();
    const todaySP = getSaoPauloTodayDateString(now);
    const { startOfDay, endOfDay } = getSaoPauloDayBounds(todaySP);

    const attendance = await prisma.attendance.findFirst({
      where: {
        tenantId: auth.tenantId,
        branchId: auth.branchId,
        status: "PRESENT",
        ...(attendanceId ? { id: attendanceId } : { dogId }),
        OR: [{ date: todaySP }, { modality: "HOTEL", date: { lt: todaySP } }],
      },
      select: {
        id: true,
        dogId: true,
        dog: {
          select: {
            id: true,
            name: true,
            tutorLinks: {
              select: { tutorId: true, isPrimary: true },
              orderBy: [{ isPrimary: "desc" }],
              take: 1,
            },
          },
        },
      },
    });

    if (!attendance) {
      return NextResponse.json(
        {
          error:
            "Cão não encontrado ou não está com presença ativa hoje nesta filial.",
        },
        { status: 404 }
      );
    }

    const existingNotice = await prisma.pickupNotice.findFirst({
      where: {
        tenantId: auth.tenantId,
        branchId: auth.branchId,
        dismissedAt: null,
        createdAt: { gte: startOfDay, lte: endOfDay },
        dogIds: { has: attendance.dogId },
      },
      orderBy: { createdAt: "desc" },
    });

    let notice;
    if (existingNotice) {
      notice = await prisma.pickupNotice.update({
        where: { id: existingNotice.id },
        data: {
          arrivedAtGate: true,
          arrivedAtGateAt: now,
          viaGps: false,
          arrivedSource: "STAFF_RECEPTION",
        },
      });
    } else {
      const primaryTutorId = attendance.dog.tutorLinks[0]?.tutorId;
      if (!primaryTutorId) {
        return NextResponse.json(
          { error: "Cão sem tutor principal vinculado." },
          { status: 400 }
        );
      }

      notice = await prisma.pickupNotice.create({
        data: {
          tenantId: auth.tenantId,
          branchId: auth.branchId,
          tutorId: primaryTutorId,
          dogIds: [attendance.dogId],
          estimatedTime: "Na portaria (recepção)",
          arrivedAtGate: true,
          arrivedAtGateAt: now,
          viaGps: false,
          arrivedSource: "STAFF_RECEPTION",
        },
      });
    }

    revalidatePath("/dashboard/presenca");
    revalidatePath("/dashboard/tv");
    revalidatePath("/tutor");

    return NextResponse.json({
      ok: true,
      dogName: attendance.dog.name,
      notice: {
        id: notice.id,
        dogIds: notice.dogIds,
        estimatedTime: notice.estimatedTime,
        arrivedAtGate: notice.arrivedAtGate,
        arrivedAtGateAt: notice.arrivedAtGateAt?.toISOString() ?? null,
        arrivedSource: notice.arrivedSource,
      },
    });
  } catch (err) {
    console.error("Erro ao confirmar chegada pela recepção:", err);
    return NextResponse.json(
      { error: "Erro interno ao registrar chegada na portaria." },
      { status: 500 }
    );
  }
}
