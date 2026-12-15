import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const podId = process.env.NEXT_PUBLIC_POD_ID || "POD-01";

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", podId }, { status: 200 });
  } catch {
    return NextResponse.json(
      { status: "error", podId },
      { status: 503 }
    );
  }
}
