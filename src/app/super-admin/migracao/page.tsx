import {
  CsvMigrationClient,
  type MigrationTenantOption,
} from "@/components/super-admin/csv-migration-client";
import { requireSuperAdminContext } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export default async function SuperAdminMigrationPage() {
  await requireSuperAdminContext();

  const rawTenants = await prisma.tenant.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      branches: {
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  const tenants: MigrationTenantOption[] = rawTenants.map((t) => ({
    id: t.id,
    name: t.name,
    branches: t.branches,
  }));

  return <CsvMigrationClient tenants={tenants} />;
}
