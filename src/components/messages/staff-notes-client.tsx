"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ClipboardList,
  ImagePlus,
  Lock,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteBoardMessageAction,
  sendStaffInternalNoteAction,
} from "@/app/actions/message-actions";
import { formatDateBR, formatTimeSP } from "@/lib/date";
import { optimizeImageToDataUrl } from "@/lib/image-client";

export interface StaffInternalNoteItem {
  id: string;
  senderUserId: string;
  senderName: string;
  senderRolesLabel: string;
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

interface StaffNotesClientProps {
  branchName: string;
  currentUserId: string;
  canManage: boolean;
  notes: StaffInternalNoteItem[];
}

export function StaffNotesClient({
  branchName,
  currentUserId,
  canManage,
  notes,
}: StaffNotesClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [content, setContent] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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
            : "Não foi possível processar a imagem.",
      });
    } finally {
      e.target.value = "";
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await sendStaffInternalNoteAction({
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

  function handleDelete(id: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteBoardMessageAction(id);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3 py-1 text-xs font-semibold text-[#7C4A21]">
            <Lock className="h-3.5 w-3.5" />
            Uso Interno da Equipe • Nunca visível para Tutores
          </div>
          <h2 className="mt-2 text-xl font-semibold text-[#3E2723]">
            Recados da Gestão & Turno
          </h2>
          <p className="mt-1 text-sm text-[#6D4C41]">
            Mural interno de alinhamento operacional da filial{" "}
            <strong>{branchName}</strong>.
          </p>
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

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs lg:col-span-5">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[#3E2723]">
            <ClipboardList className="h-4 w-4 text-[#7C4A21]" />
            Registrar Recado do Turno
          </h3>
          <p className="mt-1 text-xs text-[#6D4C41]">
            Compartilhe avisos de pátio, estoque, portões, manutenção ou passagem de turno com a equipe.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder='Ex.: "Atenção ao portão lateral hoje", "Ração nova no estoque" ou "Lembrar de conferir potes na saída"...'
              className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 p-3 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
              required
            />

            {attachmentUrl ? (
              <div className="relative inline-flex items-center gap-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={attachmentUrl}
                  alt="Pré-visualização do anexo"
                  className="h-20 w-auto rounded-lg object-contain"
                />
                <button
                  type="button"
                  onClick={() => setAttachmentUrl(null)}
                  className="cursor-pointer rounded-full bg-[#3E2723] p-1 text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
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
                  Anexar foto
                </button>
              </div>

              <button
                type="submit"
                disabled={isPending || !content.trim()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Registrar Recado
              </button>
            </div>
          </form>
        </div>

        <div className="space-y-3 lg:col-span-7">
          {notes.length === 0 ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 text-center text-sm text-[#6D4C41]">
              Nenhum recado interno registrado nesta filial ainda.
            </div>
          ) : (
            notes.map((note) => {
              const canDelete = canManage || note.senderUserId === currentUserId;
              return (
                <div
                  key={note.id}
                  className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#3E2723]">
                          {note.senderName}
                        </span>
                        {note.senderRolesLabel ? (
                          <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#7C4A21]">
                            {note.senderRolesLabel}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-[#6D4C41]">
                        {formatDateBR(note.createdAt)} às{" "}
                        {formatTimeSP(note.createdAt)}
                      </p>
                    </div>
                    {canDelete ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDelete(note.id)}
                        className="cursor-pointer rounded-lg p-1.5 text-[#8D6E63] hover:bg-[#FAF6F0] hover:text-red-700"
                        title="Remover recado"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>

                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[#3E2723]">
                    {note.content}
                  </p>

                  {note.attachmentUrl ? (
                    <div className="mt-3 overflow-hidden rounded-xl border border-[#E6D9C8]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={note.attachmentUrl}
                        alt="Anexo do recado"
                        className="max-h-72 w-auto object-contain"
                      />
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
