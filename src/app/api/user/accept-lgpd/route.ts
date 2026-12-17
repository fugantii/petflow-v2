import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import {
  getLegalTermDocument,
  type LgpdProfileType,
} from "@/lib/legal-templates";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function resolveProfileType(ctx: {
  role: string;
  isSuperAdmin: boolean;
}): LgpdProfileType {
  if (ctx.isSuperAdmin || ctx.role === "SUPER_ADMIN") {
    return "SUPER_ADMIN";
  }
  if (ctx.role === "TUTOR") {
    return "TUTOR";
  }
  return "STAFF";
}

function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 100);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 100);
  return "IP não identificado";
}

function extractUserAgent(request: Request): string | null {
  const ua = request.headers.get("user-agent")?.trim();
  return ua ? ua.slice(0, 300) : null;
}

export async function POST(request: Request) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    let body: { accepted?: boolean; marketingOptIn?: boolean } = {};
    try {
      body = (await request.json()) as {
        accepted?: boolean;
        marketingOptIn?: boolean;
      };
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

    const profileType = resolveProfileType(ctx);
    const marketingOptIn =
      profileType === "TUTOR" ? Boolean(body.marketingOptIn) : false;

    const billingSettings = await prisma.platformBillingSettings.findUnique({
      where: { id: "default" },
      select: { dpoEmail: true, billingEmail: true },
    });

    const termDoc = getLegalTermDocument(profileType, {
      tenantName: ctx.tenant?.name ?? null,
      dpoEmail: billingSettings?.dpoEmail ?? billingSettings?.billingEmail ?? null,
    });

    const clientIp = extractClientIp(request);
    const userAgent = extractUserAgent(request);
    const acceptedAt = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.lgpdAcceptanceLog.create({
        data: {
          userId: ctx.userId,
          tenantId: ctx.tenantId ?? null,
          profileType,
          termVersion: termDoc.version,
          contentSha256: termDoc.sha256,
          marketingOptIn,
          ipAddress: clientIp,
          userAgent,
          acceptedAt,
        },
      });

      await tx.user.update({
        where: { id: ctx.userId },
        data: {
          lgpdAcceptedAt: acceptedAt,
          lgpdAcceptedIp: clientIp,
          lgpdTermVersion: termDoc.version,
          lgpdMarketingOptIn: marketingOptIn,
        },
      });
    });

    revalidatePath("/tutor");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard", "layout");

    return NextResponse.json(
      {
        ok: true,
        lgpdAcceptedAt: acceptedAt.toISOString(),
        lgpdAcceptedIp: clientIp,
        lgpdTermVersion: termDoc.version,
        lgpdMarketingOptIn: marketingOptIn,
      },
      {
        status: 200,
        headers: { "Cache-Control": "private, no-store" },
      }
    );
  } catch (err) {
    console.error("Erro ao registrar aceite LGPD:", err);
    return NextResponse.json(
      { error: "Erro interno ao registrar aceite LGPD." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      marketingOptIn?: boolean;
    };
    const marketingOptIn = Boolean(body.marketingOptIn);

    await prisma.user.update({
      where: { id: ctx.userId },
      data: {
        lgpdMarketingOptIn: marketingOptIn,
      },
    });

    revalidatePath("/tutor");
    return NextResponse.json(
      { ok: true, lgpdMarketingOptIn: marketingOptIn },
      {
        status: 200,
        headers: { "Cache-Control": "private, no-store" },
      }
    );
  } catch (err) {
    console.error("Erro ao atualizar preferência LGPD:", err);
    return NextResponse.json(
      { error: "Erro interno ao atualizar preferência." },
      { status: 500 }
    );
  }
}
