import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export const metadata = {
  title: "Termos de Uso — PetFlow",
  description:
    "Termos e condições de uso da plataforma PetFlow para estabelecimentos, colaboradores e tutores.",
};

export default function TermosPage() {
  return (
    <div className="min-h-screen bg-[#FAF6F0] px-5 py-12 text-[#3E2723]">
      <div className="mx-auto max-w-3xl rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-7 shadow-xs sm:p-10">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
              Condições Gerais da Plataforma
            </p>
            <h1 className="text-2xl font-bold text-[#3E2723]">
              Termos de Uso — PetFlow
            </h1>
          </div>
        </div>

        <div className="mt-7 space-y-6 text-sm leading-relaxed text-[#5D4037]">
          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#3E2723]">
              1. Objeto e Licenciamento
            </h2>
            <p>
              A plataforma <strong>PetFlow</strong> é um sistema em nuvem destinado à gestão operacional, clínica, financeira e de relacionamento para creches, hotéis e centros de banho & tosa caninos, bem como ao acesso informativo e interativo por tutores devidamente vinculados às unidades licenciadas.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#3E2723]">
              2. Credenciais e Responsabilidade de Acesso
            </h2>
            <p>
              O acesso ocorre por meio de credenciais individuais e intransferíveis. Cada usuário é responsável pela guarda de sua senha e pelas ações registradas sob sua conta, respeitando o nível de permissão atribuído pela administração da unidade.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#3E2723]">
              3. Registros Operacionais, Contratos e Assistente nescAU
            </h2>
            <p>
              As informações sobre vacinas, medicações, refeições, tarifas, regras da unidade e comunicados são inseridas e geridas diretamente pelo estabelecimento licenciado. A assistente virtual <strong>nescAU</strong> utiliza essas orientações oficiais como apoio informativo, não substituindo avaliação médico-veterinária ou acordos firmados com a administração da creche.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#3E2723]">
              4. Uso Adequado e Disponibilidade
            </h2>
            <p>
              É vedada qualquer tentativa de acesso não autorizado a dados de terceiros, engenharia reversa ou uso indevido da infraestrutura. O tratamento de dados pessoais segue integralmente nossa{" "}
              <Link href="/privacidade" className="font-semibold text-[#7C4A21] underline">
                Política de Privacidade (LGPD)
              </Link>
              .
            </p>
          </section>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#EFE6DA] pt-6">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7C4A21] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para o login
          </Link>
          <Link
            href="/privacidade"
            className="text-sm font-medium text-[#6D4C41] hover:text-[#7C4A21] hover:underline"
          >
            Ler Política de Privacidade
          </Link>
        </div>
      </div>
    </div>
  );
}
