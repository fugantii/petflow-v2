"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  KeyRound,
  Plus,
  Power,
  ShieldCheck,
  UserCog,
  X,
} from "lucide-react";

export interface SuperAdminUserItem {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
}

interface SuperAdminUsersClientProps {
  currentUser: {
    id: string;
    name: string;
    email: string;
  };
  initialUsers: SuperAdminUserItem[];
}

function formatDateBR(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });
}

export function SuperAdminUsersClient({
  currentUser,
  initialUsers,
}: SuperAdminUsersClientProps) {
  const router = useRouter();
  const [users, setUsers] = useState<SuperAdminUserItem[]>(initialUsers);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Minha Conta & Alterar Senha
  const [myName, setMyName] = useState(currentUser.name);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingMe, setSavingMe] = useState(false);

  // Modais de gestão
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");

  const [editingUser, setEditingUser] = useState<SuperAdminUserItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");

  const [resetUser, setResetUser] = useState<SuperAdminUserItem | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  const [busy, setBusy] = useState(false);

  async function handleSaveMe(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSavingMe(true);
    try {
      const res = await fetch("/api/super-admin/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: myName,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
          confirmPassword: confirmPassword || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Falha ao atualizar." });
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === data.user.id ? data.user : u))
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({ type: "success", text: data.message });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Erro de rede ao salvar seus dados." });
    } finally {
      setSavingMe(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/super-admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: createName,
          email: createEmail,
          password: createPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Erro ao criar usuário." });
        return;
      }
      setUsers((prev) => [...prev, data.user]);
      setShowCreateModal(false);
      setCreateName("");
      setCreateEmail("");
      setCreatePassword("");
      setFeedback({ type: "success", text: data.message });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Erro de rede ao criar Super-Admin." });
    } finally {
      setBusy(false);
    }
  }

  async function handleEditUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/super-admin/users/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName, email: editEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Erro ao editar usuário." });
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === data.user.id ? data.user : u))
      );
      setEditingUser(null);
      setFeedback({ type: "success", text: data.message });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Erro de rede ao editar usuário." });
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetUser) return;
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/super-admin/users/${resetUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: resetPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Erro ao redefinir senha." });
        return;
      }
      setResetUser(null);
      setResetPassword("");
      setFeedback({
        type: "success",
        text: `Senha de ${data.user.name} redefinida com sucesso.`,
      });
    } catch {
      setFeedback({ type: "error", text: "Erro de rede ao redefinir senha." });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(user: SuperAdminUserItem) {
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/super-admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Erro ao alterar status." });
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === data.user.id ? data.user : u))
      );
      setFeedback({
        type: "success",
        text: `${data.user.name} foi ${data.user.isActive ? "ativado(a)" : "desativado(a)"}.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Erro de rede ao alterar status." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3E2723]">
      <header className="border-b border-[#E6D9C8] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/super-admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#3E2723] transition hover:bg-[#EFE6DA]"
            >
              <ArrowLeft className="h-4 w-4 text-[#7C4A21]" />
              Voltar ao Super-Admin
            </Link>
            <div>
              <h1 className="text-lg font-semibold text-[#3E2723]">
                Usuários Super-Admin &amp; Minha Senha
              </h1>
              <p className="text-xs text-[#6D4C41]">
                PetFlow • Controle de acessos globais da plataforma
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setShowCreateModal(true);
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19]"
          >
            <Plus className="h-4 w-4" />
            Novo Super-Admin
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-5 py-6 lg:px-8">
        {feedback ? (
          <div
            role="alert"
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "success"
                ? "border-[#CFE2C8] bg-[#F3F9F0] text-[#2B5924]"
                : "border-[#E5B8B2] bg-[#FDF3F2] text-[#8E2A20]"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : null}
            <span>{feedback.text}</span>
          </div>
        ) : null}

        {/* Card Minha Conta & Alterar Minha Senha */}
        <section className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C4A21]/10 text-[#7C4A21]">
              <UserCog className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#3E2723]">
                Minha Conta &amp; Alterar Minha Senha
              </h2>
              <p className="text-xs text-[#6D4C41]">
                {currentUser.email} • Deixe os campos de senha em branco caso deseje alterar apenas o nome.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveMe} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                Meu Nome
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={myName}
                onChange={(e) => setMyName(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                Senha Atual (para trocar a senha)
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                Nova Senha (mínimo 8 caracteres)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                Confirmar Nova Senha
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={savingMe}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-60"
              >
                {savingMe ? "Salvando..." : "Salvar Minha Conta"}
              </button>
            </div>
          </form>
        </section>

        {/* Lista de Usuários Super-Admin */}
        <section className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C4A21]/10 text-[#7C4A21]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#3E2723]">
                  Usuários Super-Admin ({users.length})
                </h2>
                <p className="text-xs text-[#6D4C41]">
                  Administradores globais com acesso à criação de creches e suporte invisível.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-[#EFE6DA]">
            {users.map((user) => {
              const isSelf = user.id === currentUser.id;
              return (
                <div
                  key={user.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#3E2723]">
                        {user.name}
                      </span>
                      {isSelf ? (
                        <span className="rounded-full bg-[#7C4A21]/15 px-2 py-0.5 text-[11px] font-semibold text-[#7C4A21]">
                          (Você)
                        </span>
                      ) : null}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          user.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {user.isActive ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                    <p className="text-xs text-[#6D4C41]">
                      {user.email} • Criado em {formatDateBR(user.createdAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditingUser(user);
                        setEditName(user.name);
                        setEditEmail(user.email);
                        setFeedback(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0]"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Editar
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setResetUser(user);
                        setResetPassword("");
                        setFeedback(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0]"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Redefinir Senha
                    </button>

                    <button
                      type="button"
                      disabled={busy || isSelf}
                      title={
                        isSelf
                          ? "Você não pode desativar sua própria conta."
                          : undefined
                      }
                      onClick={() => handleToggleActive(user)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                        user.isActive
                          ? "border-[#E5B8B2] bg-[#FDF3F2] text-[#8E2A20] hover:bg-[#FCE6E3]"
                          : "border-[#CFE2C8] bg-[#F3F9F0] text-[#2B5924] hover:bg-[#E4F2DF]"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {user.isActive ? "Desativar" : "Ativar"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Modal Criar Super-Admin */}
      {showCreateModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#3E2723]">
                Novo Super-Admin
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  Nome
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  E-mail
                </label>
                <input
                  type="email"
                  required
                  value={createEmail}
                  onChange={(e) => setCreateEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  Senha inicial (mínimo 8 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] px-4 py-2 text-xs font-semibold text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-60"
                >
                  {busy ? "Criando..." : "Criar Super-Admin"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Editar Super-Admin */}
      {editingUser ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#3E2723]">
                Editar Super-Admin
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleEditUser} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  Nome
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  E-mail
                </label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] px-4 py-2 text-xs font-semibold text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-60"
                >
                  {busy ? "Salvando..." : "Salvar Alterações"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Redefinir Senha */}
      {resetUser ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#3E2723]">
                Redefinir Senha — {resetUser.name}
              </h3>
              <button
                type="button"
                onClick={() => setResetUser(null)}
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  Nova Senha (mínimo 8 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetUser(null)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] px-4 py-2 text-xs font-semibold text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-60"
                >
                  {busy ? "Atualizando..." : "Definir Nova Senha"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
