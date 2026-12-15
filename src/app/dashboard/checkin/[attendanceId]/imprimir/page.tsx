import { notFound, redirect } from "next/navigation";
import { PrintableCheckinSheet } from "@/components/attendance/printable-checkin-sheet";
import { requireAuthContext } from "@/lib/auth-context";
import { getStaffCheckinSheet } from "@/lib/checkin-sheet";

export const dynamic = "force-dynamic";

export default async function PrintCheckinSheetPage({
  params,
}: {
  params: Promise<{ attendanceId: string }>;
}) {
  const ctx = await requireAuthContext();
  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }
  if (!ctx.tenantId || !ctx.branchId) {
    redirect("/dashboard");
  }

  const { attendanceId } = await params;
  const sheet = await getStaffCheckinSheet(
    attendanceId,
    ctx.tenantId,
    ctx.branchId
  );

  if (!sheet) {
    notFound();
  }

  return (
    <PrintableCheckinSheet data={sheet} backHref="/dashboard/presenca" />
  );
}
