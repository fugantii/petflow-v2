"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  CheckCircle2,
  Edit3,
  PauseCircle,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  createNescauKnowledgeAction,
  deleteNescauKnowledgeAction,
  seedDefaultNescauKnowledgeAction,
  toggleNescauKnowledgeAction,
  updateNescauKnowledgeAction,
} from "@/app/actions/nescau-actions";
import { formatDateBR } from "@/lib/date";

export interface NescauKnowledgeItem {
  id: string;
  branchId: string | null;
  branchName: string | null;
  title: string;
  content: string;
  category: string;
  isActive: boolean;
  createdAt: string;
}

interface NescauTrainingClientProps {
  tenantName: string;
  activeBranchId: string;
  activeBranchName: string;
  branches: { id: string; name: string }[];
  items: NescauKnowledgeItem[];
}

const CATEGORIES = [
  "Horários",
  "Preços",
  "Regras",
  "Adaptação",
  "Saúde & Vacinas",
  "Outros",
] as const;

export function NescauTrainingClient({
  tenantName,
  activeBranchId,
  activeBranchName,
  branches,
  items,
}: NescauTrainingClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [filterCategory, setFilterCategory] = useState<string>("ALL");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [content, setContent] = useState("");
  const [branchId, setBranchId] = useState<string>("");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const filteredItems = useMemo(() => {
    if (filterCategory === "ALL") return items;
    return items.filter((item) => item.category === filterCategory);
  }, [items, filterCategory]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setCategory(CATEGORIES[0]);
    setContent("");
    setBranchId("");
  }

  function startEdit(item: NescauKnowledgeItem) {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setContent(item.content);
    setBranchId(item.branchId ?? "");
    setFeedback(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const payload = {
        title,
        category,
        content,
        branchId: branchId || null,
        isActive: true,
      };
      const res = editingId
        ? await updateNescauKnowledgeAction(editingId, payload)
        : await createNescauKnowledgeAction(payload);

      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        resetForm();
        router.refresh();
      }
    });
  }

  function handleSeedDefaults() {
    setFeedback(null);
    startTransition(async () => {
      const res = await seedDefaultNescauKnowledgeAction();
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  function handleToggle(item: NescauKnowledgeItem) {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleNescauKnowledgeAction(item.id, !item.isActive);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  function handleDelete(id: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteNescauKnowledgeAction(id);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        if (editingId === id) resetForm();
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
            <Bot className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-[#3E2723]">
              Treinamento da Assistente nescAU
            </h2>
            <p className="mt-1 text-sm text-[#6D4C41]">
              Cadastre regras, horários, política de faltas, valores e orientações exclusivas da{" "}
              <strong>{tenantName}</strong> para a nescAU responder com precisão.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isPending}
          onClick={handleSeedDefaults}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA] disabled:opacity-50 sm:text-sm"
        >
          <Sparkles className="h-4 w-4" />
          Carregar exemplos padrão
        </button>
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
        {/* Formulário */}
        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#3E2723]">
              {editingId ? "Editar Regra / FAQ" : "Adicionar Regra / FAQ"}
            </h3>
            {editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#7C4A21] hover:underline"
              >
                <X className="h-3.5 w-3.5" />
                Cancelar edição
              </button>
            ) : null}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                Categoria
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                Abrangência
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
              >
                <option value="">Todas as filiais da creche</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    Apenas {b.name}
                    {b.id === activeBranchId ? " (Ativa)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                Título da Regra / Pergunta
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Política de reposição de faltas"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                Orientação para a nescAU
              </label>
              <textarea
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Explique detalhadamente como a nescAU deve responder sobre este tema..."
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 p-3 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                required
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {editingId ? "Salvar Alterações" : "Cadastrar na nescAU"}
            </button>
          </form>
        </div>

        {/* Lista */}
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] px-4 py-3">
            <span className="text-xs font-semibold text-[#6D4C41]">
              Base ativa de conhecimento ({filteredItems.length}) • Filial atual:{" "}
              {activeBranchName}
            </span>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#3E2723]"
            >
              <option value="ALL">Todas as categorias</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-[#8D6E63]" />
              <p className="mt-2 text-sm font-semibold text-[#3E2723]">
                Nenhum conhecimento cadastrado ainda
              </p>
              <p className="mt-1 text-xs text-[#6D4C41]">
                Clique em &quot;Carregar exemplos padrão&quot; ou adicione as regras da unidade ao lado.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-2xl border bg-[#FFFFFF] p-5 shadow-xs transition ${
                    item.isActive
                      ? "border-[#E6D9C8]"
                      : "border-[#E6D9C8]/70 opacity-70"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-bold text-[#7C4A21]">
                        {item.category}
                      </span>
                      <span className="rounded-full border border-[#E6D9C8] px-2.5 py-0.5 text-[11px] font-medium text-[#6D4C41]">
                        {item.branchName || "Todas as filiais"}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          item.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-stone-100 text-stone-700"
                        }`}
                      >
                        {item.isActive ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Ativa
                          </>
                        ) : (
                          <>
                            <PauseCircle className="h-3 w-3" />
                            Pausada
                          </>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggle(item)}
                        className="cursor-pointer rounded-lg border border-[#DFD2C0] bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
                      >
                        {item.isActive ? "Pausar" : "Ativar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="cursor-pointer rounded-lg p-1.5 text-[#7C4A21] hover:bg-[#FAF6F0]"
                        title="Editar"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDelete(item.id)}
                        className="cursor-pointer rounded-lg p-1.5 text-[#8D6E63] hover:bg-[#FAF6F0] hover:text-red-700"
                        title="Excluir"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <h4 className="mt-2.5 text-sm font-bold text-[#3E2723]">
                    {item.title}
                  </h4>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[#5D4037]">
                    {item.content}
                  </p>
                  <p className="mt-2 text-[11px] text-[#8D6E63]">
                    Cadastrada em {formatDateBR(item.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
