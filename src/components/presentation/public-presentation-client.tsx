"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Bath,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Maximize2,
  Monitor,
  Pause,
  PawPrint,
  Play,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tv,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  ACCESS_ACCOUNTS,
  ACCESS_CATEGORIES,
  FEATURE_FILTERS,
  FEATURE_TOUR_ITEMS,
  FIVE_MINUTE_CHECKLIST,
  ROLE_SHOWCASES,
  SLIDES,
  type AccessCategoryId,
  type FeatureCategory,
  type FeatureTourItem,
  type RoleShowcaseItem,
} from "@/components/presentation/presentation-data";

const SILENT_SLIDE_DURATION_MS = 12_000;
const HOMOLOG_LOGIN_URL =
  "https://petflow-main.vercel.app/login/happydog-homolog";

const ROLE_ICONS: Record<RoleShowcaseItem["id"], typeof ShieldCheck> = {
  admin: ShieldCheck,
  coordenador: Users,
  tutor: Smartphone,
  tv: Tv,
  banhista: Bath,
  monitor: UserCheck,
};

export function PublicPresentationClient() {
  // Video / Audio slide player state
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSingleSlidePlaying, setIsSingleSlidePlaying] = useState(false);
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(true);
  const [hasStartedVideo, setHasStartedVideo] = useState(false);
  const [slideProgress, setSlideProgress] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  // Interactive sections state
  const [activeAccessTab, setActiveAccessTab] =
    useState<AccessCategoryId>("admins");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeRoleId, setActiveRoleId] =
    useState<RoleShowcaseItem["id"]>("admin");
  const [featureFilter, setFeatureFilter] = useState<FeatureCategory>("all");
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [lightboxZoom, setLightboxZoom] = useState(false);

  // Modals (Lightbox & Feature detail)
  const [lightboxRoleIndex, setLightboxRoleIndex] = useState<number | null>(null);
  const [selectedFeature, setSelectedFeature] =
    useState<FeatureTourItem | null>(null);

  function toggleChecklistStep(stepId: string) {
    setCheckedSteps((prev) => ({
      ...prev,
      [stepId]: !prev[stepId],
    }));
  }

  const completedChecklistCount = useMemo(
    () => FIVE_MINUTE_CHECKLIST.filter((s) => checkedSteps[s.id]).length,
    [checkedSteps]
  );

  const lightboxRole =
    lightboxRoleIndex !== null ? ROLE_SHOWCASES[lightboxRoleIndex] ?? null : null;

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
      if (expectedSession !== playbackSessionRef.current) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      const reason =
        err instanceof Error && err.message
          ? err.message
          : "O navegador bloqueou ou não conseguiu reproduzir o áudio.";
      setAudioError(
        `Não foi possível reproduzir a narração deste slide (${reason}). Clique em "Assistir Apresentação Narrada" para tentar novamente.`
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
      return () => clearTimers();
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
        setSlideProgress(Math.min(100, (elapsed / SILENT_SLIDE_DURATION_MS) * 100));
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

      return () => clearTimers();
    }

    if (activeSlideInClickRef.current === currentSlide) {
      activeSlideInClickRef.current = null;
      return;
    }

    void playSlideAudio(currentSlide, mySession);

    return () => clearTimers();
  }, [currentSlide, isPlaying, isVoiceEnabled, isSingleSlidePlaying]);

  function handleAudioTimeUpdate() {
    if ((!isPlaying && !isSingleSlidePlaying) || !isVoiceEnabled) return;
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    setSlideProgress(
      Math.min(100, Math.max(0, (audio.currentTime / audio.duration) * 100))
    );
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
      `Falha ao carregar o arquivo de áudio do slide ${currentSlide + 1}.`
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
    setHasStartedVideo(true);
  }

  function handleTogglePlay() {
    setHasStartedVideo(true);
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

  function handleToggleVoice() {
    clearTimers();
    resetAudioElement();
    setAudioError(null);
    setSlideProgress(0);
    setIsSingleSlidePlaying(false);
    activeSlideInClickRef.current = null;
    setIsVoiceEnabled((prev) => !prev);
  }

  async function handleCopy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  const slide = SLIDES[currentSlide];

  const filteredAccounts = useMemo(
    () => ACCESS_ACCOUNTS.filter((acc) => acc.category === activeAccessTab),
    [activeAccessTab]
  );

  const activeRole = useMemo(
    () => ROLE_SHOWCASES.find((r) => r.id === activeRoleId) ?? ROLE_SHOWCASES[0],
    [activeRoleId]
  );

  const filteredFeatures = useMemo(() => {
    if (featureFilter === "all") return FEATURE_TOUR_ITEMS;
    return FEATURE_TOUR_ITEMS.filter((f) => f.category === featureFilter);
  }, [featureFilter]);

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3E2723]">
      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={handleAudioTimeUpdate}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
      />

      {/* Barra de Navegação Fixa */}
      <header className="sticky top-0 z-40 border-b border-[#E6D9C8] bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C4A21] text-white shadow-xs">
              <PawPrint className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#3E2723]">
                PetFlow × HappyDog
              </p>
              <p className="text-[11px] text-[#6D4C41]">
                Central Interativa de Demonstração
              </p>
            </div>
          </div>

          <nav className="hidden items-center gap-1 lg:flex">
            {[
              { href: "#video", label: "1. Vídeo" },
              { href: "#acessos", label: "2. Acessos & Planilha" },
              { href: "#perfis", label: "3. Visão por Perfil (6)" },
              { href: "#funcionalidades", label: "4. Funcionalidades (17)" },
              { href: "#roteiro", label: "5. Roteiro de 5 Min" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#6D4C41] transition hover:bg-[#FAF6F0] hover:text-[#7C4A21]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <a
            href="/login/happydog-homolog"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#653B19] sm:text-sm"
          >
            Abrir Ambiente
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Navegação rápida mobile */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-[#EFE6DA] px-4 py-2 lg:hidden">
          {[
            { href: "#video", label: "1. Vídeo" },
            { href: "#acessos", label: "2. Acessos & Planilha" },
            { href: "#perfis", label: "3. Visão por Perfil (6)" },
            { href: "#funcionalidades", label: "4. Funcionalidades (17)" },
            { href: "#roteiro", label: "5. Roteiro de 5 Min" },
          ].map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-full border border-[#E6D9C8] bg-[#FAF6F0] px-3 py-1 text-[11px] font-semibold text-[#7C4A21]"
            >
              {item.label}
            </a>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-16 px-4 py-8 sm:px-6 lg:py-10">
        {/* ============================================================
            HERO EXECUTIVO DE ALTO IMPACTO
           ============================================================ */}
        <section className="relative overflow-hidden rounded-3xl border border-[#DFD2C0] bg-gradient-to-br from-[#FFFFFF] via-[#FAF6F0] to-[#F3E9DC] p-6 shadow-sm sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E6D9C8] bg-white px-3.5 py-2 shadow-2xs">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#7C4A21] text-white">
                    <PawPrint className="h-4 w-4" />
                  </div>
                  <span className="text-xs font-bold text-[#3E2723]">PetFlow</span>
                  <span className="text-xs font-bold text-[#7C4A21]">×</span>
                  <Image
                    src="/images/happydog-logo.png"
                    alt="HappyDog"
                    width={96}
                    height={32}
                    unoptimized
                    className="h-7 w-auto max-w-[110px] object-contain"
                  />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#7C4A21] ring-1 ring-[#E6D9C8]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Homologação Executiva • Paulo Franco &amp; Camândulas
                </span>
              </div>

              <h1 className="text-3xl font-bold leading-tight tracking-tight text-[#3E2723] sm:text-4xl lg:text-[2.65rem]">
                A gestão completa da sua creche e hotel pet — do check-in ao livro-caixa
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-[#6D4C41] sm:text-base">
                Conecte tutores, recepção, pátio, banho, veterinária e financeiro em uma
                experiência acolhedora, segura pela LGPD e pronta para testar agora com dados reais.
              </p>

              {/* 4 Selos de Destaque */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  "100% Web & PWA iOS/Android",
                  "Diária 24h + Contratos Automáticos",
                  "Pix Valor Exato (Taxa Zero)",
                  "Inteligência + Assistente nescAU",
                ].map((badge) => (
                  <div
                    key={badge}
                    className="flex items-center gap-2 rounded-xl border border-[#E6D9C8] bg-white/90 px-3 py-2.5 text-xs font-semibold text-[#3E2723] shadow-2xs"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#7C4A21]" />
                    <span>{badge}</span>
                  </div>
                ))}
              </div>

              {/* 3 Botões Claros */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#video"
                  onClick={() => {
                    if (!hasStartedVideo && !isPlaying) {
                      handleTogglePlay();
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#653B19]"
                >
                  <Play className="h-4 w-4" />
                  Assistir Vídeo (2 min)
                </a>
                <a
                  href="/login/happydog-homolog"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#7C4A21] bg-white px-5 py-3 text-sm font-bold text-[#7C4A21] shadow-2xs transition hover:bg-[#FAF6F0]"
                >
                  Acessar HappyDog Homolog
                  <ExternalLink className="h-4 w-4" />
                </a>
                <a
                  href="/downloads/acessos-happydog-homolog.xlsx"
                  download
                  className="inline-flex items-center gap-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-4 py-3 text-sm font-semibold text-[#3E2723] transition hover:bg-[#EFE6DA]"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#7C4A21]" />
                  Baixar Planilha (.xlsx)
                </a>
              </div>
            </div>

            {/* Card Visual Lateral */}
            <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-[#E6D9C8] bg-white/95 p-6 text-center shadow-xs lg:col-span-4">
              <Image
                src="/images/happydog-logo.png"
                alt="HappyDog"
                width={180}
                height={120}
                unoptimized
                className="h-24 w-auto max-w-[180px] object-contain"
              />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#3E2723]">
                  Ambiente Vivo Pronto para Teste
                </p>
                <p className="text-xs text-[#6D4C41]">
                  7 logins internos + 10 tutores + 20 cães distribuídos entre Paulo Franco e Camândulas.
                </p>
              </div>
              <a
                href="#roteiro"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF6F0] px-4 py-2 text-xs font-bold text-[#7C4A21] ring-1 ring-[#E6D9C8] transition hover:bg-[#EFE6DA]"
              >
                Ver Roteiro de 5 Minutos
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </section>

        {/* ============================================================
            SEÇÃO 1 — APRESENTAÇÃO EM VÍDEO NARRADO (VOZ FEMININA MP3)
           ============================================================ */}
        <section id="video" className="scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#7C4A21] shadow-2xs ring-1 ring-[#E6D9C8]">
                <Sparkles className="h-3.5 w-3.5" />
                Tour Guiado • 2 minutos
              </span>
              <h2 className="mt-2 text-2xl font-bold text-[#3E2723] sm:text-3xl">
                Apresentação Narrada PetFlow × HappyDog
              </h2>
            </div>
          </div>

          {/* Moldura estilo Player de Vídeo */}
          <div className="relative overflow-hidden rounded-3xl border border-[#DFD2C0] bg-[#FFFFFF] shadow-md">
            {/* Overlay convidativo inicial */}
            {!hasStartedVideo && !isPlaying ? (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#3E2723]/75 p-6 text-center text-white backdrop-blur-[2px]">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#7C4A21] shadow-lg ring-4 ring-white/25">
                  <Play className="ml-1 h-8 w-8 text-white" />
                </div>
                <h2 className="max-w-xl text-xl font-bold sm:text-2xl">
                  Apresentação Executiva PetFlow × HappyDog
                </h2>
                <p className="mt-2 max-w-lg text-xs text-white/85 sm:text-sm">
                  5 slides narrados com voz neural mostrando a operação do Portal do Tutor,
                  Modo TV no Pátio, Banho, Medicação e Livro-Caixa Contábil.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#915828]"
                  >
                    <Play className="h-4 w-4" />
                    Assistir Apresentação Narrada (2 min)
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasStartedVideo(true)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    Explorar slides manualmente
                  </button>
                </div>
              </div>
            ) : null}

            {/* Barra de progresso superior */}
            <div className="h-1.5 w-full bg-[#EFE6DA]">
              <div
                className="h-full bg-[#7C4A21] transition-[width] duration-150 ease-linear"
                style={{ width: `${slideProgress}%` }}
              />
            </div>

            <div className="p-6 sm:p-9">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3.5 py-1 text-xs font-bold text-[#7C4A21]">
                  {slide.tag}
                </span>
                <span className="text-xs font-semibold text-[#6D4C41]">
                  Slide {currentSlide + 1} de {SLIDES.length}
                </span>
              </div>

              {audioError ? (
                <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-950">
                  {audioError}
                </div>
              ) : null}

              {slide.id === 1 ? (
                <div className="mt-6 grid items-center gap-8 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-7">
                    <h2 className="text-2xl font-bold leading-tight text-[#3E2723] sm:text-3xl">
                      {slide.title}
                    </h2>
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

                  <div className="flex flex-col items-center justify-center gap-5 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-7 lg:col-span-5">
                    <div className="flex flex-wrap items-center justify-center gap-5">
                      <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4 shadow-2xs">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#7C4A21] text-white">
                          <PawPrint className="h-8 w-8" />
                        </div>
                        <span className="text-xs font-bold text-[#3E2723]">PetFlow</span>
                      </div>
                      <span className="text-xl font-bold text-[#7C4A21]">×</span>
                      <div className="flex items-center justify-center rounded-2xl bg-white p-4 shadow-2xs">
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
                    <p className="text-center text-xs text-[#6D4C41]">
                      Unidades <strong className="text-[#3E2723]">Paulo Franco</strong> &amp;{" "}
                      <strong className="text-[#3E2723]">Camândulas</strong> integradas
                    </p>
                  </div>
                </div>
              ) : slide.id === 5 ? (
                <div className="mt-6 grid items-center gap-8 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-7">
                    <h2 className="text-2xl font-bold leading-tight text-[#3E2723] sm:text-3xl">
                      {slide.title}
                    </h2>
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

                  <div className="grid grid-cols-2 gap-3 lg:col-span-5">
                    {[
                      {
                        icon: Smartphone,
                        title: "Celulares",
                        desc: "Portal do Tutor e diário rápido no pátio.",
                      },
                      {
                        icon: Tv,
                        title: "TV + TV Stick",
                        desc: "Modo TV com Fire TV ou Mi TV Stick.",
                      },
                      {
                        icon: Monitor,
                        title: "Recepção",
                        desc: "Financeiro, contratos e Livro-Caixa.",
                      },
                      {
                        icon: ShieldCheck,
                        title: "LGPD Nativa",
                        desc: "Aceite de privacidade e isolamento por filial.",
                      },
                    ].map((box) => {
                      const Icon = box.icon;
                      return (
                        <div
                          key={box.title}
                          className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4"
                        >
                          <Icon className="h-5 w-5 text-[#7C4A21]" />
                          <p className="mt-2 text-sm font-bold text-[#3E2723]">
                            {box.title}
                          </p>
                          <p className="mt-1 text-xs text-[#6D4C41]">{box.desc}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="mt-6 grid items-center gap-8 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-6">
                    <h2 className="text-2xl font-bold leading-tight text-[#3E2723] sm:text-3xl">
                      {slide.title}
                    </h2>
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
                    {slide.imageSrc ? (
                      <div className="overflow-hidden rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-2 shadow-xs">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={slide.imageSrc}
                          alt={slide.imageAlt ?? slide.title}
                          className="max-h-[340px] w-full rounded-xl object-contain"
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              )}

              {/* Controles limpos do Player */}
              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE6DA] pt-5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19] sm:text-sm"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-4 w-4" />
                        Pausar
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" />
                        Reproduzir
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
                        Voz Ativa
                      </>
                    ) : (
                      <>
                        <VolumeX className="h-4 w-4 text-[#8D6E63]" />
                        Mudo
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentSlide === 0}
                    onClick={() => goToSlide(currentSlide - 1)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Anterior
                  </button>

                  <div className="flex items-center gap-1.5 px-1">
                    {SLIDES.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => goToSlide(idx)}
                        aria-label={`Slide ${idx + 1}`}
                        className={`h-2.5 cursor-pointer rounded-full transition-all ${
                          idx === currentSlide
                            ? "w-7 bg-[#7C4A21]"
                            : "w-2.5 bg-[#DFD2C0] hover:bg-[#B89F82]"
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={currentSlide === SLIDES.length - 1}
                    onClick={() => goToSlide(currentSlide + 1)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Próximo
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            SEÇÃO 2 — ACESSO AO AMBIENTE HAPPYDOG HOMOLOG & PLANILHA
           ============================================================ */}
        <section id="acessos" className="scroll-mt-24 space-y-6">
          <div className="rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs sm:p-8">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3 py-1 text-xs font-bold text-[#7C4A21]">
                  <KeyRound className="h-3.5 w-3.5" />
                  Ambiente de Testes Pronto
                </span>
                <h2 className="text-2xl font-bold text-[#3E2723]">
                  Acesso ao Ambiente HappyDog Homolog &amp; Planilha de Logins
                </h2>
                <p className="max-w-2xl text-sm text-[#6D4C41]">
                  Todos os perfis (sócias, equipe, TV do pátio e 10 tutores de exemplo) já
                  estão cadastrados com dados reais das unidades Paulo Franco e Camândulas.
                </p>
                <p className="text-xs font-medium text-[#7C4A21]">
                  Link direto:{" "}
                  <span className="underline">{HOMOLOG_LOGIN_URL}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href="/login/happydog-homolog"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#653B19]"
                >
                  Acessar Ambiente de Testes
                  <ExternalLink className="h-4 w-4" />
                </a>
                <a
                  href="/downloads/acessos-happydog-homolog.xlsx"
                  download
                  className="inline-flex items-center gap-2 rounded-xl border border-[#7C4A21] bg-white px-4 py-3 text-xs font-bold text-[#7C4A21] transition hover:bg-[#FAF6F0] sm:text-sm"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Baixar Planilha Excel (.xlsx)
                </a>
                <a
                  href="/downloads/acessos-happydog-homolog.csv"
                  download
                  className="inline-flex items-center gap-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-4 py-3 text-xs font-semibold text-[#3E2723] transition hover:bg-[#EFE6DA] sm:text-sm"
                >
                  <Download className="h-4 w-4 text-[#7C4A21]" />
                  Baixar CSV (.csv)
                </a>
              </div>
            </div>

            {/* Abas de Categoria */}
            <div className="mt-7 flex flex-wrap gap-2 border-b border-[#EFE6DA] pb-4">
              {ACCESS_CATEGORIES.map((cat) => {
                const active = activeAccessTab === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveAccessTab(cat.id)}
                    className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                      active
                        ? "bg-[#7C4A21] text-white shadow-2xs"
                        : "border border-[#E6D9C8] bg-[#FAF6F0] text-[#6D4C41] hover:bg-[#EFE6DA] hover:text-[#3E2723]"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Tabela / Cartões de Logins */}
            <div className="mt-5 grid gap-3.5 md:grid-cols-2">
              {filteredAccounts.map((acc) => {
                const emailKey = `${acc.id}-email`;
                const pwdKey = `${acc.id}-pwd`;
                return (
                  <div
                    key={acc.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0]/70 p-4 transition hover:border-[#CBB69C]"
                  >
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#3E2723]">{acc.name}</p>
                          <p className="text-xs font-medium text-[#6D4C41]">
                            {acc.roleOrDogs}
                          </p>
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#7C4A21] ring-1 ring-[#E6D9C8]">
                          {acc.branch}
                        </span>
                      </div>

                      <p className="mt-2.5 rounded-lg bg-white px-3 py-1.5 text-xs text-[#6D4C41] ring-1 ring-[#EFE6DA]">
                        <strong className="text-[#7C4A21]">O que testar:</strong>{" "}
                        {acc.testTag}
                      </p>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E6D9C8] bg-white px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase text-[#8D6E63]">
                            E-mail
                          </p>
                          <p className="truncate text-xs font-semibold text-[#3E2723]">
                            {acc.email}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(emailKey, acc.email)}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                        >
                          {copiedKey === emailKey ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-700" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copiar
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E6D9C8] bg-white px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase text-[#8D6E63]">
                            Senha
                          </p>
                          <p className="truncate font-mono text-xs font-bold text-[#7C4A21]">
                            {acc.password}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(pwdKey, acc.password)}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                        >
                          {copiedKey === pwdKey ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-700" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copiar
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============================================================
            SEÇÃO 3 — O QUE CADA PERFIL ENXERGA
           ============================================================ */}
        <section id="perfis" className="scroll-mt-24 space-y-6">
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#7C4A21] ring-1 ring-[#E6D9C8]">
              <Users className="h-3.5 w-3.5" />
              Visão por Função
            </span>
            <h2 className="mt-2 text-2xl font-bold text-[#3E2723] sm:text-3xl">
              O que cada perfil enxerga no PetFlow
            </h2>
            <p className="mx-auto mt-1 max-w-2xl text-sm text-[#6D4C41]">
              Cada pessoa vê exatamente o que precisa para trabalhar ou acompanhar seu cão,
              com telas reais capturadas do ambiente HappyDog Homolog.
            </p>
          </div>

          {/* Seletor de 6 Perfis */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {ROLE_SHOWCASES.map((role) => {
              const Icon = ROLE_ICONS[role.id];
              const isSelected = role.id === activeRoleId;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setActiveRoleId(role.id)}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-xs font-bold transition sm:text-sm ${
                    isSelected
                      ? "border-[#7C4A21] bg-[#7C4A21] text-white shadow-sm"
                      : "border-[#E6D9C8] bg-white text-[#3E2723] hover:bg-[#FAF6F0]"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isSelected ? "text-white" : "text-[#7C4A21]"
                    }`}
                  />
                  <span>{role.label}</span>
                </button>
              );
            })}
          </div>

          {/* Showcase do Perfil Selecionado */}
          <div className="rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs sm:p-8">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-5">
                <div>
                  <span className="inline-block rounded-full bg-[#FAF6F0] px-3 py-1 text-xs font-bold text-[#7C4A21]">
                    {activeRole.label}
                  </span>
                  <h3 className="mt-2 text-xl font-bold text-[#3E2723] sm:text-2xl">
                    {activeRole.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6D4C41]">
                    {activeRole.subtitle}
                  </p>
                </div>

                <ul className="space-y-2.5">
                  {activeRole.benefits.map((b) => (
                    <li
                      key={b}
                      className="flex items-start gap-2.5 text-sm text-[#3E2723]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#7C4A21]" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>

                <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
                    Testar este perfil agora
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#3E2723]">
                        {activeRole.loginEmail}
                      </p>
                      <p className="font-mono text-[#6D4C41]">
                        Senha: <strong>{activeRole.loginPassword}</strong> • Rota:{" "}
                        {activeRole.routeHint}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(`role-${activeRole.id}`, activeRole.loginEmail)
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1.5 font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                      >
                        {copiedKey === `role-${activeRole.id}` ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copiar E-mail
                          </>
                        )}
                      </button>
                      <a
                        href="/login/happydog-homolog"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#7C4A21] px-3 py-1.5 font-semibold text-white hover:bg-[#653B19]"
                      >
                        Abrir
                        <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Moldura Visual (Smartphone ou Navegador/TV) */}
              <div className="flex justify-center lg:col-span-7">
                {activeRole.isMobileFrame ? (
                  <button
                    type="button"
                    onClick={() => {
                      const idx = ROLE_SHOWCASES.findIndex((r) => r.id === activeRole.id);
                      setLightboxZoom(false);
                      setLightboxRoleIndex(idx >= 0 ? idx : 0);
                    }}
                    className="group relative cursor-pointer rounded-[2.2rem] border-[8px] border-[#3E2723] bg-[#3E2723] p-1.5 shadow-xl transition hover:scale-[1.01]"
                  >
                    <div className="mx-auto mb-1.5 h-1.5 w-16 rounded-full bg-[#6D4C41]" />
                    <div className="relative overflow-hidden rounded-[1.6rem] bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeRole.imageSrc}
                        alt={activeRole.title}
                        className="h-[460px] w-auto object-contain"
                      />
                      <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-[#3E2723]/80 px-2.5 py-1 text-[11px] font-semibold text-white opacity-90 transition group-hover:opacity-100">
                        <Maximize2 className="h-3 w-3" />
                        Ampliar
                      </span>
                    </div>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const idx = ROLE_SHOWCASES.findIndex((r) => r.id === activeRole.id);
                      setLightboxZoom(false);
                      setLightboxRoleIndex(idx >= 0 ? idx : 0);
                    }}
                    className="group relative w-full cursor-pointer overflow-hidden rounded-2xl border border-[#DFD2C0] bg-[#FAF6F0] shadow-md transition hover:border-[#7C4A21]"
                  >
                    <div className="flex items-center justify-between border-b border-[#E6D9C8] bg-[#EFE6DA] px-4 py-2">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#C97A63]" />
                        <span className="h-2.5 w-2.5 rounded-full bg-[#D9A95B]" />
                        <span className="h-2.5 w-2.5 rounded-full bg-[#7A9E7E]" />
                      </div>
                      <span className="text-[11px] font-medium text-[#6D4C41]">
                        petflow-main.vercel.app{activeRole.routeHint}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7C4A21]">
                        <Maximize2 className="h-3 w-3" />
                        Tela cheia
                      </span>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeRole.imageSrc}
                      alt={activeRole.title}
                      className="w-full object-contain"
                    />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            SEÇÃO 4 — DEMONSTRAÇÃO PASSO A PASSO DAS 17 FUNCIONALIDADES
           ============================================================ */}
        <section id="funcionalidades" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#7C4A21] ring-1 ring-[#E6D9C8]">
                Guia Visual Completo
              </span>
              <h2 className="mt-2 text-2xl font-bold text-[#3E2723] sm:text-3xl">
                17 Funcionalidades na Prática
              </h2>
              <p className="mt-1 text-sm text-[#6D4C41]">
                Clique em qualquer tela para ampliar em alta resolução e ver o passo a passo de uso.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FEATURE_FILTERS.map((f) => {
                const active = featureFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFeatureFilter(f.id)}
                    className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      active
                        ? "bg-[#7C4A21] text-white"
                        : "border border-[#E6D9C8] bg-white text-[#6D4C41] hover:bg-[#FAF6F0]"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredFeatures.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedFeature(item)}
                className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] text-left shadow-xs transition hover:-translate-y-0.5 hover:border-[#7C4A21] hover:shadow-md"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#EFE6DA] bg-[#FAF6F0]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.imageSrc}
                    alt={item.title}
                    className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-[1.03]"
                  />
                  <span className="absolute top-2.5 left-2.5 rounded-full bg-[#3E2723]/80 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {item.categoryLabel}
                  </span>
                  <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#7C4A21] shadow-xs">
                    <Maximize2 className="h-3 w-3" />
                    Ver detalhes
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <p className="text-base font-bold text-[#3E2723]">
                      {idx + 1}. {item.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#6D4C41]">
                      {item.shortDesc}
                    </p>
                  </div>
                  <p className="mt-3 text-xs font-bold text-[#7C4A21] group-hover:underline">
                    Abrir passo a passo →
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* ============================================================
            SEÇÃO 5 — ROTEIRO INTERATIVO "TESTE EM 5 MINUTOS"
           ============================================================ */}
        <section id="roteiro" className="scroll-mt-24 space-y-6">
          <div className="rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3 py-1 text-xs font-bold text-[#7C4A21] ring-1 ring-[#E6D9C8]">
                  Checklist Interativo
                </span>
                <h2 className="mt-2 text-2xl font-bold text-[#3E2723] sm:text-3xl">
                  Roteiro &ldquo;Teste em 5 Minutos&rdquo;
                </h2>
                <p className="mt-1 text-sm text-[#6D4C41]">
                  Marque os passos abaixo conforme for validando os principais fluxos do PetFlow.
                </p>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] px-4 py-3">
                <div>
                  <p className="text-[11px] font-bold uppercase text-[#6D4C41]">
                    Progresso
                  </p>
                  <p className="text-lg font-bold text-[#7C4A21]">
                    {completedChecklistCount} de {FIVE_MINUTE_CHECKLIST.length}
                  </p>
                </div>
                {completedChecklistCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setCheckedSteps({})}
                    className="cursor-pointer rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1 text-xs font-semibold text-[#6D4C41] hover:bg-[#EFE6DA]"
                  >
                    Reiniciar
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#EFE6DA]">
              <div
                className="h-full bg-[#7C4A21] transition-all duration-300"
                style={{
                  width: `${(completedChecklistCount / FIVE_MINUTE_CHECKLIST.length) * 100}%`,
                }}
              />
            </div>

            <div className="mt-6 space-y-3">
              {FIVE_MINUTE_CHECKLIST.map((step) => {
                const checked = Boolean(checkedSteps[step.id]);
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => toggleChecklistStep(step.id)}
                    className={`flex w-full cursor-pointer items-start gap-4 rounded-2xl border p-4 text-left transition ${
                      checked
                        ? "border-emerald-300 bg-emerald-50/50"
                        : "border-[#E6D9C8] bg-[#FAF6F0]/60 hover:border-[#7C4A21]"
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition ${
                        checked
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-[#CBB69C] bg-white text-transparent"
                      }`}
                    >
                      <Check className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p
                          className={`text-sm font-bold sm:text-base ${
                            checked
                              ? "text-emerald-950 line-through"
                              : "text-[#3E2723]"
                          }`}
                        >
                          {step.stepNumber}. {step.title}
                        </p>
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#7C4A21] ring-1 ring-[#E6D9C8]">
                          {step.profileHint}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#6D4C41] sm:text-sm">
                        {step.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-12 border-t border-[#E6D9C8] bg-[#FFFFFF] px-5 py-5 text-xs text-[#6D4C41]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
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

      {/* Lightbox Tela Cheia com Zoom e Navegação (Seção 3) */}
      {lightboxRole && lightboxRoleIndex !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setLightboxRoleIndex(null)}
        >
          <div
            className="relative max-h-[94vh] w-full max-w-6xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3 px-2">
              <div>
                <p className="text-sm font-bold text-[#3E2723]">
                  {lightboxRole.label} — {lightboxRole.title}
                </p>
                <p className="text-xs text-[#6D4C41]">
                  {lightboxRoleIndex + 1} de {ROLE_SHOWCASES.length} perfis • Clique na imagem para{" "}
                  {lightboxZoom ? "reduzir" : "dar zoom"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxRoleIndex(
                      (lightboxRoleIndex - 1 + ROLE_SHOWCASES.length) %
                        ROLE_SHOWCASES.length
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E6D9C8] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxRoleIndex(
                      (lightboxRoleIndex + 1) % ROLE_SHOWCASES.length
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E6D9C8] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
                >
                  Próximo
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxRoleIndex(null)}
                  className="cursor-pointer rounded-lg bg-[#FAF6F0] p-1.5 text-[#3E2723] hover:bg-[#EFE6DA]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="max-h-[82vh] overflow-auto rounded-xl bg-[#FAF6F0] p-2 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxRole.imageSrc}
                alt={lightboxRole.title}
                onClick={() => setLightboxZoom((z) => !z)}
                className={`mx-auto cursor-zoom-in rounded-xl object-contain transition-transform duration-200 ${
                  lightboxZoom
                    ? "max-h-none w-full scale-110 cursor-zoom-out"
                    : "max-h-[78vh] w-auto"
                }`}
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Modal de Detalhes da Funcionalidade (Seção 4) */}
      {selectedFeature ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={() => setSelectedFeature(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-2xl sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-block rounded-full bg-[#FAF6F0] px-3 py-1 text-xs font-bold text-[#7C4A21]">
                  {selectedFeature.categoryLabel}
                </span>
                <h3 className="mt-2 text-xl font-bold text-[#3E2723] sm:text-2xl">
                  {selectedFeature.title}
                </h3>
                <p className="mt-1 text-sm text-[#6D4C41]">
                  {selectedFeature.shortDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFeature(null)}
                className="cursor-pointer rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-2 text-[#3E2723] hover:bg-[#EFE6DA]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 overflow-hidden rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedFeature.imageSrc}
                alt={selectedFeature.title}
                className="max-h-[440px] w-full rounded-xl object-contain"
              />
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-12">
              <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4 md:col-span-7">
                <p className="text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
                  Como funciona na prática
                </p>
                <ol className="mt-2.5 space-y-2 text-sm text-[#3E2723]">
                  {selectedFeature.howItWorks.map((step, idx) => (
                    <li key={step} className="flex items-start gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#7C4A21] text-[11px] font-bold text-white">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#DFD2C0] bg-white p-4 md:col-span-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
                    Como testar em 30 segundos
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#3E2723]">
                    {selectedFeature.testIn30Sec}
                  </p>
                </div>
                <a
                  href="/login/happydog-homolog"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#653B19]"
                >
                  Testar no HappyDog Homolog
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
