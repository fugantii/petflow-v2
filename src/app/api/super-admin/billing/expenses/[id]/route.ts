import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (!ctx.isSuperAdmin && ctx.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  await prisma.saasExpense.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
