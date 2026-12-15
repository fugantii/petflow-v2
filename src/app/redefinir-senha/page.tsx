import Link from "next/link";
import { AlertTriangle, PawPrint } from "lucide-react";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

interface RedefinirSenhaPageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function RedefinirSenhaPage({
  searchParams,
}: RedefinirSenhaPageProps) {
  const { token } = await searchParams;
  const cleanToken = token?.trim() ?? "";

  const record = cleanToken
    ? await prisma.passwordResetToken.findUnique({
        where: { token: cleanToken },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              isActive: true,
              tenant: {
                select: {
                  name: true,
                  slug: true,
                  logoUrl: true,
                  isActive: true,
                },
              },
            },
          },
        },
      })
    : null;

  const isValid =
    Boolean(record) &&
    record!.usedAt === null &&
    record!.expiresAt > new Date() &&
    record!.user.isActive &&
    (!record!.user.tenant || record!.user.tenant.isActive);

  if (!isValid || !record) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF6F0] px-4 py-10 text-[#3E2723]">
        <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDF3F2] text-[#8E2A20]">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-semibold text-[#3E2723]">
            Link inválido ou expirado
          </h1>
          <p className="mt-2 text-sm text-[#6D4C41]">
            Este link de redefinição de senha já foi utilizado, é inválido ou ultrapassou o prazo de 24 horas. Solicite um novo link ao administrador da creche.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#653B19]"
            >
              <PawPrint className="h-4 w-4" />
              Ir para o Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ResetPasswordForm
      token={cleanToken}
      userName={record.user.name}
      userEmail={record.user.email}
      tenantName={record.user.tenant?.name}
      tenantSlug={record.user.tenant?.slug}
      logoUrl={record.user.tenant?.logoUrl}
    />
  );
}
