import { NextResponse } from "next/server";
import {
  getBranchIntelligenceData,
  getDateOccupancyRadar,
  getMonthlyBirthdays,
} from "@/lib/analytics";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import {
  canManageFinancialAndHR,
  canManageOperationsAdmin,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (!canManageOperationsAdmin(ctx)) {
      return NextResponse.json(
        { error: "Acesso restrito à administração e coordenação." },
        { status: 403 }
      );
    }

    if (!ctx.tenantId || !ctx.branchId) {
      return NextResponse.json(
        { error: "Nenhuma filial ativa selecionada." },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const monthParam = searchParams.get("month");
    const customDate = searchParams.get("customDate");

    if (customDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(customDate)) {
        return NextResponse.json(
          { error: "Data inválida. Use o formato YYYY-MM-DD." },
          { status: 400 }
        );
      }

      const branch = await prisma.branch.findFirst({
        where: { id: ctx.branchId, tenantId: ctx.tenantId },
        select: { maxHotelCapacity: true },
      });

      const radar = await getDateOccupancyRadar(
        ctx.tenantId,
        ctx.branchId,
        customDate,
        branch?.maxHotelCapacity ?? 15,
        "Data Consultada"
      );

      return NextResponse.json({ customDateRadar: radar }, { status: 200 });
    }

    const parsedMonth = monthParam ? Number(monthParam) : undefined;
    const onlyBirthdays = searchParams.get("onlyBirthdays") === "1";

    if (onlyBirthdays) {
      const birthdaysRes = await getMonthlyBirthdays(
        ctx.tenantId,
        ctx.branchId,
        parsedMonth
      );
      return NextResponse.json(
        {
          birthdayMonth: birthdaysRes.month,
          birthdayYear: birthdaysRes.year,
          birthdays: birthdaysRes.dogs,
        },
        { status: 200 }
      );
    }

    const includeFinancial = canManageFinancialAndHR(ctx);
    const data = await getBranchIntelligenceData({
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      includeFinancial,
      birthdayMonth: parsedMonth,
    });

    if (!data) {
      return NextResponse.json(
        { error: "Filial não encontrada." },
        { status: 404 }
      );
    }

    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    console.error("Erro na rota /api/inteligencia:", err);
    return NextResponse.json(
      { error: "Erro interno ao carregar indicadores." },
      { status: 500 }
    );
  }
}
