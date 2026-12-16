"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import {
  ImagePlus,
  Megaphone,
  MessageSquare,
  Search,
  Send,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  deleteBoardMessageAction,
  publishAnnouncementAction,
  sendDirectMessageStaffAction,
} from "@/app/actions/message-actions";
import { formatDateBR, formatTimeSP } from "@/lib/date";
import { optimizeImageToDataUrl } from "@/lib/image-client";

export interface MessagesTutorSummary {
  id: string;
  name: string;
  phone: string;
  dogNames: string[];
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unreadCount: number;
}

export interface DirectMessageItem {
  id: string;
  tutorId: string;
  senderUserId: string;
  senderName: string;
  isFromStaff: boolean;
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

export interface AnnouncementItem {
  id: string;
  senderUserId: string;
  senderName: string;
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

interface MessagesClientProps {
  branchName: string;
  currentUserId: string;
  canManage: boolean;
  initialTutorId?: string | null;
  tutors: MessagesTutorSummary[];
  directMessages: DirectMessageItem[];
  announcements: AnnouncementItem[];
}

export function MessagesClient({
  branchName,
  currentUserId,
  canManage,
  initialTutorId = null,
  tutors,
  directMessages,
  announcements,
}: MessagesClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"direct" | "announcements">(
    "direct"
  );
  const [searchTerm, setSearchTerm] = useState("");
  const resolvedInitialTutorId =
    initialTutorId && tutors.some((t) => t.id === initialTutorId)
      ? initialTutorId
      : (tutors[0]?.id ?? "");
  const [selectedTutorId, setSelectedTutorId] = useState<string>(
    resolvedInitialTutorId
  );
  const [unreadByTutor, setUnreadByTutor] = useState<Record<string, number>>(
    () =>
      Object.fromEntries(tutors.map((t) => [t.id, t.unreadCount]))
  );
  const markingTutorRef = useRef<string | null>(null);

  useEffect(() => {
    setUnreadByTutor(
      Object.fromEntries(tutors.map((t) => [t.id, t.unreadCount]))
    );
  }, [tutors]);

  useEffect(() => {
    if (
      initialTutorId &&
      tutors.some((t) => t.id === initialTutorId)
    ) {
      setSelectedTutorId(initialTutorId);
    }
  }, [initialTutorId, tutors]);

  const markTutorConversationRead = useCallback(
    async (tutorId: string) => {
      if (!tutorId || markingTutorRef.current === tutorId) return;
      markingTutorRef.current = tutorId;
      setUnreadByTutor((prev) => ({ ...prev, [tutorId]: 0 }));
      try {
        const res = await fetch("/api/messages/mark-read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tutorId }),
        });
        if (res.ok) {
          const data = (await res.json()) as { unreadCount?: number };
          if (typeof data.unreadCount === "number") {
            window.dispatchEvent(
              new CustomEvent("petflow:unread-messages", {
                detail: { count: data.unreadCount },
              })
            );
          }
          router.refresh();
        }
      } catch {
        // Silencia falhas transitórias de rede
      } finally {
        if (markingTutorRef.current === tutorId) {
          markingTutorRef.current = null;
        }
      }
    },
    [router]
  );

  useEffect(() => {
    if (!selectedTutorId) return;
    const unread =
      unreadByTutor[selectedTutorId] ??
      tutors.find((t) => t.id === selectedTutorId)?.unreadCount ??
      0;
    if (unread > 0) {
      void markTutorConversationRead(selectedTutorId);
    }
  }, [selectedTutorId, unreadByTutor, tutors, markTutorConversationRead]);

  // Chat Individual
  const [directContent, setDirectContent] = useState("");
  const [directAttachment, setDirectAttachment] = useState<string | null>(null);
  const directFileRef = useRef<HTMLInputElement | null>(null);

  // Mural de Avisos
  const [announcementContent, setAnnouncementContent] = useState("");
  const [announcementAttachment, setAnnouncementAttachment] = useState<
    string | null
  >(null);
  const announcementFileRef = useRef<HTMLInputElement | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const filteredTutors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return tutors;
    return tutors.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.dogNames.some((d) => d.toLowerCase().includes(q))
    );
  }, [tutors, searchTerm]);

  const selectedTutor = useMemo(
    () => tutors.find((t) => t.id === selectedTutorId) ?? null,
    [tutors, selectedTutorId]
  );

  const activeConversation = useMemo(
    () =>
      directMessages.filter((msg) => msg.tutorId === selectedTutorId),
    [directMessages, selectedTutorId]
  );

  async function handleSelectImage(
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string | null) => void
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const optimized = await optimizeImageToDataUrl(file, 900, 0.78);
      setter(optimized);
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Não foi possível carregar a imagem.",
      });
    } finally {
      e.target.value = "";
    }
  }

  function handleSendDirect(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTutorId) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await sendDirectMessageStaffAction({
        tutorId: selectedTutorId,
        content: directContent,
        attachmentUrl: directAttachment,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setDirectContent("");
        setDirectAttachment(null);
        await markTutorConversationRead(selectedTutorId);
        router.refresh();
      }
    });
  }

  function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await publishAnnouncementAction({
        content: announcementContent,
        attachmentUrl: announcementAttachment,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setAnnouncementContent("");
        setAnnouncementAttachment(null);
        router.refresh();
      }
    });
  }

  function handleDeleteAnnouncement(messageId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteBoardMessageAction(messageId);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs">
        <div>
          <h2 className="text-xl font-semibold text-[#3E2723]">
            Central de Mensagens & Mural
          </h2>
          <p className="mt-1 text-sm text-[#6D4C41]">
            Comunicação direta com tutores e avisos gerais da unidade{" "}
            <strong>{branchName}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-[#FAF6F0] p-1">
          <button
            type="button"
            onClick={() => setActiveTab("direct")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              activeTab === "direct"
                ? "bg-[#7C4A21] text-white shadow-xs"
                : "text-[#5D4037] hover:bg-[#EFE6DA]"
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            Chat Individual ({tutors.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("announcements")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              activeTab === "announcements"
                ? "bg-[#7C4A21] text-white shadow-xs"
                : "text-[#5D4037] hover:bg-[#EFE6DA]"
            }`}
          >
            <Megaphone className="h-4 w-4" />
            Mural de Avisos ({announcements.length})
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-semibold sm:text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer underline"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {activeTab === "direct" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Lista de tutores à esquerda */}
          <div className="flex flex-col rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] shadow-xs lg:col-span-4">
            <div className="border-b border-[#EFE6DA] p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar tutor ou cão..."
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/70 py-2 pl-9 pr-3 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="max-h-[540px] flex-1 divide-y divide-[#EFE6DA] overflow-y-auto">
              {filteredTutors.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#6D4C41]">
                  Nenhum tutor encontrado nesta filial.
                </div>
              ) : (
                filteredTutors.map((tutor) => {
                  const isSelected = tutor.id === selectedTutorId;
                  const tutorUnread = unreadByTutor[tutor.id] ?? tutor.unreadCount;
                  return (
                    <button
                      key={tutor.id}
                      type="button"
                      onClick={() => {
                        setSelectedTutorId(tutor.id);
                        if (tutorUnread > 0) {
                          void markTutorConversationRead(tutor.id);
                        }
                      }}
                      className={`w-full cursor-pointer px-4 py-3.5 text-left transition ${
                        isSelected
                          ? "bg-[#FAF6F0] ring-1 ring-inset ring-[#7C4A21]/30"
                          : "hover:bg-[#FAF6F0]/60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p
                              className={`truncate text-sm text-[#3E2723] ${
                                tutorUnread > 0 ? "font-bold" : "font-semibold"
                              }`}
                            >
                              {tutor.name}
                            </p>
                            {tutorUnread > 0 ? (
                              <span className="shrink-0 rounded-full bg-[#7C4A21] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                                {tutorUnread}
                              </span>
                            ) : null}
                          </div>
                          <p className="truncate text-xs text-[#7C4A21]">
                            {tutor.dogNames.length > 0
                              ? tutor.dogNames.join(", ")
                              : "Sem cães ativos"}
                          </p>
                        </div>
                        {tutor.lastMessageAt ? (
                          <span className="shrink-0 text-[11px] text-[#8D6E63]">
                            {formatTimeSP(tutor.lastMessageAt)}
                          </span>
                        ) : null}
                      </div>
                      {tutor.lastMessagePreview ? (
                        <p className="mt-1 truncate text-xs text-[#6D4C41]">
                          {tutor.lastMessagePreview}
                        </p>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Conversa à direita */}
          <div className="flex min-h-[540px] flex-col rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] shadow-xs lg:col-span-8">
            {selectedTutor ? (
              <>
                <div className="flex items-center justify-between gap-3 border-b border-[#EFE6DA] px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FAF6F0] text-[#7C4A21]">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#3E2723]">
                        {selectedTutor.name}
                      </h3>
                      <p className="text-xs text-[#6D4C41]">
                        {selectedTutor.phone}
                        {selectedTutor.dogNames.length > 0
                          ? ` • ${selectedTutor.dogNames.join(", ")}`
                          : ""}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto bg-[#FAF6F0]/50 p-5">
                  {activeConversation.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center py-12 text-center text-sm text-[#6D4C41]">
                      <MessageSquare className="mb-2 h-8 w-8 text-[#A1887F]" />
                      <p>Nenhuma mensagem trocada ainda com {selectedTutor.name}.</p>
                      <p className="mt-1 text-xs">
                        Envie uma atualização ou foto abaixo.
                      </p>
                    </div>
                  ) : (
                    activeConversation.map((msg) => {
                      const isMine =
                        msg.isFromStaff || msg.senderUserId === currentUserId;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${
                            isMine ? "items-end" : "items-start"
                          }`}
                        >
                          <div
                            className={`max-w-[82%] rounded-2xl px-4 py-2.5 shadow-2xs ${
                              isMine
                                ? "bg-[#7C4A21] text-white"
                                : "border border-[#E6D9C8] bg-white text-[#3E2723]"
                            }`}
                          >
                            <div
                              className={`mb-1 flex items-center gap-2 text-[11px] font-semibold ${
                                isMine ? "text-[#F3D5B5]" : "text-[#7C4A21]"
                              }`}
                            >
                              <span>{msg.senderName}</span>
                              <span>•</span>
                              <span>
                                {formatDateBR(msg.createdAt)} às{" "}
                                {formatTimeSP(msg.createdAt)}
                              </span>
                            </div>
                            <p className="whitespace-pre-wrap text-sm leading-relaxed">
                              {msg.content}
                            </p>
                            {msg.attachmentUrl ? (
                              <div className="mt-2 overflow-hidden rounded-xl border border-black/10">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={msg.attachmentUrl}
                                  alt="Anexo da mensagem"
                                  className="max-h-64 w-auto object-contain"
                                />
                              </div>
                            ) : null}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={handleSendDirect}
                  className="space-y-3 border-t border-[#EFE6DA] bg-white p-4"
                >
                  {directAttachment ? (
                    <div className="relative inline-flex items-center gap-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={directAttachment}
                        alt="Pré-visualização do anexo"
                        className="h-16 w-16 rounded-lg object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setDirectAttachment(null)}
                        className="cursor-pointer rounded-full bg-[#3E2723] p-1 text-white"
                        aria-label="Remover anexo"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-end gap-2">
                    <input
                      ref={directFileRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleSelectImage(e, setDirectAttachment)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => directFileRef.current?.click()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2.5 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA]"
                      title="Anexar imagem"
                    >
                      <ImagePlus className="h-4 w-4" />
                      Foto
                    </button>

                    <textarea
                      rows={2}
                      value={directContent}
                      onChange={(e) => setDirectContent(e.target.value)}
                      placeholder={`Escreva para ${selectedTutor.name}...`}
                      className="min-w-[200px] flex-1 resize-none rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3.5 py-2 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                    />

                    <button
                      type="submit"
                      disabled={
                        isPending ||
                        (!directContent.trim() && !directAttachment)
                      }
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      Enviar
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-sm text-[#6D4C41]">
                Selecione um tutor à esquerda para visualizar ou iniciar a conversa.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Publicar aviso (Admin / Gerente) */}
          <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs lg:col-span-5">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#3E2723]">
              <Megaphone className="h-4 w-4 text-[#7C4A21]" />
              Publicar no Mural de Avisos Gerais
            </h3>
            <p className="mt-1 text-xs text-[#6D4C41]">
              Todos os tutores da filial <strong>{branchName}</strong> visualizarão este comunicado no Portal do Tutor.
            </p>

            {canManage ? (
              <form onSubmit={handlePublishAnnouncement} className="mt-4 space-y-3">
                <textarea
                  rows={5}
                  value={announcementContent}
                  onChange={(e) => setAnnouncementContent(e.target.value)}
                  placeholder="Ex.: Feriado nesta sexta-feira, campanha de vacinação V10 ou evento especial da creche..."
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 p-3 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                  required
                />

                {announcementAttachment ? (
                  <div className="relative inline-flex items-center gap-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={announcementAttachment}
                      alt="Pré-visualização do aviso"
                      className="h-20 w-auto rounded-lg object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setAnnouncementAttachment(null)}
                      className="cursor-pointer rounded-full bg-[#3E2723] p-1 text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <input
                      ref={announcementFileRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        handleSelectImage(e, setAnnouncementAttachment)
                      }
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => announcementFileRef.current?.click()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                    >
                      <ImagePlus className="h-4 w-4" />
                      Anexar imagem
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isPending || !announcementContent.trim()}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
                  >
                    <Megaphone className="h-4 w-4" />
                    Publicar Aviso
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-4 text-xs text-[#6D4C41]">
                Apenas Administradores e Gerentes podem publicar ou remover avisos gerais no mural dos tutores.
              </div>
            )}
          </div>

          {/* Lista do mural */}
          <div className="space-y-3 lg:col-span-7">
            {announcements.length === 0 ? (
              <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 text-center text-sm text-[#6D4C41]">
                Nenhum aviso publicado no mural desta filial ainda.
              </div>
            ) : (
              announcements.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#7C4A21]">
                        <Megaphone className="h-3 w-3" />
                        Comunicado da Gestão
                      </span>
                      <p className="mt-1.5 text-xs text-[#6D4C41]">
                        Publicado por <strong>{item.senderName}</strong> em{" "}
                        {formatDateBR(item.createdAt)} às{" "}
                        {formatTimeSP(item.createdAt)}
                      </p>
                    </div>
                    {canManage ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDeleteAnnouncement(item.id)}
                        className="cursor-pointer rounded-lg p-1.5 text-[#8D6E63] hover:bg-[#FAF6F0] hover:text-red-700"
                        title="Remover aviso"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[#3E2723]">
                    {item.content}
                  </p>
                  {item.attachmentUrl ? (
                    <div className="mt-3 overflow-hidden rounded-xl border border-[#E6D9C8]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.attachmentUrl}
                        alt="Imagem do aviso"
                        className="max-h-72 w-auto object-contain"
                      />
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
