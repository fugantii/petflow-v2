import {
  SuperAdminUsersClient,
  type SuperAdminUserItem,
} from "@/components/super-admin/super-admin-users-client";
import { requireSuperAdminContext } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function SuperAdminUsersPage() {
  const ctx = await requireSuperAdminContext();

  const rawUsers = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN" },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const initialUsers: SuperAdminUserItem[] = rawUsers.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    isActive: u.isActive,
    createdAt: u.createdAt.toISOString(),
  }));

  return (
    <SuperAdminUsersClient
      currentUser={{
        id: ctx.userId,
        name: ctx.name,
        email: ctx.email,
      }}
      initialUsers={initialUsers}
    />
  );
}
