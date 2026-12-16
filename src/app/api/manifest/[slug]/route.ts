import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildDefaultManifest } from "../route";

export const dynamic = "force-dynamic";

function resolveValidRasterIcon(logoUrl: string | null): {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
} | null {
  if (!logoUrl) return null;
  const trimmed = logoUrl.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const cleanPath = lower.split("?")[0]?.split("#")[0] ?? "";

  if (lower.startsWith("data:image/png") || cleanPath.endsWith(".png")) {
    return {
      src: trimmed,
      sizes: "any",
      type: "image/png",
      purpose: "any",
    };
  }

  if (lower.startsWith("data:image/webp") || cleanPath.endsWith(".webp")) {
    return {
      src: trimmed,
      sizes: "any",
      type: "image/webp",
      purpose: "any",
    };
  }

  return null;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const normalizedSlug = slug.trim().toLowerCase();

  const tenant = normalizedSlug
    ? await prisma.tenant.findUnique({
        where: { slug: normalizedSlug },
        select: {
          name: true,
          slug: true,
          logoUrl: true,
          isActive: true,
        },
      })
    : null;

  if (!tenant || !tenant.isActive) {
    return NextResponse.json(buildDefaultManifest(), {
      headers: {
        "Content-Type": "application/manifest+json; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      },
    });
  }

  const tenantIcon = resolveValidRasterIcon(tenant.logoUrl);
  const icons = [
    ...(tenantIcon ? [tenantIcon] : []),
    {
      src: "/icons/petflow-icon.svg",
      sizes: "any",
      type: "image/svg+xml",
      purpose: "any",
    },
    {
      src: "/favicon.ico",
      sizes: "48x48",
      type: "image/x-icon",
    },
  ];

  const shortName = tenant.name.trim().slice(0, 20) || "PetFlow";

  return NextResponse.json(
    {
      id: `/login/${tenant.slug}`,
      name: `${tenant.name} — PetFlow`,
      short_name: shortName,
      description: `${tenant.name} — Plataforma PetFlow para creches, hotéis e Portal do Tutor.`,
      start_url: `/login/${tenant.slug}`,
      scope: "/",
      display: "standalone",
      background_color: "#FAF6F0",
      theme_color: "#7C4A21",
      orientation: "portrait-primary",
      icons,
    },
    {
      headers: {
        "Content-Type": "application/manifest+json; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      },
    }
  );
}
