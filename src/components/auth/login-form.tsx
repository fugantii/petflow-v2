"use client";

import { useActionState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Lock, Mail, PawPrint, Sparkles } from "lucide-react";
import { loginAction, type LoginActionState } from "@/app/actions/auth-actions";

interface LoginFormProps {
  tenantSlug?: string;
  tenantName?: string;
  logoUrl?: string | null;
  resetSuccess?: boolean;
}

const initialState: LoginActionState = {};

export function LoginForm({
  tenantSlug,
  tenantName,
  logoUrl,
  resetSuccess = false,
}: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState
  );

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF6F0] px-4 py-10 text-[#3E2723]">
      <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 shadow-sm">
        <div className="mb-7 flex flex-col items-center text-center">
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
            {tenantName || "PetFlow"}
          </h1>
          <p className="mt-1 text-sm text-[#6D4C41]">
            {tenantName
              ? "Acesse sua unidade no PetFlow"
              : "Entre na plataforma de gestão canina"}
          </p>
        </div>

        <form action={formAction} className="space-y-4">
          {resetSuccess ? (
            <div className="rounded-xl border border-[#CFE2C8] bg-[#F3F9F0] px-3.5 py-2.5 text-sm font-medium text-[#2B5924]">
              Senha redefinida com sucesso! Entre com sua nova senha.
            </div>
          ) : null}

          {tenantSlug ? (
            <input type="hidden" name="tenantSlug" value={tenantSlug} />
          ) : null}

          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6D4C41]"
            >
              E-mail
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="voce@unidade.com.br"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 py-2.5 pl-10 pr-3 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7C4A21]/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6D4C41]"
            >
              Senha
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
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
            {isPending ? "Entrando..." : "Entrar"}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-[#EFE6DA] pt-4 text-xs text-[#6D4C41]">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#7C4A21]" />
            Assistente nescAU integrado
          </span>
          <div className="flex items-center gap-3">
            <Link href="/privacidade" className="hover:text-[#7C4A21] hover:underline">
              Privacidade
            </Link>
            <Link href="/termos" className="hover:text-[#7C4A21] hover:underline">
              Termos
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
