"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ImagePlus,
  Megaphone,
  MessageSquare,
  Send,
  X,
} from "lucide-react";
import { sendTutorDirectMessageAction } from "@/app/actions/message-actions";
import { formatDateBR, formatTimeSP } from "@/lib/date";
import { optimizeImageToDataUrl } from "@/lib/image-client";

export interface TutorAnnouncementItem {
  id: string;
  branchName: string;
  senderName: string;
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

export interface TutorDirectChatItem {
  id: string;
  tutorId: string;
  senderUserId: string;
  senderName: string;
  isFromStaff: boolean;
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

interface TutorMessagesSectionProps {
  currentUserId: string;
  defaultTutorId: string | null;
  announcements: TutorAnnouncementItem[];
  directMessages: TutorDirectChatItem[];
  unreadMessagesCount?: number;
}

export function TutorMessagesSection({
  currentUserId,
  defaultTutorId,
  announcements,
  directMessages,
  unreadMessagesCount = 0,
}: TutorMessagesSectionProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeSubTab, setActiveSubTab] = useState<"chat" | "mural">("chat");
  const [unreadCount, setUnreadCount] = useState<number>(unreadMessagesCount);
  const sectionRef = useRef<HTMLElement | null>(null);
  const markedReadRef = useRef(false);
  const [content, setContent] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setUnreadCount(unreadMessagesCount);
    if (unreadMessagesCount > 0) {
      markedReadRef.current = false;
    }
  }, [unreadMessagesCount]);

  const markStaffRepliesRead = useCallback(async () => {
    if (markedReadRef.current || unreadCount <= 0) return;
    markedReadRef.current = true;
    setUnreadCount(0);
    try {
      await fetch("/api/tutor/messages/mark-read", { method: "POST" });
    } catch {
      // Silencia erros transitórios
    }
  }, [unreadCount]);

  useEffect(() => {
    if (activeSubTab !== "chat" || unreadCount <= 0) return;
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void markStaffRepliesRead();
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeSubTab, unreadCount, markStaffRepliesRead]);

  async function handleSelectImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const optimized = await optimizeImageToDataUrl(file, 900, 0.78);
      setAttachmentUrl(optimized);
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

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await sendTutorDirectMessageAction({
        tutorId: defaultTutorId ?? undefined,
        content,
        attachmentUrl,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setContent("");
        setAttachmentUrl(null);
        router.refresh();
      }
    });
  }

  return (
    <section
      ref={sectionRef}
      id="mensagens-avisos"
      className="space-y-4"
      onClick={() => {
        if (activeSubTab === "chat" && unreadCount > 0) {
          void markStaffRepliesRead();
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-[#7C4A21]" />
          <h2 className="text-xl font-semibold text-[#3E2723]">
            Mensagens & Avisos
          </h2>
          {unreadCount > 0 ? (
            <span className="rounded-full bg-[#7C4A21] px-2 py-0.5 text-[11px] font-bold text-white">
              {unreadCount} {unreadCount === 1 ? "nova" : "novas"}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-[#E6D9C8] bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setActiveSubTab("chat");
              if (unreadCount > 0) void markStaffRepliesRead();
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeSubTab === "chat"
                ? "bg-[#7C4A21] text-white"
                : "text-[#5D4037] hover:bg-[#FAF6F0]"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Chat Direto ({directMessages.length})
            {unreadCount > 0 ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  activeSubTab === "chat"
                    ? "bg-white text-[#7C4A21]"
                    : "bg-[#7C4A21] text-white"
                }`}
              >
                {unreadCount}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("mural")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeSubTab === "mural"
                ? "bg-[#7C4A21] text-white"
                : "text-[#5D4037] hover:bg-[#FAF6F0]"
            }`}
          >
            <Megaphone className="h-3.5 w-3.5" />
            Mural da Creche ({announcements.length})
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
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

      {activeSubTab === "chat" ? (
        <div className="overflow-hidden rounded-2xl border border-[#E6D9C8] bg-white shadow-xs">
          <div className="border-b border-[#EFE6DA] bg-[#FAF6F0] px-5 py-3">
            <p className="text-xs font-semibold text-[#7C4A21]">
              Canal direto com a recepção e equipe da creche
            </p>
          </div>

          <div className="max-h-96 space-y-3 overflow-y-auto bg-[#FAF6F0]/40 p-5">
            {directMessages.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#6D4C41]">
                Nenhuma mensagem ainda. Envie uma dúvida ou recado para nossa equipe abaixo.
              </div>
            ) : (
              directMessages.map((msg) => {
                const isMine =
                  !msg.isFromStaff || msg.senderUserId === currentUserId;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isMine ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-2xs ${
                        isMine
                          ? "bg-[#7C4A21] text-white"
                          : "border border-[#E6D9C8] bg-white text-[#3E2723]"
                      }`}
                    >
                      <p
                        className={`mb-1 text-[11px] font-semibold ${
                          isMine ? "text-[#F3D5B5]" : "text-[#7C4A21]"
                        }`}
                      >
                        {msg.senderName} • {formatDateBR(msg.createdAt)} às{" "}
                        {formatTimeSP(msg.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">
                        {msg.content}
                      </p>
                      {msg.attachmentUrl ? (
                        <div className="mt-2 overflow-hidden rounded-xl border border-black/10">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={msg.attachmentUrl}
                            alt="Anexo"
                            className="max-h-56 w-auto object-contain"
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {defaultTutorId ? (
            <form
              onSubmit={handleSend}
              className="space-y-3 border-t border-[#EFE6DA] bg-white p-4"
            >
              {attachmentUrl ? (
                <div className="relative inline-flex items-center gap-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={attachmentUrl}
                    alt="Pré-visualização"
                    className="h-14 w-14 rounded-lg object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setAttachmentUrl(null)}
                    className="cursor-pointer rounded-full bg-[#3E2723] p-1 text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : null}

              <div className="flex flex-wrap items-end gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleSelectImage}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                >
                  <ImagePlus className="h-4 w-4" />
                  Foto
                </button>
                <input
                  type="text"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Escreva uma mensagem para a creche..."
                  className="min-w-[180px] flex-1 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3.5 py-2 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isPending || (!content.trim() && !attachmentUrl)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50 sm:text-sm"
                >
                  <Send className="h-4 w-4" />
                  Enviar
                </button>
              </div>
            </form>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.length === 0 ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6 text-center text-xs text-[#6D4C41]">
              Nenhum aviso geral publicado no mural da sua unidade no momento.
            </div>
          ) : (
            announcements.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#7C4A21]">
                    <Megaphone className="h-3 w-3" />
                    {item.branchName}
                  </span>
                  <span className="text-[11px] text-[#6D4C41]">
                    {item.senderName} • {formatDateBR(item.createdAt)} às{" "}
                    {formatTimeSP(item.createdAt)}
                  </span>
                </div>
                <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[#3E2723]">
                  {item.content}
                </p>
                {item.attachmentUrl ? (
                  <div className="mt-3 overflow-hidden rounded-xl border border-[#E6D9C8]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.attachmentUrl}
                      alt="Comunicado da creche"
                      className="max-h-64 w-auto object-contain"
                    />
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
