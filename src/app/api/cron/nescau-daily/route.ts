import { NextResponse } from "next/server";
import { runProactiveForAllActiveBranches } from "@/lib/nescau-proactive";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isAuthorizedCronRequest(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return false;
  }
  const authHeader = request.headers.get("authorization") ?? "";
  return authHeader === `Bearer ${cronSecret}`;
}

async function handleCron(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runProactiveForAllActiveBranches(new Date());
    return NextResponse.json({ ok: true, ...summary }, { status: 200 });
  } catch (err) {
    console.error("[nescAU Cron Daily] Erro ao executar rotina proativa:", err);
    return NextResponse.json(
      { error: "Erro interno ao executar rotina proativa da nescAU." },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
