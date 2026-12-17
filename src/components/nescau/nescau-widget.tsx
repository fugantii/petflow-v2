"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface NescauWidgetProps {
  contextMode: "dashboard" | "tutor";
  tenantName?: string;
  isSuperAdmin?: boolean;
  canSeeDiagnostics?: boolean;
  canSeeExecutiveChips?: boolean;
  canUseBasicFaq?: boolean;
  canUseOperations?: boolean;
  canUseFinancial?: boolean;
}

const QUICK_START_CHIPS = [
  "Quanto custa o hotel?",
  "Planos e preços da creche",
  "Qual é a sua história?",
  "Curiosidade sobre lobos e cães",
] as const;

const OPERATIONAL_QUICK_CHIPS = [
  "Picos de entrada e saída",
  "Cães nos próximos feriados",
  "Aniversariantes do mês",
] as const;

const FINANCIAL_QUICK_CHIPS = ["Resumo financeiro do mês"] as const;

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function NescauWidget({
  contextMode,
  tenantName = "PetFlow",
  isSuperAdmin = false,
  canSeeDiagnostics = false,
  canSeeExecutiveChips = false,
  canUseBasicFaq = true,
  canUseOperations,
  canUseFinancial,
}: NescauWidgetProps) {
  const showFinancialChips =
    contextMode === "dashboard" && (canUseFinancial ?? canSeeExecutiveChips);
  const showOperationalChips =
    contextMode === "dashboard" && (canUseOperations ?? canSeeExecutiveChips);
  const visibleQuickChips = [
    ...(showFinancialChips ? FINANCIAL_QUICK_CHIPS : []),
    ...(showOperationalChips ? OPERATIONAL_QUICK_CHIPS : []),
    ...(canUseBasicFaq ? QUICK_START_CHIPS : []),
  ];
  const showDiagnostics = canSeeDiagnostics || isSuperAdmin;
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [engineStatus, setEngineStatus] = useState<"gemini" | "fallback" | null>(
    null
  );
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      role: "assistant",
      content: `Olá! Eu sou a nescAU, assistente da ${tenantName}. Posso ajudar com horários, regras, adaptação, banhos, hotel e datas. Como posso ajudar hoje?`,
    },
  ]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVoiceSupported(Boolean(getSpeechRecognitionCtor()));
    setTtsSupported(
      typeof window !== "undefined" && "speechSynthesis" in window
    );

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  function stopSpeaking() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  }

  function speakMessage(msg: ChatMessage) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingMessageId === msg.id) {
      stopSpeaking();
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = msg.content.replace(/[*_`#•]/g, " ").trim();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "pt-BR";
    utterance.rate = 1.02;

    const voices = window.speechSynthesis.getVoices();
    const ptVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith("pt-br")) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("pt"));
    if (ptVoice) {
      utterance.voice = ptVoice;
    }

    utterance.onend = () => {
      setSpeakingMessageId((curr) => (curr === msg.id ? null : curr));
    };
    utterance.onerror = () => {
      setSpeakingMessageId((curr) => (curr === msg.id ? null : curr));
    };

    setSpeakingMessageId(msg.id);
    window.speechSynthesis.speak(utterance);
  }

  function toggleVoiceInput() {
    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    const recognition = new Ctor();
    recognition.lang = "pt-BR";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript.trim()) {
        setInput((prev) =>
          prev.trim() ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()
        );
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    try {
      recognition.start();
    } catch {
      setIsListening(false);
    }
  }

  async function sendQuestion(rawText: string) {
    const trimmed = rawText.trim().slice(0, 500);
    if (!trimmed || isLoading) return;

    const historyPayload = messages
      .filter((m) => m.id !== "welcome")
      .slice(-8)
      .map((m) => ({
        role: m.role,
        text: m.content.slice(0, 500),
      }));

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/nescau/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          contextMode,
          history: historyPayload,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        error?: string;
        engine?: "gemini" | "fallback";
        fallbackReason?: string;
        modelUsed?: string;
      };

      if (res.ok && data.engine) {
        setEngineStatus(data.engine);
        setModelUsed(data.engine === "gemini" ? (data.modelUsed ?? null) : null);
        setFallbackReason(
          data.engine === "fallback" ? (data.fallbackReason ?? null) : null
        );
      }

      const replyContent =
        res.ok && data.reply
          ? data.reply
          : data.error ||
            "Desculpe, não consegui consultar os dados agora. Tente novamente em instantes.";

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: replyContent,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content:
            "Ops! Tive uma instabilidade de conexão. Verifique sua internet ou fale com a recepção pelo Chat Direto.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    await sendQuestion(input);
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 print:hidden">
      {isOpen ? (
        <div className="flex h-[480px] w-[min(92vw,370px)] flex-col overflow-hidden rounded-2xl border border-[#DFD2C0] bg-[#FFFFFF] shadow-2xl">
          {/* Header Sépia */}
          <div className="border-b border-[#E6D9C8] bg-[#7C4A21] text-white">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2.5">
                {!avatarError ? (
                  <Image
                    src="/images/nescau-avatar.jpg"
                    alt="nescAU"
                    width={36}
                    height={36}
                    unoptimized
                    onError={() => setAvatarError(true)}
                    className="h-9 w-9 rounded-full border border-white/40 bg-white object-contain"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-white">
                    <Sparkles className="h-4 w-4" />
                  </div>
                )}
                <div>
                  <p className="text-sm font-bold leading-tight">nescAU</p>
                  <p className="text-[11px] text-[#F3D5B5]">
                    Assistente Virtual PetFlow
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setIsOpen(false);
                }}
                className="cursor-pointer rounded-lg p-1.5 text-white/90 transition hover:bg-white/15"
                aria-label="Fechar nescAU"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {showDiagnostics && engineStatus ? (
              <div className="border-t border-white/15 bg-[#6A3D1A] px-4 py-1.5">
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    engineStatus === "gemini"
                      ? "border border-emerald-300/30 bg-emerald-500/20 text-emerald-100"
                      : "border border-amber-300/30 bg-amber-500/20 text-amber-100"
                  }`}
                >
                  {engineStatus === "gemini"
                    ? modelUsed
                      ? `IA ativa (${modelUsed})`
                      : "IA ativa"
                    : `Modo local: ${fallbackReason ?? "FALLBACK"}`}
                </span>
              </div>
            ) : null}
          </div>

          {/* Histórico */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#FAF6F0] p-4">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const isSpeaking = speakingMessageId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isUser ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs sm:text-sm ${
                      isUser
                        ? "bg-[#7C4A21] text-white"
                        : "border border-[#E6D9C8] bg-white text-[#3E2723]"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                    {!isUser && ttsSupported ? (
                      <button
                        type="button"
                        onClick={() => speakMessage(msg)}
                        className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#FAF6F0] px-2 py-1 text-[11px] font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA]"
                      >
                        {isSpeaking ? (
                          <>
                            <VolumeX className="h-3 w-3" />
                            Parar áudio
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3 w-3" />
                            Ouvir resposta
                          </>
                        )}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}

            {messages.length === 1 && !isLoading && visibleQuickChips.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {visibleQuickChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void sendQuestion(chip)}
                    className="cursor-pointer rounded-full border border-[#DFD2C0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#7C4A21] shadow-2xs transition hover:bg-[#EFE6DA]"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            ) : null}

            {isLoading ? (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E6D9C8] bg-white px-3.5 py-2 text-xs text-[#6D4C41]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7C4A21]" />
                  nescAU está pensando...
                </div>
              </div>
            ) : null}
            <div ref={scrollEndRef} />
          </div>

          {/* Entrada de texto e voz */}
          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-[#E6D9C8] bg-white p-3"
          >
            {voiceSupported ? (
              <button
                type="button"
                onClick={toggleVoiceInput}
                title={
                  isListening
                    ? "Parar gravação de voz"
                    : "Falar pergunta por voz (pt-BR)"
                }
                className={`cursor-pointer rounded-xl border p-2 transition ${
                  isListening
                    ? "border-red-300 bg-red-50 text-red-700"
                    : "border-[#DFD2C0] bg-[#FAF6F0] text-[#7C4A21] hover:bg-[#EFE6DA]"
                }`}
              >
                {isListening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
            ) : null}

            <input
              type="text"
              maxLength={500}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isListening ? "Ouvindo..." : "Pergunte à nescAU..."
              }
              className="min-w-0 flex-1 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/70 px-3 py-2 text-xs text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none sm:text-sm"
            />

            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-[#7C4A21] p-2.5 text-white transition hover:bg-[#653B19] disabled:opacity-50"
              aria-label="Enviar pergunta para nescAU"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex cursor-pointer items-center gap-2.5 rounded-full border border-[#DFD2C0] bg-[#7C4A21] py-2 pl-2.5 pr-4 text-white shadow-lg transition hover:bg-[#653B19]"
        >
          {!avatarError ? (
            <Image
              src="/images/nescau-avatar.jpg"
              alt="nescAU"
              width={32}
              height={32}
              unoptimized
              onError={() => setAvatarError(true)}
              className="h-8 w-8 rounded-full border border-white/50 bg-white object-contain"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
              <Sparkles className="h-4 w-4" />
            </div>
          )}
          <span className="text-xs font-bold tracking-wide sm:text-sm">
            nescAU
          </span>
        </button>
      )}
    </div>
  );
}
