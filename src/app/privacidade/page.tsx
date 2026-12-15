import Link from "next/link";
import { ArrowLeft, Lock, MapPinOff, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Política de Privacidade & LGPD — PetFlow",
  description:
    "Como a plataforma PetFlow protege os dados pessoais de tutores, colaboradores e estabelecimentos em conformidade com a LGPD.",
};

export default function PrivacidadePage() {
  return (
    <div className="min-h-screen bg-[#FAF6F0] px-5 py-12 text-[#3E2723]">
      <div className="mx-auto max-w-3xl rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-7 shadow-xs sm:p-10">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
              Conformidade LGPD • Lei nº 13.709/2018
            </p>
            <h1 className="text-2xl font-bold text-[#3E2723]">
              Política de Privacidade — PetFlow
            </h1>
          </div>
        </div>

        <div className="mt-7 space-y-6 text-sm leading-relaxed text-[#5D4037]">
          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#3E2723]">
              1. Isolamento Multi-Tenant e Sigilo por Unidade
            </h2>
            <p>
              A plataforma <strong>PetFlow</strong> adota isolamento rigoroso no servidor por estabelecimento (<em>tenant</em>) e por filial. Dados de tutores, cães, contratos, registros financeiros e mensagens de uma creche jamais são compartilhados com outras creches ou usuários não autorizados.
            </p>
          </section>

          <section className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#3E2723]">
              <MapPinOff className="h-4 w-4 text-[#7C4A21]" />
              2. Portaria GPS sem Rastreamento de Trajeto
            </h2>
            <p>
              Ao utilizar o recurso <strong>&quot;Cheguei na Portaria&quot;</strong> no Portal do Tutor, a PetFlow <strong>não rastreia</strong> seu deslocamento, não monitora seu trajeto e não coleta localização em segundo plano. A coordenada é consultada pontualmente apenas no instante do toque voluntário para validar proximidade com a portaria, havendo sempre a opção de confirmação manual sem GPS.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#3E2723]">
              <Lock className="h-4 w-4 text-[#7C4A21]" />
              3. Registro de IP em Contratos Eletrônicos
            </h2>
            <p>
              Quando um tutor ou responsável legal assina eletronicamente um contrato ou aditivo no Portal do Tutor, a PetFlow registra a data, o horário (fuso de Brasília) e o endereço IP da sessão exclusivamente para garantir autenticidade, integridade e segurança jurídica às partes.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#3E2723]">
              4. Dados Tratados e Finalidade
            </h2>
            <p>
              Tratamos apenas os dados necessários para a prestação dos serviços de creche, hotelaria canina e banho & tosa: identificação de tutores e co-tutores, pessoas autorizadas para retirada, histórico clínico, vacinas, alimentação, medicações, registros financeiros e comunicações internas ou com a assistente <strong>nescAU</strong>.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#3E2723]">
              5. Direitos do Titular (Art. 18 da LGPD)
            </h2>
            <p>
              O titular dos dados pode solicitar a qualquer momento, junto à administração da creche contratada: confirmação da existência de tratamento, acesso aos dados, correção de informações incompletas ou desatualizadas, revisão de permissões de co-tutores e eliminação ou anonimização de dados quando aplicável, respeitadas as obrigações legais e contratuais de guarda.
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
            href="/termos"
            className="text-sm font-medium text-[#6D4C41] hover:text-[#7C4A21] hover:underline"
          >
            Ler Termos de Uso
          </Link>
        </div>
      </div>
    </div>
  );
}
