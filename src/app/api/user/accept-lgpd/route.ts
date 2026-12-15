import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    let body: { accepted?: boolean } = {};
    try {
      body = (await request.json()) as { accepted?: boolean };
    } catch {
      body = {};
    }

    if (body.accepted !== true) {
      return NextResponse.json(
        {
          error:
            "É obrigatório confirmar que leu e aceita os Termos de Uso e Política de Privacidade (LGPD).",
        },
        { status: 400 }
      );
    }

    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "IP não identificado";

    const acceptedAt = new Date();

    await prisma.user.update({
      where: { id: ctx.userId },
      data: {
        lgpdAcceptedAt: acceptedAt,
        lgpdAcceptedIp: clientIp,
      },
    });

    revalidatePath("/tutor");
    revalidatePath("/dashboard");

    return NextResponse.json(
      {
        ok: true,
        lgpdAcceptedAt: acceptedAt.toISOString(),
        lgpdAcceptedIp: clientIp,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Erro ao registrar aceite LGPD:", err);
    return NextResponse.json(
      { error: "Erro interno ao registrar aceite LGPD." },
      { status: 500 }
    );
  }
}
