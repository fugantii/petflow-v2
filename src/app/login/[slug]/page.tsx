import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

interface TenantLoginPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ reset?: string }>;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await prisma.tenant.findUnique({
    where: { slug: slug.toLowerCase() },
    select: {
      name: true,
      slug: true,
      isActive: true,
    },
  });

  if (!tenant || !tenant.isActive) {
    return {
      title: "Login | PetFlow",
      manifest: "/api/manifest",
    };
  }

  return {
    title: `${tenant.name} — Login | PetFlow`,
    manifest: `/api/manifest/${tenant.slug}`,
    appleWebApp: {
      capable: true,
      title: tenant.name,
      statusBarStyle: "default",
    },
  };
}

export default async function TenantLoginPage({
  params,
  searchParams,
}: TenantLoginPageProps) {
  const [{ slug }, sp, ctx] = await Promise.all([
    params,
    searchParams,
    resolveAuthContextOrNull(),
  ]);

  const tenant = await prisma.tenant.findUnique({
    where: { slug: slug.toLowerCase() },
    select: {
      name: true,
      slug: true,
      logoUrl: true,
      isActive: true,
    },
  });

  if (!tenant || !tenant.isActive) {
    notFound();
  }

  if (
    ctx &&
    (ctx.isSuperAdmin ||
      ctx.tenant?.slug.toLowerCase() === tenant.slug.toLowerCase())
  ) {
    if (ctx.role === "TUTOR" && !ctx.isSuperAdmin) {
      redirect("/tutor");
    }
    redirect("/dashboard");
  }

  return (
    <LoginForm
      tenantSlug={tenant.slug}
      tenantName={tenant.name}
      logoUrl={tenant.logoUrl}
      resetSuccess={sp.reset === "1"}
    />
  );
}
