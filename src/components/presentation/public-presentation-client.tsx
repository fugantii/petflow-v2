"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Bath,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSignature,
  MapPinCheck,
  Monitor,
  Pause,
  PawPrint,
  Play,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Tv,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";

interface PresentationSlide {
  id: number;
  tag: string;
  title: string;
  subtitle: string;
  imageSrc?: string;
  imageAlt?: string;
  highlights: string[];
  audioSrc: string;
}

const SLIDES: PresentationSlide[] = [
  {
    id: 1,
    tag: "PetFlow • Apresentação Oficial",
    title: "Mais tempo cuidando dos cães, menos tempo em planilhas",
    subtitle:
      "Plataforma completa pensada para HappyDog (Paulo Franco) e HappyDoguinhos (Camândulas), conectando tutores, pátio, banho e gestão financeira em um único lugar.",
    highlights: [
      "Duas unidades conectadas com isolamento e visão gerencial unificada",
      "Experiência acolhedora no tema Sépia, leve em qualquer celular, tablet ou TV",
      "Assistente virtual nescAU integrada para apoiar tutores e equipe",
    ],
    audioSrc: "/audio/apresentacao/slide-1.mp3",
  },
  {
    id: 2,
    tag: "Slide 2 de 5 • Experiência do Tutor",
    title: "Portal do Tutor transparente, prático e seguro pela LGPD",
    subtitle:
      "Tudo o que a família precisa acompanhar no dia a dia sem mensagens perdidas no WhatsApp.",
    imageSrc: "/images/apresentacao/slide-tutor.jpg",
    imageAlt: "Experiência do Tutor no PetFlow",
    highlights: [
      "Portaria Expressa com GPS pontual e transparência LGPD (zero rastreamento de trajeto)",
      "Diário limpo com refeições, humor, fezes, foto do dia e histórico de hotel",
      "Contratos e aditivos assinados digitalmente com registro de data e IP",
      "Fichas de hotel imprimíveis, gestão de co-tutores e suporte da nescAU",
    ],
    audioSrc: "/audio/apresentacao/slide-2.mp3",
  },
  {
    id: 3,
    tag: "Slide 3 de 5 • Pátio, Banho e Prontuário",
    title: "Operação de pátio sincronizada com a TV e segurança clínica",
    subtitle:
      "Cada medicação, refeição e banho com rastreabilidade clara para monitores, banhistas e veterinária.",
    imageSrc: "/images/apresentacao/slide-patio.jpg",
    imageAlt: "Pátio, Banho e Prontuário no PetFlow",
    highlights: [
      "Modo TV no pátio com alerta visual e sonoro de retirada e chamada do banho em tempo real",
      "Fluxo sincronizado Banho ↔ TV ↔ OK para saber exatamente quem está no banho ou pronto",
      "Check-in estruturado com Remédio 1 e 2, anexo de receita médica e conferência obrigatória no check-out",
      "Abas dedicadas de Alimentação e Medicação com alertas de atraso para a equipe e gerência",
    ],
    audioSrc: "/audio/apresentacao/slide-3.mp3",
  },
  {
    id: 4,
    tag: "Slide 4 de 5 • Gestão, Financeiro e Livro-Caixa",
    title: "Controle financeiro justo, contabilidade organizada e RH integrado",
    subtitle:
      "Fechamento mensal sem dor de cabeça, com regras claras e proteção total dos dados.",
    imageSrc: "/images/apresentacao/slide-gestao.jpg",
    imageAlt: "Gestão, Financeiro e Livro-Caixa no PetFlow",
    highlights: [
      "Mensalidades automáticas por frequência semanal com desconto automático para irmãos",
      "Regra justa de taxa de atraso por blocos após o horário de fechamento da filial",
      "PDV / Loja integrada ao extrato do tutor e Livro-Caixa contábil com exportação CSV e PDF",
      "Gestão de RH, holerites individuais e isolamento multi-tenant em conformidade com a LGPD",
    ],
    audioSrc: "/audio/apresentacao/slide-4.mp3",
  },
  {
    id: 5,
    tag: "Slide 5 de 5 • Implantação Simples",
    title: "Implantação rápida com os aparelhos que você já tem",
    subtitle:
      "Sem servidor local e sem instalação complicada: acesse do navegador e comece com migração assistida.",
    highlights: [
      "Funciona em celulares, tablets e TVs comuns usando apenas um Fire TV ou Mi TV Stick",
      "Migração assistida das planilhas atuais de tutores, cães, vacinas e mensalidades",
      "Ambiente HappyDog Homolog pronto agora para testes com dados das duas unidades",
    ],
    audioSrc: "/audio/apresentacao/slide-5.mp3",
  },
];

const SILENT_SLIDE_DURATION_MS = 12_000;

export function PublicPresentationClient() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSingleSlidePlaying, setIsSingleSlidePlaying] = useState(false);
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(true);
  const [slideProgress, setSlideProgress] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silentIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const playbackSessionRef = useRef(0);
  const activeSlideInClickRef = useRef<number | null>(null);

  function clearTimers() {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (silentIntervalRef.current) {
      clearInterval(silentIntervalRef.current);
      silentIntervalRef.current = null;
    }
  }

  function resetAudioElement() {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
  }

  function stopPlayback() {
    playbackSessionRef.current += 1;
    activeSlideInClickRef.current = null;
    clearTimers();
    resetAudioElement();
    setSlideProgress(0);
  }

  async function playSlideAudio(slideIndex: number, expectedSession: number) {
    const audio = audioRef.current;
    if (!audio) return;

    const targetUrl = `/audio/apresentacao/slide-${slideIndex + 1}.mp3`;
    setAudioError(null);
    setSlideProgress(0);

    try {
      audio.pause();
      audio.src = targetUrl;
      audio.muted = false;
      audio.volume = 1;
      audio.currentTime = 0;
      audio.load();
      await audio.play();
    } catch (err) {
      if (expectedSession !== playbackSessionRef.current) {
        return;
      }
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      const reason =
        err instanceof Error && err.message
          ? err.message
          : "O navegador bloqueou ou não conseguiu reproduzir o áudio.";
      setAudioError(
        `Não foi possível reproduzir a narração deste slide (${reason}). Clique em "Ouvir / Pausar narração" para tentar novamente.`
      );
      setIsPlaying(false);
      setIsSingleSlidePlaying(false);
    }
  }

  useEffect(() => {
    return () => {
      playbackSessionRef.current += 1;
      clearTimers();
      resetAudioElement();
    };
  }, []);

  useEffect(() => {
    clearTimers();

    if (isSingleSlidePlaying) {
      return () => {
        clearTimers();
      };
    }

    const mySession = ++playbackSessionRef.current;

    if (!isPlaying) {
      resetAudioElement();
      setSlideProgress(0);
      return;
    }

    if (!isVoiceEnabled) {
      resetAudioElement();
      setSlideProgress(0);
      const startedAt = Date.now();

      silentIntervalRef.current = setInterval(() => {
        if (mySession !== playbackSessionRef.current) return;
        const elapsed = Date.now() - startedAt;
        const pct = Math.min(100, (elapsed / SILENT_SLIDE_DURATION_MS) * 100);
        setSlideProgress(pct);
      }, 100);

      advanceTimerRef.current = setTimeout(() => {
        if (mySession !== playbackSessionRef.current) return;
        setSlideProgress(100);
        setCurrentSlide((prev) => {
          if (prev >= SLIDES.length - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, SILENT_SLIDE_DURATION_MS);

      return () => {
        clearTimers();
      };
    }

    // Se o play já foi disparado diretamente no clique para este slide (desbloqueio iOS/Android), não reinicia
    if (activeSlideInClickRef.current === currentSlide) {
      activeSlideInClickRef.current = null;
      return;
    }

    void playSlideAudio(currentSlide, mySession);

    return () => {
      clearTimers();
    };
  }, [currentSlide, isPlaying, isVoiceEnabled, isSingleSlidePlaying]);

  const slide = SLIDES[currentSlide];

  function handleAudioTimeUpdate() {
    if ((!isPlaying && !isSingleSlidePlaying) || !isVoiceEnabled) return;
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) {
      return;
    }
    const pct = Math.min(100, Math.max(0, (audio.currentTime / audio.duration) * 100));
    setSlideProgress(pct);
  }

  function handleAudioEnded() {
    if (isSingleSlidePlaying) {
      setIsSingleSlidePlaying(false);
      setSlideProgress(0);
      return;
    }

    if (!isPlaying || !isVoiceEnabled) return;
    const mySession = playbackSessionRef.current;
    setSlideProgress(100);
    clearTimers();

    advanceTimerRef.current = setTimeout(() => {
      if (mySession !== playbackSessionRef.current) return;
      if (currentSlide >= SLIDES.length - 1) {
        setIsPlaying(false);
        setSlideProgress(0);
        return;
      }
      const nextSlide = Math.min(SLIDES.length - 1, currentSlide + 1);
      activeSlideInClickRef.current = nextSlide;
      setCurrentSlide(nextSlide);
      void playSlideAudio(nextSlide, mySession);
    }, 1000);
  }

  function handleAudioError() {
    if (!isPlaying && !isSingleSlidePlaying) return;
    setAudioError(
      `Falha ao carregar o arquivo de áudio do slide ${currentSlide + 1}. Verifique sua conexão e tente novamente.`
    );
    setIsPlaying(false);
    setIsSingleSlidePlaying(false);
  }

  function goToSlide(index: number) {
    const safe = Math.max(0, Math.min(SLIDES.length - 1, index));
    clearTimers();
    resetAudioElement();
    setAudioError(null);
    setSlideProgress(0);
    setIsSingleSlidePlaying(false);
    activeSlideInClickRef.current = null;
    setCurrentSlide(safe);
  }

  function handleTogglePlay() {
    if (isPlaying) {
      stopPlayback();
      setIsPlaying(false);
      setIsSingleSlidePlaying(false);
      return;
    }

    const targetSlide = currentSlide === SLIDES.length - 1 ? 0 : currentSlide;
    clearTimers();
    setAudioError(null);
    setSlideProgress(0);
    setIsVoiceEnabled(true);
    setIsSingleSlidePlaying(false);

    const session = ++playbackSessionRef.current;
    activeSlideInClickRef.current = targetSlide;
    void playSlideAudio(targetSlide, session);

    if (targetSlide !== currentSlide) {
      setCurrentSlide(targetSlide);
    }
    setIsPlaying(true);
  }

  function handleToggleSingleSlideAudio() {
    if (isSingleSlidePlaying || (isPlaying && isVoiceEnabled)) {
      stopPlayback();
      setIsPlaying(false);
      setIsSingleSlidePlaying(false);
      return;
    }

    clearTimers();
    setAudioError(null);
    setIsPlaying(false);
    setIsVoiceEnabled(true);
    setIsSingleSlidePlaying(true);
    const session = ++playbackSessionRef.current;
    activeSlideInClickRef.current = currentSlide;
    void playSlideAudio(currentSlide, session);
  }

  function handleToggleVoice() {
    clearTimers();
    resetAudioElement();
    setAudioError(null);
    setSlideProgress(0);
    setIsSingleSlidePlaying(false);
    activeSlideInClickRef.current = null;
    setIsVoiceEnabled((prev) => !prev);
  }

  function renderVisualFallback(slideId: number) {
    if (slideId === 2) {
      return (
        <div className="flex h-full min-h-[260px] flex-col justify-between rounded-2xl border border-[#E6D9C8] bg-gradient-to-br from-[#FAF6F0] to-[#F3E7D7] p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7C4A21] text-white">
              <MapPinCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-[#7C4A21]">
                Portal do Tutor PetFlow
              </p>
              <p className="text-base font-bold text-[#3E2723]">
                Portaria GPS + Diário + Contratos
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-4">
            <div className="rounded-xl bg-white p-3 shadow-2xs">
              <FileSignature className="h-5 w-5 text-[#7C4A21]" />
              <p className="mt-1.5 text-xs font-bold text-[#3E2723]">
                Assinatura com IP
              </p>
            </div>
            <div className="rounded-xl bg-white p-3 shadow-2xs">
              <Sparkles className="h-5 w-5 text-[#7C4A21]" />
              <p className="mt-1.5 text-xs font-bold text-[#3E2723]">
                Assistente nescAU
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (slideId === 3) {
      return (
        <div className="flex h-full min-h-[260px] flex-col justify-between rounded-2xl border border-[#E6D9C8] bg-gradient-to-br from-[#FAF6F0] to-[#F3E7D7] p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7C4A21] text-white">
              <Tv className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-[#7C4A21]">
                Operação de Pátio
              </p>
              <p className="text-base font-bold text-[#3E2723]">
                Modo TV + Banho + Medicação
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-4">
            <div className="rounded-xl bg-white p-3 shadow-2xs">
              <Bath className="h-5 w-5 text-[#7C4A21]" />
              <p className="mt-1.5 text-xs font-bold text-[#3E2723]">
                Chamada Banho ↔ TV
              </p>
            </div>
            <div className="rounded-xl bg-white p-3 shadow-2xs">
              <ClipboardCheck className="h-5 w-5 text-[#7C4A21]" />
              <p className="mt-1.5 text-xs font-bold text-[#3E2723]">
                Check-out Conferido
              </p>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex h-full min-h-[260px] flex-col justify-between rounded-2xl border border-[#E6D9C8] bg-gradient-to-br from-[#FAF6F0] to-[#F3E7D7] p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7C4A21] text-white">
            <Wallet className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase text-[#7C4A21]">
              Gestão & Contabilidade
            </p>
            <p className="text-base font-bold text-[#3E2723]">
              Livro-Caixa + RH + LGPD
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-4">
          <div className="rounded-xl bg-white p-3 shadow-2xs">
            <ShieldCheck className="h-5 w-5 text-[#7C4A21]" />
            <p className="mt-1.5 text-xs font-bold text-[#3E2723]">
              Isolamento Multi-Filial
            </p>
          </div>
          <div className="rounded-xl bg-white p-3 shadow-2xs">
            <CheckCircle2 className="h-5 w-5 text-[#7C4A21]" />
            <p className="mt-1.5 text-xs font-bold text-[#3E2723]">
              Exportação CSV/PDF
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#3E2723]">
      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={handleAudioTimeUpdate}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
      />

      {/* Barra superior */}
      <header className="border-b border-[#E6D9C8] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
              <PawPrint className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#3E2723]">
                PetFlow • Apresentação Interativa
              </p>
              <p className="text-xs text-[#6D4C41]">
                HappyDog (Paulo Franco) & HappyDoguinhos (Camândulas)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                isPlaying
                  ? "bg-[#3E2723] text-white hover:bg-[#2C1B18]"
                  : "bg-[#7C4A21] text-white hover:bg-[#653B19]"
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="h-4 w-4" />
                  Pausar
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Assistir Apresentação (Modo Vídeo)
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleVoice}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2 text-xs font-semibold text-[#3E2723] transition hover:bg-[#EFE6DA] sm:text-sm"
            >
              {isVoiceEnabled ? (
                <>
                  <Volume2 className="h-4 w-4 text-[#7C4A21]" />
                  Voz Neural Ativa
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4 text-[#8D6E63]" />
                  Mudo (12s/slide)
                </>
              )}
            </button>

            <Link
              href="/login/happydog-homolog"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#7C4A21] bg-white px-3.5 py-2 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#FAF6F0] sm:text-sm"
            >
              Entrar no Sistema
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Conteúdo do slide */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 py-8">
        <div className="rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-sm sm:p-10">
          {/* Barra de progresso do slide em tempo real */}
          <div className="mb-5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE6DA]">
            <div
              className="h-full rounded-full bg-[#7C4A21] transition-[width] duration-150 ease-linear"
              style={{ width: `${slideProgress}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3.5 py-1 text-xs font-bold text-[#7C4A21]">
              <Sparkles className="h-3.5 w-3.5" />
              {slide.tag}
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleSingleSlideAudio}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA]"
              >
                {isSingleSlidePlaying || (isPlaying && isVoiceEnabled) ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    Ouvir / Pausar narração
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    Ouvir / Pausar narração
                  </>
                )}
              </button>
              <span className="text-xs font-semibold text-[#6D4C41]">
                Slide {currentSlide + 1} de {SLIDES.length}
              </span>
            </div>
          </div>

          {audioError ? (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-950">
              {audioError}
            </div>
          ) : null}

          {slide.id === 1 ? (
            <div className="mt-6 grid items-center gap-8 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-7">
                <h1 className="text-2xl font-bold leading-tight text-[#3E2723] sm:text-4xl">
                  {slide.title}
                </h1>
                <p className="text-sm leading-relaxed text-[#6D4C41] sm:text-base">
                  {slide.subtitle}
                </p>

                <ul className="space-y-2.5">
                  {slide.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-[#3E2723]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#7C4A21]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col items-center justify-center gap-6 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-8 lg:col-span-5">
                <div className="flex flex-wrap items-center justify-center gap-6">
                  <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4 shadow-xs">
                    <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#7C4A21] text-white">
                      <PawPrint className="h-10 w-10" />
                    </div>
                    <span className="text-xs font-bold text-[#3E2723]">
                      PetFlow
                    </span>
                  </div>

                  <span className="text-xl font-bold text-[#7C4A21]">+</span>

                  <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4 shadow-xs">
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

                <div className="w-full rounded-xl border border-[#E6D9C8] bg-white px-4 py-3 text-center text-xs text-[#6D4C41]">
                  Preparado para{" "}
                  <strong className="text-[#3E2723]">
                    HappyDog (Paulo Franco)
                  </strong>{" "}
                  e{" "}
                  <strong className="text-[#3E2723]">
                    HappyDoguinhos (Camândulas)
                  </strong>
                </div>
              </div>
            </div>
          ) : slide.id === 5 ? (
            <div className="mt-6 grid items-center gap-8 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-7">
                <h1 className="text-2xl font-bold leading-tight text-[#3E2723] sm:text-3xl">
                  {slide.title}
                </h1>
                <p className="text-sm leading-relaxed text-[#6D4C41] sm:text-base">
                  {slide.subtitle}
                </p>

                <ul className="space-y-2.5">
                  {slide.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-[#3E2723]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#7C4A21]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-2">
                  <Link
                    href="/login/happydog-homolog"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#7C4A21] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#653B19]"
                  >
                    <ShieldCheck className="h-5 w-5" />
                    Acessar Ambiente HappyDog Homolog
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:col-span-5">
                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4">
                  <Smartphone className="h-6 w-6 text-[#7C4A21]" />
                  <p className="mt-2 text-sm font-bold text-[#3E2723]">
                    Celulares
                  </p>
                  <p className="mt-1 text-xs text-[#6D4C41]">
                    Portal do Tutor e diário rápido no pátio.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4">
                  <Tablet className="h-6 w-6 text-[#7C4A21]" />
                  <p className="mt-2 text-sm font-bold text-[#3E2723]">
                    Tablets
                  </p>
                  <p className="mt-1 text-xs text-[#6D4C41]">
                    Check-in, medicações e refeições na mão.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4">
                  <Tv className="h-6 w-6 text-[#7C4A21]" />
                  <p className="mt-2 text-sm font-bold text-[#3E2723]">
                    TV + TV Stick
                  </p>
                  <p className="mt-1 text-xs text-[#6D4C41]">
                    Modo TV no pátio sem comprar computador caro.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4">
                  <Monitor className="h-6 w-6 text-[#7C4A21]" />
                  <p className="mt-2 text-sm font-bold text-[#3E2723]">
                    Recepção
                  </p>
                  <p className="mt-1 text-xs text-[#6D4C41]">
                    Financeiro, contratos e Livro-Caixa no navegador.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-6 grid items-center gap-8 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-6">
                <h1 className="text-2xl font-bold leading-tight text-[#3E2723] sm:text-3xl">
                  {slide.title}
                </h1>
                <p className="text-sm leading-relaxed text-[#6D4C41] sm:text-base">
                  {slide.subtitle}
                </p>

                <ul className="space-y-2.5">
                  {slide.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-[#3E2723]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#7C4A21]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-6">
                {slide.imageSrc && !brokenImages[slide.id] ? (
                  <div className="overflow-hidden rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] shadow-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={slide.imageSrc}
                      alt={slide.imageAlt ?? slide.title}
                      onError={() =>
                        setBrokenImages((prev) => ({
                          ...prev,
                          [slide.id]: true,
                        }))
                      }
                      className="max-h-[380px] w-full object-contain"
                    />
                  </div>
                ) : (
                  renderVisualFallback(slide.id)
                )}
              </div>
            </div>
          )}

          {/* Controles de navegação */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#EFE6DA] pt-6">
            <button
              type="button"
              disabled={currentSlide === 0}
              onClick={() => goToSlide(currentSlide - 1)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#3E2723] transition hover:bg-[#EFE6DA] disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </button>

            <div className="flex items-center gap-2">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goToSlide(idx)}
                  aria-label={`Ir para slide ${idx + 1}`}
                  className={`h-2.5 cursor-pointer rounded-full transition-all ${
                    idx === currentSlide
                      ? "w-8 bg-[#7C4A21]"
                      : "w-2.5 bg-[#DFD2C0] hover:bg-[#B89F82]"
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              disabled={currentSlide === SLIDES.length - 1}
              onClick={() => goToSlide(currentSlide + 1)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19] disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              Próximo
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E6D9C8] bg-[#FFFFFF] px-5 py-4 text-xs text-[#6D4C41]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <span>PetFlow • Gestão para Creches, Hotéis e Centros Caninos</span>
          <div className="flex items-center gap-4">
            <Link href="/privacidade" className="hover:text-[#7C4A21] hover:underline">
              Política de Privacidade
            </Link>
            <Link href="/termos" className="hover:text-[#7C4A21] hover:underline">
              Termos de Uso
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
