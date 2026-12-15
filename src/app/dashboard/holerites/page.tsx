import { redirect } from "next/navigation";
import {
  MyPayslipsClient,
  type MyPayslipItem,
} from "@/components/hr/my-payslips-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function MeusHoleritesPage() {
  const ctx = await requireScopedAuthContext();

  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }

  // Isolamento estrito: filtra exclusivamente por tenantId e userId do usuário autenticado
  const rawPayslips = await prisma.staffPayrollRecord.findMany({
    where: {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
    },
    include: {
      branch: { select: { name: true } },
    },
    orderBy: [{ referenceMonth: "desc" }],
  });

  const payslips: MyPayslipItem[] = rawPayslips.map((p) => ({
    id: p.id,
    branchName: p.branch.name,
    referenceMonth: p.referenceMonth,
    baseSalary: Number(p.baseSalary),
    bonus: Number(p.bonus),
    deductions: Number(p.deductions),
    netAmount: Number(p.netAmount),
    pixKey: p.pixKey,
    status: p.status,
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
    receiptUrl: p.receiptUrl,
  }));

  return (
    <MyPayslipsClient
      employeeName={ctx.name}
      employeeEmail={ctx.email}
      tenantName={ctx.tenant.name}
      tenantLogoUrl={ctx.tenant.logoUrl}
      payslips={payslips}
    />
  );
}
