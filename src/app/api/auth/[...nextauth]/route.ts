import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { handlers } from "@/auth";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export const GET = handlers.GET;

export async function POST(request: NextRequest) {
  if (request.nextUrl.pathname.endsWith("/callback/credentials")) {
    const ip = getClientIpFromHeaders(request.headers);
    const limitResult = checkRateLimit({
      key: `auth:credentials:${ip}`,
      limit: 15,
      windowMs: 60_000,
    });

    if (!limitResult.allowed) {
      return NextResponse.json(
        {
          error:
            "Muitas tentativas de login a partir deste endereço. Aguarde 1 minuto e tente novamente.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(limitResult.retryAfterSeconds) },
        }
      );
    }
  }

  return handlers.POST(request);
}
