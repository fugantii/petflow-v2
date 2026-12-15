import { notFound, redirect } from "next/navigation";
import { PrintableCheckinSheet } from "@/components/attendance/printable-checkin-sheet";
import { requireAuthContext } from "@/lib/auth-context";
import { getTutorCheckinSheet } from "@/lib/checkin-sheet";

export const dynamic = "force-dynamic";

export default async function TutorPrintCheckinSheetPage({
  params,
}: {
  params: Promise<{ attendanceId: string }>;
}) {
  const ctx = await requireAuthContext();
  const canAccessTutorPortal =
    ctx.role === "TUTOR" ||
    ctx.isAlsoTutor ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!canAccessTutorPortal || !ctx.tenantId) {
    redirect("/dashboard");
  }

  const { attendanceId } = await params;
  const result = await getTutorCheckinSheet(
    attendanceId,
    ctx.tenantId,
    ctx.userId
  );

  if (result.status !== "ok") {
    notFound();
  }

  return <PrintableCheckinSheet data={result.data} backHref="/tutor" />;
}
