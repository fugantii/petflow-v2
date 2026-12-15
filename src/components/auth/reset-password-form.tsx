"use client";

import { useActionState } from "react";
import Image from "next/image";
import Link from "next/link";
import { KeyRound, Lock, PawPrint, Sparkles } from "lucide-react";
import {
  resetPasswordWithTokenAction,
  type ResetPasswordActionState,
} from "@/app/actions/auth-actions";

interface ResetPasswordFormProps {
  token: string;
  userName: string;
  userEmail: string;
  tenantName?: string;
  tenantSlug?: string;
  logoUrl?: string | null;
}

const initialState: ResetPasswordActionState = {};

export function ResetPasswordForm({
  token,
  userName,
  userEmail,
  tenantName,
  tenantSlug,
  logoUrl,
}: ResetPasswordFormProps) {
  const [state, formAction, isPending] = useActionState(
    resetPasswordWithTokenAction,
    initialState
  );

  const loginHref = tenantSlug ? `/login/${tenantSlug}` : "/login";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF6F0] px-4 py-10 text-[#3E2723]">
      <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          {logoUrl ? (
            <div className="mb-4 flex items-center justify-center rounded-xl bg-[#FAF6F0] px-5 py-3">
              <Image
                src={logoUrl}
                alt={tenantName || "PetFlow"}
                width={180}
                height={96}
                unoptimized
                className="h-24 w-auto max-w-[180px] object-contain"
              />
            </div>
          ) : (
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#7C4A21] text-white shadow-sm">
              <PawPrint className="h-7 w-7" />
            </div>
          )}

          <h1 className="text-2xl font-semibold tracking-tight text-[#3E2723]">
            Redefinir Senha
          </h1>
          <p className="mt-1 text-sm text-[#6D4C41]">
            {tenantName ? `${tenantName} • PetFlow` : "PetFlow"}
          </p>
        </div>

        <div className="mb-5 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-4 py-3 text-xs text-[#6D4C41]">
          <p className="font-semibold text-[#3E2723]">{userName}</p>
          <p>{userEmail}</p>
        </div>

        <form action={formAction} className="space-y-4">
          <input type="hidden" name="token" value={token} />

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6D4C41]"
            >
              Nova Senha
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 py-2.5 pl-10 pr-3 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7C4A21]/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6D4C41]"
            >
              Confirmar Nova Senha
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="Repita a nova senha"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 py-2.5 pl-10 pr-3 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7C4A21]/15"
              />
            </div>
          </div>

          {state.error ? (
            <div
              role="alert"
              className="rounded-xl border border-[#E5B8B2] bg-[#FDF3F2] px-3.5 py-2.5 text-sm text-[#8E2A20]"
            >
              {state.error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={isPending}
            className="w-full cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Salvando nova senha..." : "Salvar Nova Senha"}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-[#EFE6DA] pt-4 text-xs text-[#6D4C41]">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#7C4A21]" />
            PetFlow Segurança
          </span>
          <Link href={loginHref} className="font-semibold text-[#7C4A21] hover:underline">
            Voltar ao login
          </Link>
        </div>
      </div>
    </div>
  );
}
