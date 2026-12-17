"use client";

import { useState } from "react";
import { UserPlus, X } from "lucide-react";
import { isValidCpf, maskCpfInput, normalizeCpf } from "@/lib/cpf-format";

interface TutorDogOption {
  id: string;
  name: string;
  breed: string;
}

interface TutorCoTutorRequestModalProps {
  dogs: TutorDogOption[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const RELATIONSHIPS = [
  "Cônjuge",
  "Pai / Mãe",
  "Filho(a)",
  "Irmão(ã)",
  "Dog walker",
  "Outro",
] as const;

export function TutorCoTutorRequestModal({
  dogs,
  onClose,
  onSuccess,
}: TutorCoTutorRequestModalProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [relationship, setRelationship] = useState<string>("Cônjuge");
  const [selectedDogIds, setSelectedDogIds] = useState<string[]>(() =>
    dogs.map((d) => d.id)
  );
  const [cpf, setCpf] = useState("");
  const [tutorNote, setTutorNote] = useState("");
  const [thirdPartyAuthConfirmed, setThirdPartyAuthConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleDog(dogId: string) {
    setSelectedDogIds((prev) =>
      prev.includes(dogId)
        ? prev.filter((id) => id !== dogId)
        : [...prev, dogId]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (selectedDogIds.length === 0) {
      setError("Selecione pelo menos um cão que esta pessoa poderá acompanhar/retirar.");
      return;
    }

    const digits = normalizeCpf(cpf);
    if (!isValidCpf(digits)) {
      setError("Informe um CPF válido (11 dígitos).");
      return;
    }

    if (!thirdPartyAuthConfirmed) {
      setError(
        "Confirme a autorização de terceiros (LGPD) antes de enviar."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/tutor/co-tutor-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          relationship,
          dogIds: selectedDogIds,
          cpf: digits,
          thirdPartyAuthConfirmed,
          tutorNote: tutorNote.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Não foi possível enviar a solicitação.");
        return;
      }
      onSuccess(
        "Solicitação de co-tutor enviada! Nossa equipe analisará e liberará o acesso após aprovação."
      );
    } catch {
      setError("Erro de conexão ao enviar a solicitação.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-[#7C4A21]" />
            <div>
              <h3 className="text-base font-bold text-[#3E2723]">
                Solicitar Novo Co-tutor
              </h3>
              <p className="text-xs text-[#6D4C41]">
                A creche analisará os dados e enviará o acesso por e-mail após aprovação.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
              Nome completo *
            </label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nome completo da pessoa autorizada"
              className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                E-mail *
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@exemplo.com"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Telefone / WhatsApp *
              </label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(11) 99999-9999"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Parentesco / Relação *
              </label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              >
                {RELATIONSHIPS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                CPF *
              </label>
              <input
                required
                value={cpf}
                onChange={(e) => setCpf(maskCpfInput(e.target.value))}
                placeholder="000.000.000-00"
                maxLength={14}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
          </div>

          <p className="text-[11px] text-[#6D4C41]">
            A validação confere o formato e os dígitos do CPF (não substitui conferência de documento com foto na portaria).
          </p>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-[#6D4C41]">
              Cães que esta pessoa poderá acompanhar/retirar *
            </label>
            <div className="flex flex-wrap gap-2">
              {dogs.map((dog) => {
                const checked = selectedDogIds.includes(dog.id);
                return (
                  <label
                    key={dog.id}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                      checked
                        ? "border-[#7C4A21] bg-[#FAF6F0] text-[#7C4A21]"
                        : "border-[#DFD2C0] bg-white text-[#6D4C41]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDog(dog.id)}
                      className="accent-[#7C4A21]"
                    />
                    {dog.name} ({dog.breed})
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
              Observação (opcional)
            </label>
            <textarea
              rows={2}
              value={tutorNote}
              onChange={(e) => setTutorNote(e.target.value)}
              placeholder="Ex: Busca às terças e quintas após 18h"
              className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
            />
          </div>

          <label className="flex items-start gap-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-3 text-xs text-[#3E2723]">
            <input
              type="checkbox"
              required
              checked={thirdPartyAuthConfirmed}
              onChange={(e) => setThirdPartyAuthConfirmed(e.target.checked)}
              className="mt-0.5 accent-[#7C4A21]"
            />
            <span>
              Confirmo que esta pessoa foi informada e autorizou o envio dos seus dados para fins de identificação, contato e retirada autorizada na creche (LGPD).
            </span>
          </label>

          <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[#DFD2C0] px-4 py-2 text-xs font-medium text-[#3E2723]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-60"
            >
              {submitting ? "Enviando..." : "Enviar Solicitação"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
