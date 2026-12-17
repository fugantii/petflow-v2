import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const { id } = await context.params;
  const doc = await prisma.saasCommercialDocument.findUnique({
    where: { id },
    select: {
      id: true,
      type: true,
      status: true,
      version: true,
      title: true,
      recipientCompanyName: true,
      recipientContactName: true,
      recipientEmail: true,
      contentHtml: true,
      contentSha256: true,
      expiresAt: true,
      acceptedAt: true,
      acceptedByName: true,
      acceptedByRole: true,
      acceptedByDocumentMasked: true,
      createdAt: true,
    },
  });

  if (!doc) {
    return NextResponse.json(
      { error: "Documento não encontrado." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      document: {
        ...doc,
        expiresAt: doc.expiresAt ? doc.expiresAt.toISOString() : null,
        acceptedAt: doc.acceptedAt ? doc.acceptedAt.toISOString() : null,
        createdAt: doc.createdAt.toISOString(),
      },
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { action?: string };

  if (body.action !== "CANCEL") {
    return NextResponse.json(
      { error: "Ação inválida." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const doc = await prisma.saasCommercialDocument.findUnique({
    where: { id },
    select: { id: true, status: true },
  });

  if (!doc) {
    return NextResponse.json(
      { error: "Documento não encontrado." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (doc.status === "ACCEPTED") {
    return NextResponse.json(
      { error: "Documentos já aceitos não podem ser cancelados." },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  await prisma.saasCommercialDocument.update({
    where: { id: doc.id },
    data: {
      status: "CANCELLED",
      publicTokenHash: null,
    },
  });

  return NextResponse.json(
    { ok: true, message: "Documento cancelado e link invalidado." },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
