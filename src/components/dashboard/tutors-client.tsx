"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Edit3,
  Eye,
  EyeOff,
  HeartHandshake,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  addCoTutorAction,
  removeCoTutorAction,
  saveTutorAction,
} from "@/app/actions/tutor-actions";
import {
  AdminPasswordButtons,
  AdminPasswordModals,
  useAdminPasswordManager,
} from "@/components/dashboard/admin-password-manager";
import { isValidCpf, maskCpfInput, normalizeCpf } from "@/lib/cpf-format";

export interface CoTutorItem {
  id: string;
  userId: string | null;
  name: string;
  email: string;
  phone: string;
  relationship: string;
  hasOwnUser: boolean;
  cpfMasked: string | null;
  hasCpf: boolean;
}

export interface TutorListItem {
  id: string;
  userId: string | null;
  name: string;
  email: string;
  phone: string;
  cpf: string | null;
  address: string | null;
  authorizedPickups: string | null;
  isStaffOrPartnerBenefit: boolean;
  exemptFromServiceFees: boolean;
  dogsCount: number;
  coTutors: CoTutorItem[];
}

interface TutorsClientProps {
  tutors: TutorListItem[];
  canManagePasswords: boolean;
}

export function TutorsClient({
  tutors,
  canManagePasswords,
}: TutorsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const passwordManager = useAdminPasswordManager();
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal Tutor
  const [tutorModalOpen, setTutorModalOpen] = useState(false);
  const [editingTutorId, setEditingTutorId] = useState<string | undefined>();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [cpf, setCpf] = useState("");
  const [address, setAddress] = useState("");
  const [authorizedPickups, setAuthorizedPickups] = useState("");
  const [exemptFromServiceFees, setExemptFromServiceFees] = useState(false);
  const [initialPassword, setInitialPassword] = useState("Tutor@2026");

  // Modal Co-tutor
  const [coTutorModalTutor, setCoTutorModalTutor] =
    useState<TutorListItem | null>(null);
  const [coName, setCoName] = useState("");
  const [coEmail, setCoEmail] = useState("");
  const [coPhone, setCoPhone] = useState("");
  const [coRelationship, setCoRelationship] = useState("");
  const [coPassword, setCoPassword] = useState("");
  const [coCpf, setCoCpf] = useState("");
  const [coCpfConsent, setCoCpfConsent] = useState(false);
  const [revealedCpfs, setRevealedCpfs] = useState<Record<string, string>>({});

  function openNewTutor() {
    setEditingTutorId(undefined);
    setName("");
    setEmail("");
    setPhone("");
    setCpf("");
    setAddress("");
    setAuthorizedPickups("");
    setExemptFromServiceFees(false);
    setInitialPassword("Tutor@2026");
    setTutorModalOpen(true);
  }

  function openEditTutor(tutor: TutorListItem) {
    setEditingTutorId(tutor.id);
    setName(tutor.name);
    setEmail(tutor.email);
    setPhone(tutor.phone);
    setCpf(tutor.cpf ?? "");
    setAddress(tutor.address ?? "");
    setAuthorizedPickups(tutor.authorizedPickups ?? "");
    setExemptFromServiceFees(tutor.exemptFromServiceFees);
    setInitialPassword("");
    setTutorModalOpen(true);
  }

  function openCoTutorModal(tutor: TutorListItem) {
    setCoTutorModalTutor(tutor);
    setCoName("");
    setCoEmail("");
    setCoPhone("");
    setCoRelationship("");
    setCoPassword("");
    setCoCpf("");
    setCoCpfConsent(false);
  }

  async function handleRevealCoTutorCpf(coTutorId: string) {
    if (revealedCpfs[coTutorId]) {
      setRevealedCpfs((prev) => {
        const next = { ...prev };
        delete next[coTutorId];
        return next;
      });
      return;
    }
    const res = await fetch(`/api/co-tutors/${coTutorId}/cpf`, {
      cache: "no-store",
    });
    const json = (await res.json()) as { cpf?: string; error?: string };
    if (!res.ok || !json.cpf) {
      setFeedback({
        type: "error",
        text: json.error ?? "Não foi possível revelar o CPF.",
      });
      return;
    }
    setRevealedCpfs((prev) => ({ ...prev, [coTutorId]: json.cpf! }));
  }

  function handleSaveTutor(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await saveTutorAction({
        id: editingTutorId,
        name,
        email,
        phone,
        cpf,
        address,
        authorizedPickups,
        exemptFromServiceFees,
        initialPassword: initialPassword || undefined,
      });

      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setTutorModalOpen(false);
        router.refresh();
      }
    });
  }

  function handleAddCoTutor(e: React.FormEvent) {
    e.preventDefault();
    if (!coTutorModalTutor) return;
    setFeedback(null);

    const digits = normalizeCpf(coCpf);
    if (digits.length > 0 && !isValidCpf(digits)) {
      setFeedback({
        type: "error",
        text: "CPF inválido. Verifique os 11 dígitos.",
      });
      return;
    }

    startTransition(async () => {
      const res = await addCoTutorAction({
        tutorId: coTutorModalTutor.id,
        name: coName,
        email: coEmail,
        phone: coPhone,
        relationship: coRelationship,
        password: coPassword,
        cpf: digits.length > 0 ? digits : undefined,
        cpfConsentAccepted: digits.length > 0 ? coCpfConsent : undefined,
      });

      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setCoTutorModalTutor(null);
        router.refresh();
      }
    });
  }

  function handleRemoveCoTutor(coTutorId: string) {
    startTransition(async () => {
      const res = await removeCoTutorAction(coTutorId);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        router.refresh();
      }
    });
  }

  const query = search.trim().toLowerCase();
  const filtered = tutors.filter((t) => {
    if (!query) return true;
    return (
      t.name.toLowerCase().includes(query) ||
      t.email.toLowerCase().includes(query) ||
      t.phone.toLowerCase().includes(query) ||
      (t.cpf ?? "").toLowerCase().includes(query)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
            <Users className="h-5 w-5 text-[#7C4A21]" />
            Tutores & Co-tutores
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Cadastro de responsáveis financeiros, autorizados a retirar e co-tutores com login individual.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewTutor}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19]"
        >
          <Plus className="h-4 w-4" />
          Novo Tutor
        </button>
      </div>

      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-[#CFE2C8] bg-[#F3F9F0] text-[#2B5924]"
              : "border-[#E5B8B2] bg-[#FDF3F2] text-[#8E2A20]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar tutor por nome, e-mail, telefone ou CPF..."
          className="w-full rounded-xl border border-[#DFD2C0] bg-[#FFFFFF] py-2.5 pl-10 pr-4 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:outline-none"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 text-center text-sm text-[#6D4C41]">
          Nenhum tutor encontrado para esta busca nesta filial.
        </div>
      ) : (
        <div className="grid gap-4">
          {filtered.map((tutor) => (
            <div
              key={tutor.id}
              className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-[#3E2723]">
                      {tutor.name}
                    </h3>
                    <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-xs font-medium text-[#7C4A21]">
                      {tutor.dogsCount} {tutor.dogsCount === 1 ? "cão" : "cães"}
                    </span>
                    {tutor.isStaffOrPartnerBenefit ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE6DA] px-2.5 py-0.5 text-xs font-semibold text-[#5D3718]">
                        <HeartHandshake className="h-3 w-3" />
                        Sócio / Equipe
                      </span>
                    ) : null}
                    {tutor.exemptFromServiceFees ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4D8] px-2.5 py-0.5 text-xs font-semibold text-[#8A5A00]">
                        <ShieldCheck className="h-3 w-3" />
                        Isento — Custo Zero
                      </span>
                    ) : null}
                  </div>

                  <p className="text-xs text-[#6D4C41]">
                    {tutor.email} • {tutor.phone}
                    {tutor.cpf ? ` • CPF: ${tutor.cpf}` : ""}
                  </p>

                  {tutor.authorizedPickups ? (
                    <p className="text-xs text-[#6D4C41]">
                      <strong>Autorizados a retirar:</strong> {tutor.authorizedPickups}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canManagePasswords && tutor.userId ? (
                    <AdminPasswordButtons
                      compact
                      target={{
                        userId: tutor.userId,
                        name: tutor.name,
                        email: tutor.email,
                      }}
                      onResendInitial={passwordManager.requestInitialPassword}
                      onSendReset={passwordManager.requestPasswordReset}
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => openCoTutorModal(tutor)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-1.5 text-xs font-medium text-[#3E2723] hover:bg-[#EFE6DA]"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-[#7C4A21]" />
                    Adicionar Co-tutor
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditTutor(tutor)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-medium text-[#3E2723] hover:bg-[#FAF6F0]"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-[#7C4A21]" />
                    Editar
                  </button>
                </div>
              </div>

              {tutor.coTutors.length > 0 ? (
                <div className="mt-4 border-t border-[#EFE6DA] pt-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
                    Co-tutores com acesso individual ({tutor.coTutors.length})
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {tutor.coTutors.map((co) => (
                      <div
                        key={co.id}
                        className="flex flex-col gap-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-3 py-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#3E2723]">
                              {co.name}{" "}
                              <span className="font-normal text-[#6D4C41]">
                                ({co.relationship})
                              </span>
                            </p>
                            <p className="text-[#6D4C41]">
                              {co.email} • {co.phone}
                            </p>
                            {co.cpfMasked ? (
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                <span className="rounded bg-[#EFE6DA] px-1.5 py-0.5 font-mono text-[11px] text-[#3E2723]">
                                  CPF: {revealedCpfs[co.id] ?? co.cpfMasked}
                                </span>
                                {co.hasCpf ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleRevealCoTutorCpf(co.id)}
                                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#7C4A21] hover:underline"
                                  >
                                    {revealedCpfs[co.id] ? (
                                      <>
                                        <EyeOff className="h-3 w-3" />
                                        Ocultar
                                      </>
                                    ) : (
                                      <>
                                        <Eye className="h-3 w-3" />
                                        Revelar CPF
                                      </>
                                    )}
                                  </button>
                                ) : null}
                              </div>
                            ) : null}
                            {co.hasOwnUser ? (
                              <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#2E6B24]">
                                <UserCheck className="h-3 w-3" />
                                Login próprio ativo
                              </span>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleRemoveCoTutor(co.id)}
                            aria-label={`Remover ${co.name}`}
                            className="cursor-pointer rounded-lg p-1.5 text-[#8E2A20] hover:bg-[#FDF3F2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {canManagePasswords && co.userId ? (
                          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E6D9C8] pt-2">
                            <AdminPasswordButtons
                              compact
                              target={{
                                userId: co.userId,
                                name: co.name,
                                email: co.email,
                              }}
                              onResendInitial={
                                passwordManager.requestInitialPassword
                              }
                              onSendReset={passwordManager.requestPasswordReset}
                            />
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* MODAL TUTOR */}
      {tutorModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="text-lg font-semibold text-[#3E2723]">
                {editingTutorId ? "Editar Tutor" : "Novo Tutor"}
              </h3>
              <button
                type="button"
                onClick={() => setTutorModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTutor} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Nome completo *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    E-mail *
                  </label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Telefone / WhatsApp *
                  </label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    CPF
                  </label>
                  <input
                    value={cpf}
                    onChange={(e) => setCpf(e.target.value)}
                    placeholder="000.000.000-00"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Endereço
                </label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Pessoas autorizadas a retirar o cão
                </label>
                <textarea
                  rows={2}
                  value={authorizedPickups}
                  onChange={(e) => setAuthorizedPickups(e.target.value)}
                  placeholder="Ex: Carlos (marido - RG 12.345), Ana (babá)"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              {!editingTutorId ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Senha inicial do Portal do Tutor
                  </label>
                  <input
                    type="text"
                    value={initialPassword}
                    onChange={(e) => setInitialPassword(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              ) : null}

              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-3.5 py-2.5 text-sm font-medium text-[#3E2723]">
                <input
                  type="checkbox"
                  checked={exemptFromServiceFees}
                  onChange={(e) => setExemptFromServiceFees(e.target.checked)}
                  className="accent-[#7C4A21]"
                />
                Isentar cobrança de serviços (Sócio / Funcionário — Custo Zero)
              </label>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setTutorModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Salvar Tutor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* MODAL CO-TUTOR */}
      {coTutorModalTutor ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <div>
                <h3 className="text-lg font-semibold text-[#3E2723]">
                  Novo Co-tutor
                </h3>
                <p className="text-xs text-[#6D4C41]">
                  Vinculado a {coTutorModalTutor.name} (acesso próprio)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCoTutorModalTutor(null)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddCoTutor} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Nome *
                </label>
                <input
                  required
                  value={coName}
                  onChange={(e) => setCoName(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  E-mail individual (login próprio) *
                </label>
                <input
                  required
                  type="email"
                  value={coEmail}
                  onChange={(e) => setCoEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Telefone *
                  </label>
                  <input
                    required
                    value={coPhone}
                    onChange={(e) => setCoPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Parentesco *
                  </label>
                  <input
                    required
                    value={coRelationship}
                    onChange={(e) => setCoRelationship(e.target.value)}
                    placeholder="Cônjuge, Filho(a), Pai..."
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Senha de acesso individual *
                </label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={coPassword}
                  onChange={(e) => setCoPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  CPF (opcional — protegido por LGPD)
                </label>
                <input
                  value={coCpf}
                  onChange={(e) => setCoCpf(maskCpfInput(e.target.value))}
                  placeholder="000.000.000-00"
                  maxLength={14}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
                <p className="mt-1 text-[11px] text-[#6D4C41]">
                  A validação confere o formato e os dígitos do CPF (não substitui conferência de documento com foto na portaria).
                </p>
                {normalizeCpf(coCpf).length > 0 && (
                  <label className="mt-2 flex items-start gap-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-2.5 text-[11px] text-[#3E2723]">
                    <input
                      type="checkbox"
                      required
                      checked={coCpfConsent}
                      onChange={(e) => setCoCpfConsent(e.target.checked)}
                      className="mt-0.5 accent-[#7C4A21]"
                    />
                    <span>
                      Uso exclusivo para retirada autorizada e registro cadastral, armazenado criptografado e exibido mascarado (LGPD).
                    </span>
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setCoTutorModalTutor(null)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Cadastrar Co-tutor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <AdminPasswordModals manager={passwordManager} />
    </div>
  );
}
