import { notFound } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { prisma } from "@/lib/prisma";

interface TenantLoginPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ reset?: string }>;
}

export default async function TenantLoginPage({
  params,
  searchParams,
}: TenantLoginPageProps) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);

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

  return (
    <LoginForm
      tenantSlug={tenant.slug}
      tenantName={tenant.name}
      logoUrl={tenant.logoUrl}
      resetSuccess={sp.reset === "1"}
    />
  );
}
