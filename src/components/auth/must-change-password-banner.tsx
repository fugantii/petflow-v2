"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldAlert, X } from "lucide-react";
import { PasswordStrengthField } from "@/components/ui/password-strength-field";

interface MustChangePasswordBannerProps {
  mustChangePassword: boolean;
  userEmail: string;
  userName: string;
}

export function MustChangePasswordBanner({
  mustChangePassword,
  userEmail,
  userName,
}: MustChangePasswordBannerProps) {
  const router = useRouter();
  const [dismissed, setDismissed] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!mustChangePassword || dismissed) {
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/user/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Não foi possível alterar a senha.");
        return;
      }
      setModalOpen(false);
      setDismissed(true);
      router.refresh();
    } catch {
      setError("Erro de conexão ao alterar a senha.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              Você está usando uma <strong>senha temporária</strong>. Por
              segurança, cadastre uma nova senha pessoal forte.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#653B19]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Alterar Senha Agora
          </button>
        </div>
      </div>

      {modalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs print:hidden"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#3E2723]">
                Definir Nova Senha Pessoal
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Senha atual / temporária
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21] focus:bg-white"
                />
              </div>

              <PasswordStrengthField
                id="bannerNewPassword"
                name="bannerNewPassword"
                label="Nova senha forte"
                value={newPassword}
                onChange={setNewPassword}
                context={{ email: userEmail, name: userName }}
              />

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Confirmar nova senha
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21] focus:bg-white"
                />
              </div>

              {error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {error}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] px-4 py-2 text-xs font-semibold text-[#3E2723]"
                >
                  Depois
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-60"
                >
                  {saving ? "Salvando..." : "Salvar Nova Senha"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
