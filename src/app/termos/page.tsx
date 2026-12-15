import Link from "next/link";

export default function TermosPage() {
  return (
    <div className="min-h-screen bg-[#FAF6F0] px-6 py-14 text-[#3E2723]">
      <div className="mx-auto max-w-3xl rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 shadow-xs">
        <h1 className="text-2xl font-semibold">Termos de Uso — PetFlow</h1>
        <p className="mt-4 text-sm leading-relaxed text-[#6D4C41]">
          O acesso ao sistema PetFlow é concedido às unidades licenciadas e seus usuários
          autorizados, mediante credenciais individuais e observância às políticas internas
          de cada estabelecimento.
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
