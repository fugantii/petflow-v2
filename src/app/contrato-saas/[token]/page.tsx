import crypto from "node:crypto";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicCommercialDocumentClient } from "@/components/commercial/public-commercial-document-client";
import { sanitizeContractHtml } from "@/lib/html-security";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contrato SaaS & Anexo LGPD • PetFlow",
  robots: { index: false, follow: false },
};

export default async function PublicSaasContractPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const cleanToken = token?.trim() ?? "";
  if (!cleanToken) notFound();

  const tokenHash = crypto
    .createHash("sha256")
    .update(cleanToken, "utf8")
    .digest("hex");

  const doc = await prisma.saasCommercialDocument.findUnique({
    where: { publicTokenHash: tokenHash },
    select: {
      id: true,
      type: true,
      status: true,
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
    },
  });

  if (!doc || doc.type !== "SAAS_CONTRACT") {
    notFound();
  }

  // O GET apenas marca VIEWED se estava SENT — nunca aceita automaticamente
  if (doc.status === "SENT") {
    await prisma.saasCommercialDocument.updateMany({
      where: { id: doc.id, status: "SENT" },
      data: { status: "VIEWED", viewedAt: new Date() },
    });
  }

  return (
    <PublicCommercialDocumentClient
      doc={{
        token: cleanToken,
        type: doc.type,
        status: doc.status === "SENT" ? "VIEWED" : doc.status,
        title: doc.title,
        recipientCompanyName: doc.recipientCompanyName,
        recipientContactName: doc.recipientContactName,
        recipientEmail: doc.recipientEmail,
        contentHtml: sanitizeContractHtml(doc.contentHtml),
        verificationCode: doc.contentSha256.slice(0, 16).toUpperCase(),
        expiresAtIso: doc.expiresAt ? doc.expiresAt.toISOString() : null,
        acceptedAtIso: doc.acceptedAt ? doc.acceptedAt.toISOString() : null,
        acceptedByName: doc.acceptedByName,
        acceptedByRole: doc.acceptedByRole,
        acceptedByDocumentMasked: doc.acceptedByDocumentMasked,
      }}
    />
  );
}
