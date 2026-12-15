import {
  SuperAdminConsole,
  type SuperAdminTenantItem,
} from "@/components/super-admin/super-admin-console";
import { requireSuperAdminContext } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export default async function SuperAdminPage() {
  const ctx = await requireSuperAdminContext();

  const rawTenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          branches: true,
          dogs: true,
          users: true,
        },
      },
    },
  });

  const tenants: SuperAdminTenantItem[] = rawTenants.map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    logoUrl: t.logoUrl,
    plan: t.plan,
    activeModules: t.activeModules,
    isActive: t.isActive,
    createdAt: t.createdAt.toISOString(),
    counts: {
      branches: t._count.branches,
      dogs: t._count.dogs,
      users: t._count.users,
    },
  }));

  const podId = process.env.NEXT_PUBLIC_POD_ID || "POD-01";

  return (
    <SuperAdminConsole userName={ctx.name} tenants={tenants} podId={podId} />
  );
}
