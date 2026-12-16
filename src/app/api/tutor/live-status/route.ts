import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { getTutorLiveStatusSnapshot } from "@/lib/tutor-live-status";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET() {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.tenantId) {
    return NextResponse.json(
      { error: "Não autenticado." },
      { status: 401, headers: NO_CACHE_HEADERS }
    );
  }

  const canAccessTutorPortal =
    ctx.role === "TUTOR" ||
    ctx.isAlsoTutor ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!canAccessTutorPortal) {
    return NextResponse.json(
      { error: "Sem permissão para acessar o portal do tutor." },
      { status: 403, headers: NO_CACHE_HEADERS }
    );
  }

  const snapshot = await getTutorLiveStatusSnapshot({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
  });

  return NextResponse.json(snapshot, {
    status: 200,
    headers: NO_CACHE_HEADERS,
  });
}
