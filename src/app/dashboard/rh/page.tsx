import { redirect } from "next/navigation";
import {
  HrPayrollClient,
  type HrStaffMemberRow,
} from "@/components/hr/hr-payroll-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { getSaoPauloCurrentMonthString } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function RhFolhaPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const ctx = await requireScopedAuthContext();

  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    redirect("/dashboard");
  }

  const sp = await searchParams;
  const referenceMonth =
    sp.month && /^\d{4}-\d{2}$/.test(sp.month)
      ? sp.month
      : getSaoPauloCurrentMonthString();

  const [rawStaff, rawPayrolls] = await Promise.all([
    prisma.user.findMany({
      where: {
        tenantId: ctx.tenantId,
        isActive: true,
        role: { notIn: ["TUTOR", "SUPER_ADMIN"] },
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        jobRoles: true,
        allowedBranchIds: true,
      },
    }),
    prisma.staffPayrollRecord.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        referenceMonth,
      },
    }),
  ]);

  const branchStaff = rawStaff.filter(
    (u) =>
      u.allowedBranchIds.length === 0 ||
      u.allowedBranchIds.includes(ctx.branchId)
  );

  const payrollByUserId = new Map(rawPayrolls.map((p) => [p.userId, p]));

  const staffRows: HrStaffMemberRow[] = branchStaff.map((u) => {
    const p = payrollByUserId.get(u.id);
    return {
      userId: u.id,
      name: u.name,
      email: u.email,
      jobRoles: u.jobRoles,
      payroll: p
        ? {
            id: p.id,
            userId: p.userId,
            baseSalary: Number(p.baseSalary),
            bonus: Number(p.bonus),
            deductions: Number(p.deductions),
            netAmount: Number(p.netAmount),
            pixKey: p.pixKey,
            status: p.status,
            paidAt: p.paidAt ? p.paidAt.toISOString() : null,
            receiptUrl: p.receiptUrl,
          }
        : null,
    };
  });

  return (
    <HrPayrollClient
      tenantName={ctx.tenant.name}
      tenantLogoUrl={ctx.tenant.logoUrl}
      branchName={ctx.activeBranch.name}
      referenceMonth={referenceMonth}
      staffRows={staffRows}
    />
  );
}
