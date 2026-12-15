import Link from "next/link";
import { PawPrint, ShieldCheck } from "lucide-react";

export default function ApresentacaoPage() {
  return (
    <div className="min-h-screen bg-[#FAF6F0] px-6 py-14 text-[#3E2723]">
      <div className="mx-auto max-w-3xl rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
            <PawPrint className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold">PetFlow V2</h1>
            <p className="text-sm text-[#6D4C41]">
              Gestão completa para creches, hotéis e centros de bem-estar canino
            </p>
          </div>
        </div>

        <p className="mt-6 text-sm leading-relaxed text-[#3E2723]">
          Plataforma multi-tenant e multi-filial com controle de presenças, medicações,
          hotelaria, banho e tosa, contratos digitais, financeiro e assistente virtual{" "}
          <strong>nescAU</strong>.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#653B19]"
          >
            <ShieldCheck className="h-4 w-4" />
            Acessar plataforma
          </Link>
          <Link
            href="/privacidade"
            className="text-sm font-medium text-[#7C4A21] hover:underline"
          >
            Política de Privacidade
          </Link>
          <Link
            href="/termos"
            className="text-sm font-medium text-[#7C4A21] hover:underline"
          >
            Termos de Uso
          </Link>
        </div>
      </div>
    </div>
  );
}
