import Link from "next/link";

export default function PrivacidadePage() {
  return (
    <div className="min-h-screen bg-[#FAF6F0] px-6 py-14 text-[#3E2723]">
      <div className="mx-auto max-w-3xl rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 shadow-xs">
        <h1 className="text-2xl font-semibold">Política de Privacidade — PetFlow</h1>
        <p className="mt-4 text-sm leading-relaxed text-[#6D4C41]">
          O PetFlow trata dados pessoais de tutores, colaboradores e registros operacionais
          em conformidade com a Lei Geral de Proteção de Dados (LGPD), mantendo isolamento
          estrito por unidade e filial.
        </p>
        <div className="mt-6">
          <Link
            href="/login"
            className="text-sm font-semibold text-[#7C4A21] hover:underline"
          >
            Voltar para o login
          </Link>
        </div>
      </div>
    </div>
  );
}
