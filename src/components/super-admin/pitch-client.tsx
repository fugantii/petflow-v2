"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Laptop,
  Maximize2,
  Minimize2,
  PawPrint,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Tv,
  Users,
  Wallet,
} from "lucide-react";

const TOTAL_SLIDES = 7;

export function SuperAdminPitchClient() {
  const [slide, setSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowRight") {
        setSlide((prev) => Math.min(TOTAL_SLIDES - 1, prev + 1));
      } else if (e.key === "ArrowLeft") {
        setSlide((prev) => Math.max(0, prev - 1));
      }
    }
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("fullscreenchange", handleFsChange);
    };
  }, []);

  async function toggleFullscreen() {
    if (typeof document === "undefined") return;
    try {
      if (!document.fullscreenElement) {
        await (containerRef.current ?? document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignora se o navegador bloquear fullscreen
    }
  }

  return (
    <div
      ref={containerRef}
      className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#3E2723]"
    >
      {/* Header Pitch */}
      <header className="border-b border-[#E6D9C8] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/super-admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao Console
            </Link>
            <div>
              <p className="text-sm font-bold text-[#3E2723]">
                PetFlow • Pitch Executivo Comercial
              </p>
              <p className="text-[11px] text-[#6D4C41]">
                Slide {slide + 1} de {TOTAL_SLIDES} • Use ← e → no teclado
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-4 w-4 text-[#7C4A21]" />
                  Sair da Tela Cheia
                </>
              ) : (
                <>
                  <Maximize2 className="h-4 w-4 text-[#7C4A21]" />
                  Tela Cheia
                </>
              )}
            </button>

            <Link
              href="/login/happydog-homolog"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Abrir Ambiente HappyDog Homolog
            </Link>
          </div>
        </div>
      </header>

      {/* Slide Content */}
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-5 py-6">
        <div className="flex min-h-[540px] flex-col justify-between rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-7 shadow-sm sm:p-10">
          {slide === 0 ? (
            <div className="grid flex-1 items-center gap-8 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-7">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3.5 py-1 text-xs font-bold text-[#7C4A21]">
                  <Sparkles className="h-3.5 w-3.5" />
                  1 / 7 • Abertura Executiva
                </span>
                <h1 className="text-3xl font-bold leading-tight text-[#3E2723] sm:text-5xl">
                  PetFlow para HappyDog & HappyDoguinhos
                </h1>
                <p className="text-base leading-relaxed text-[#6D4C41] sm:text-lg">
                  Gestão unificada para as unidades{" "}
                  <strong className="text-[#3E2723]">
                    HappyDog (Paulo Franco)
                  </strong>{" "}
                  e{" "}
                  <strong className="text-[#3E2723]">
                    HappyDoguinhos (Camândulas)
                  </strong>
                  : operação de pátio, banho, hotel, financeiro, RH e atendimento ao tutor no mesmo ecossistema.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <span className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#7C4A21]">
                    Unidade 1: HappyDog (Paulo Franco)
                  </span>
                  <span className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#7C4A21]">
                    Unidade 2: HappyDoguinhos (Camândulas)
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-6 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-8 lg:col-span-5">
                <div className="flex items-center gap-6">
                  <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-[#7C4A21] text-white shadow-sm">
                    <PawPrint className="h-12 w-12" />
                  </div>
                  <span className="text-2xl font-bold text-[#7C4A21]">×</span>
                  <div className="rounded-2xl bg-white p-4 shadow-xs">
                    <Image
                      src="/images/happydog-logo.png"
                      alt="HappyDog"
                      width={180}
                      height={96}
                      unoptimized
                      className="h-24 w-auto max-w-[180px] object-contain"
                    />
                  </div>
                </div>
                <p className="text-center text-sm font-medium text-[#6D4C41]">
                  Mais previsibilidade operacional, segurança clínica e tempo livre para o cuidado com os cães.
                </p>
              </div>
            </div>
          ) : null}

          {slide === 1 ? (
            <div className="flex-1 space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3.5 py-1 text-xs font-bold text-[#7C4A21]">
                  2 / 7 • Diagnóstico
                </span>
                <h2 className="mt-3 text-2xl font-bold text-[#3E2723] sm:text-4xl">
                  O Desafio das Creches em Crescimento
                </h2>
                <p className="mt-2 text-sm text-[#6D4C41] sm:text-base">
                  Quando a operação cresce para duas unidades, planilhas e grupos de WhatsApp deixam de acompanhar o ritmo do pátio.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  {
                    title: "Planilhas desconectadas",
                    desc: "Presenças, mensalidades, descontos de irmãos e livro-caixa espalhados em vários arquivos.",
                  },
                  {
                    title: "WhatsApp perdido no turno",
                    desc: "Pedidos de banho, avisos de retirada, fotos e recados internos misturados em conversas pessoais.",
                  },
                  {
                    title: "Atrasos sem controle justo",
                    desc: "Dificuldade para registrar saídas após o horário de fechamento e calcular tolerância sem atrito.",
                  },
                  {
                    title: "Risco em medicações",
                    desc: "Receitas em papel e horários de remédios sem alerta automático para monitor e gerência.",
                  },
                  {
                    title: "2 unidades separadas",
                    desc: "Necessidade de alternar entre Paulo Franco e Camândulas mantendo equipe, cães e caixa organizados por filial.",
                  },
                  {
                    title: "Falta de rastreabilidade",
                    desc: "Contratos em papel ou PDF solto sem registro de aceite e IP, e check-out sem conferência de pertences.",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-5"
                  >
                    <h3 className="text-base font-bold text-[#3E2723]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#6D4C41] sm:text-sm">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {slide === 2 ? (
            <div className="flex-1 space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3.5 py-1 text-xs font-bold text-[#7C4A21]">
                  3 / 7 • Arquitetura de Valor
                </span>
                <h2 className="mt-3 text-2xl font-bold text-[#3E2723] sm:text-4xl">
                  Os 3 Pilares Conectados da PetFlow
                </h2>
              </div>

              <div className="grid gap-5 lg:grid-cols-3">
                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                    <Users className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-[#3E2723]">
                    1. Pilar Tutor
                  </h3>
                  <ul className="mt-3 space-y-2 text-xs text-[#5D4037] sm:text-sm">
                    <li>• Portaria Expressa com GPS pontual (LGPD)</li>
                    <li>• Diário limpo com refeições, humor e foto do dia</li>
                    <li>• Contratos digitais com assinatura e IP</li>
                    <li>• Fichas de hotel, co-tutores e chat direto</li>
                    <li>• Assistente nescAU por texto e voz</li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                    <Tv className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-[#3E2723]">
                    2. Pilar Pátio & Banho
                  </h3>
                  <ul className="mt-3 space-y-2 text-xs text-[#5D4037] sm:text-sm">
                    <li>• Modo TV no pátio com alerta de portaria e banho</li>
                    <li>• Fluxo sincronizado Banho ↔ TV ↔ OK</li>
                    <li>• Check-in com Remédio 1/2 + anexo de receita</li>
                    <li>• Abas de Alimentação e Medicação com alertas</li>
                    <li>• Conferência obrigatória de pertences no check-out</li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-[#3E2723]">
                    3. Pilar Gestão & Financeiro
                  </h3>
                  <ul className="mt-3 space-y-2 text-xs text-[#5D4037] sm:text-sm">
                    <li>• Mensalidades com desconto automático de irmãos</li>
                    <li>• Regra configurável de taxa de atraso por bloco</li>
                    <li>• Loja / PDV integrada ao extrato do tutor</li>
                    <li>• Livro-Caixa contábil com exportação CSV/PDF</li>
                    <li>• RH, holerites da equipe e recados internos</li>
                  </ul>
                </div>
              </div>
            </div>
          ) : null}

          {slide === 3 ? (
            <div className="flex-1 space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3.5 py-1 text-xs font-bold text-[#7C4A21]">
                  4 / 7 • Confiança & Implantação
                </span>
                <h2 className="mt-3 text-2xl font-bold text-[#3E2723] sm:text-4xl">
                  Segurança, Nuvem, LGPD & Migração Assistida
                </h2>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-6">
                  <Cloud className="h-7 w-7 text-[#7C4A21]" />
                  <h3 className="mt-3 text-lg font-bold text-[#3E2723]">
                    Zero Servidor Local
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6D4C41]">
                    Hospedado em nuvem moderna com banco PostgreSQL gerenciado e backups automáticos. Funciona no navegador de qualquer aparelho sem manutenção de TI local.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-6">
                  <Database className="h-7 w-7 text-[#7C4A21]" />
                  <h3 className="mt-3 text-lg font-bold text-[#3E2723]">
                    Isolamento Multi-Tenant & Filiais
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6D4C41]">
                    Todas as consultas são isoladas por creche e filial no servidor. Cada colaborador acessa apenas as unidades e módulos permitidos ao seu cargo.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-6">
                  <ShieldCheck className="h-7 w-7 text-[#7C4A21]" />
                  <h3 className="mt-3 text-lg font-bold text-[#3E2723]">
                    Conformidade LGPD Nativa
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6D4C41]">
                    GPS pontual apenas no toque de chegada (sem rastrear trajeto), assinatura de contratos com IP e timestamp, e páginas públicas de Privacidade e Termos.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-6">
                  <FileSpreadsheet className="h-7 w-7 text-[#7C4A21]" />
                  <h3 className="mt-3 text-lg font-bold text-[#3E2723]">
                    Migração Assistida de Planilhas
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6D4C41]">
                    Importador CSV dedicado no painel para trazer rapidamente tutores, cães, vacinas e frequências das planilhas atuais sem retrabalho manual.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {slide === 4 ? (
            <div className="flex-1 space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3.5 py-1 text-xs font-bold text-[#7C4A21]">
                  5 / 7 • Investimento em Hardware
                </span>
                <h2 className="mt-3 text-2xl font-bold text-[#3E2723] sm:text-4xl">
                  Estimativa de Equipamentos (Hardware Acessível)
                </h2>
                <p className="mt-2 text-sm text-[#6D4C41] sm:text-base">
                  A PetFlow aproveita 100% dos celulares, notebooks e TVs que a creche já possui. Abaixo, uma tabela de referência caso deseje adquirir aparelhos dedicados:
                </p>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#E6D9C8]">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-[#FAF6F0] text-xs font-bold uppercase text-[#7C4A21]">
                    <tr>
                      <th className="px-5 py-3.5">Equipamento</th>
                      <th className="px-5 py-3.5">Uso na Creche</th>
                      <th className="px-5 py-3.5">Faixa Estimada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE6DA] bg-white">
                    <tr>
                      <td className="px-5 py-4 font-semibold text-[#3E2723]">
                        <span className="inline-flex items-center gap-2">
                          <Tv className="h-4 w-4 text-[#7C4A21]" />
                          Fire TV Stick / Mi TV Stick
                        </span>
                      </td>
                      <td className="px-5 py-4 text-[#6D4C41]">
                        Transforma qualquer TV comum do pátio em painel Modo TV (Portaria + Banho).
                      </td>
                      <td className="px-5 py-4 font-bold text-[#7C4A21]">
                        ~R$ 230
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-4 font-semibold text-[#3E2723]">
                        <span className="inline-flex items-center gap-2">
                          <Tablet className="h-4 w-4 text-[#7C4A21]" />
                          Tablet Android básico + capa
                        </span>
                      </td>
                      <td className="px-5 py-4 text-[#6D4C41]">
                        Check-in, conferência de pertences, alimentação e controle de medicações no pátio.
                      </td>
                      <td className="px-5 py-4 font-bold text-[#7C4A21]">
                        ~R$ 750 – R$ 1.150
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-4 font-semibold text-[#3E2723]">
                        <span className="inline-flex items-center gap-2">
                          <Smartphone className="h-4 w-4 text-[#7C4A21]" />
                          Celular dedicado para pátio / banho
                        </span>
                      </td>
                      <td className="px-5 py-4 text-[#6D4C41]">
                        Fotos do diário, chamada rápida do banho na TV e recados internos do turno.
                      </td>
                      <td className="px-5 py-4 font-bold text-[#7C4A21]">
                        ~R$ 650 – R$ 900
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-4 font-semibold text-[#3E2723]">
                        <span className="inline-flex items-center gap-2">
                          <Laptop className="h-4 w-4 text-[#7C4A21]" />
                          Notebook ou Mini PC recepção
                        </span>
                      </td>
                      <td className="px-5 py-4 text-[#6D4C41]">
                        Gestão financeira, Livro-Caixa, contratos, RH e atendimento na recepção.
                      </td>
                      <td className="px-5 py-4 font-bold text-[#7C4A21]">
                        ~R$ 1.300 – R$ 2.200
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {slide === 5 ? (
            <div className="flex-1 space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3.5 py-1 text-xs font-bold text-[#7C4A21]">
                  6 / 7 • Planos & Enquadramento Ideal
                </span>
                <h2 className="mt-3 text-2xl font-bold text-[#3E2723] sm:text-4xl">
                  Planos PetFlow & Enquadramento Ideal da HappyDog
                </h2>
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                {/* Essencial */}
                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0]/70 p-5">
                  <p className="text-xs font-bold uppercase text-[#6D4C41]">
                    Essencial
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#3E2723]">
                    1 Unidade
                  </p>
                  <p className="mt-1 text-xs text-[#6D4C41]">
                    Operação inicial de creche e controle de presença.
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-[#3E2723]">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Presença, Check-in e Diário
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Portal do Tutor e Vacinas
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Mural de Avisos e Chat
                    </li>
                  </ul>
                </div>

                {/* Profissional */}
                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0]/70 p-5">
                  <p className="text-xs font-bold uppercase text-[#6D4C41]">
                    Profissional
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#3E2723]">
                    1 Unidade Completa
                  </p>
                  <p className="mt-1 text-xs text-[#6D4C41]">
                    Creche, Hotel, Banho & Tosa e Financeiro completo.
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-[#3E2723]">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Tudo do Essencial + Hotel & Banho
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Contratos Digitais com IP + Livro-Caixa
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                      RH, Holerites e Loja / PDV
                    </li>
                  </ul>
                </div>

                {/* Enterprise - Destacado */}
                <div className="rounded-2xl border-2 border-[#7C4A21] bg-white p-5 shadow-sm">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#7C4A21] px-3 py-0.5 text-[11px] font-bold text-white">
                    <Building2 className="h-3 w-3" />
                    Recomendado para a HappyDog
                  </span>
                  <p className="mt-2 text-xs font-bold uppercase text-[#7C4A21]">
                    Multi-Unidades / Enterprise
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#3E2723]">
                    2 Unidades Juntas
                  </p>
                  <p className="mt-1 text-xs text-[#6D4C41]">
                    Paulo Franco + Camândulas conectadas no mesmo painel.
                  </p>
                  <ul className="mt-4 space-y-2 text-xs font-medium text-[#3E2723]">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Gestão multi-filial centralizada
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Modo TV no Pátio + Chamada Banho ↔ TV
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Portaria GPS (LGPD) + Assistente nescAU
                    </li>
                  </ul>
                </div>
              </div>

              <div className="rounded-2xl border border-[#DFD2C0] bg-[#FFF8E6] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#8A5A00]">
                      Condição Especial Período Piloto
                    </p>
                    <h3 className="mt-1 text-base font-bold text-[#3E2723]">
                      30 a 45 dias de implantação assistida com migração de planilhas incluída
                    </h3>
                    <p className="mt-1 text-xs text-[#6D4C41]">
                      Acompanhamento direto na importação da base atual, configuração das regras das duas unidades e treinamento da nescAU junto à equipe.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {slide === 6 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3.5 py-1 text-xs font-bold text-[#7C4A21]">
                7 / 7 • Demonstração ao Vivo
              </span>
              <h2 className="mt-4 max-w-2xl text-3xl font-bold text-[#3E2723] sm:text-4xl">
                Ambiente HappyDog Homolog pronto para demonstração agora
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#6D4C41] sm:text-base">
                Explore o painel das unidades{" "}
                <strong>HappyDog (Paulo Franco)</strong> e{" "}
                <strong>HappyDoguinhos (Camândulas)</strong>, o Portal do Tutor,
                Modo TV e a assistente <strong>nescAU</strong> ao vivo.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Link
                  href="/login/happydog-homolog"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#7C4A21] px-7 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#653B19]"
                >
                  <ShieldCheck className="h-5 w-5" />
                  Abrir Ambiente HappyDog Homolog
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  href="/apresentacao"
                  target="_blank"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-5 py-3.5 text-sm font-semibold text-[#3E2723] transition hover:bg-[#EFE6DA]"
                >
                  Abrir Apresentação Pública (Sem Login)
                </Link>
              </div>
            </div>
          ) : null}

          {/* Footer Controls */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#EFE6DA] pt-5">
            <button
              type="button"
              disabled={slide === 0}
              onClick={() => setSlide((s) => Math.max(0, s - 1))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#3E2723] transition hover:bg-[#EFE6DA] disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </button>

            <div className="flex items-center gap-2">
              {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSlide(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  className={`h-2.5 cursor-pointer rounded-full transition-all ${
                    idx === slide
                      ? "w-8 bg-[#7C4A21]"
                      : "w-2.5 bg-[#DFD2C0] hover:bg-[#B89F82]"
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              disabled={slide === TOTAL_SLIDES - 1}
              onClick={() => setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19] disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              Próximo
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
