import { redirect } from "next/navigation";
import {
  StoreClient,
  type StoreProductItem,
  type StoreTutorOption,
} from "@/components/store/store-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function LojaPage() {
  const ctx = await requireScopedAuthContext();

  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    redirect("/dashboard");
  }

  const [rawProducts, rawTutors] = await Promise.all([
    prisma.storeProduct.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    prisma.tutor.findMany({
      where: {
        tenantId: ctx.tenantId,
        OR: [
          { branchId: ctx.branchId },
          {
            dogLinks: {
              some: { dog: { branchId: ctx.branchId, isActive: true } },
            },
          },
        ],
      },
      orderBy: { name: "asc" },
      include: {
        dogLinks: {
          where: {
            dog: { tenantId: ctx.tenantId, branchId: ctx.branchId, isActive: true },
          },
          include: {
            dog: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ]);

  const products: StoreProductItem[] = rawProducts.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price: Number(p.price),
    stockQty: p.stockQty,
    isActive: p.isActive,
  }));

  const tutorOptions: StoreTutorOption[] = rawTutors.map((t) => ({
    id: t.id,
    name: t.name,
    dogs: t.dogLinks.map((l) => l.dog),
  }));

  return (
    <StoreClient
      branchName={ctx.activeBranch.name}
      products={products}
      tutorOptions={tutorOptions}
    />
  );
}
