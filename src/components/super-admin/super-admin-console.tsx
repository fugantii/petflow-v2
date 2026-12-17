"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeDollarSign,
  Building2,
  Check,
  Copy,
  Dog,
  Edit3,
  FileSpreadsheet,
  FileText,
  Headset,
  LogOut,
  Mail,
  PawPrint,
  Plus,
  Power,
  Presentation,
  Users,
  X,
} from "lucide-react";
import type { PlanType } from "@prisma/client";
import { logoutAction } from "@/app/actions/auth-actions";
import {
  createTenantAction,
  enterSupportModeAction,
  toggleTenantStatusAction,
  updateTenantAction,
} from "@/app/actions/super-admin-actions";
import { AVAILABLE_MODULES, PLAN_OPTIONS } from "@/lib/constants";
import { formatDisplayGreetingName } from "@/lib/format";

export interface SuperAdminTenantItem {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  plan: PlanType;
  activeModules: string[];
  isActive: boolean;
  createdAt: string;
  counts: {
    branches: number;
    dogs: number;
    users: number;
  };
}

interface SuperAdminConsoleProps {
  userName: string;
  tenants: SuperAdminTenantItem[];
  podId: string;
}

function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function SuperAdminConsole({
  userName,
  tenants,
  podId,
}: SuperAdminConsoleProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const [plan, setPlan] = useState<PlanType>("PRO");
  const [activeModules, setActiveModules] = useState<string[]>([
    "DAYCARE",
    "HOTEL",
    "BATH",
    "CONTRACTS",
    "FINANCE",
    "CHAT",
    "NESCAU",
  ]);
  const [isActive, setIsActive] = useState(true);

  const [firstBranchName, setFirstBranchName] = useState("");
  const [firstBranchAddress, setFirstBranchAddress] = useState("");
  const [firstBranchPhone, setFirstBranchPhone] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  function openCreateModal() {
    setModalMode("create");
    setEditingTenantId(null);
    setName("");
    setSlug("");
    setSlugTouched(false);
    setLogoUrl("");
    setPlan("PRO");
    setActiveModules(["DAYCARE", "HOTEL", "BATH", "CONTRACTS", "FINANCE", "CHAT", "NESCAU"]);
    setIsActive(true);
    setFirstBranchName("Unidade Principal");
    setFirstBranchAddress("");
    setFirstBranchPhone("");
    setAdminName("");
    setAdminEmail("");
    setAdminPassword("");
    setFeedback(null);
  }

  function openEditModal(tenant: SuperAdminTenantItem) {
    setModalMode("edit");
    setEditingTenantId(tenant.id);
    setName(tenant.name);
    setSlug(tenant.slug);
    setSlugTouched(true);
    setLogoUrl(tenant.logoUrl ?? "");
    setPlan(tenant.plan);
    setActiveModules(tenant.activeModules);
    setIsActive(tenant.isActive);
    setFeedback(null);
  }

  function toggleModule(modId: string) {
    setActiveModules((prev) =>
      prev.includes(modId) ? prev.filter((m) => m !== modId) : [...prev, modId]
    );
  }

  async function handleCopyLoginLink(tenant: SuperAdminTenantItem) {
    const path = `/login/${tenant.slug}`;
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(tenant.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setFeedback({ type: "error", text: `Link: ${fullUrl}` });
    }
  }

  function handleSaveTenant(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      if (modalMode === "create") {
        const res = await createTenantAction({
          name,
          slug,
          logoUrl,
          plan,
          activeModules,
          isActive,
          firstBranchName,
          firstBranchAddress,
          firstBranchPhone,
          adminName,
          adminEmail,
          adminPassword,
        });
        setFeedback({ type: res.ok ? "success" : "error", text: res.message });
        if (res.ok) {
          setModalMode(null);
          router.refresh();
        }
      } else if (modalMode === "edit" && editingTenantId) {
        const res = await updateTenantAction({
          tenantId: editingTenantId,
          name,
          slug,
          logoUrl,
          plan,
          activeModules,
          isActive,
        });
        setFeedback({ type: res.ok ? "success" : "error", text: res.message });
        if (res.ok) {
          setModalMode(null);
          router.refresh();
        }
      }
    });
  }

  function handleToggleStatus(tenant: SuperAdminTenantItem) {
    startTransition(async () => {
      const res = await toggleTenantStatusAction(tenant.id, !tenant.isActive);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      router.refresh();
    });
  }

  const greetingName = formatDisplayGreetingName(userName);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#3E2723]">
      <header className="border-b border-[#E6D9C8] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7C4A21] text-white shadow-xs">
              <PawPrint className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-[#3E2723]">
                PetFlow — Painel Super-Admin
              </h1>
              <p className="text-xs text-[#6D4C41]">
                Olá, {greetingName} • Gestão global de creches e suporte invisível
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/super-admin/financeiro"
              className="inline-flex items-center gap-2 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19]"
            >
              <BadgeDollarSign className="h-4 w-4" />
              Financeiro &amp; Planos PetFlow
            </Link>

            <Link
              href="/super-admin/comercial"
              className="inline-flex items-center gap-2 rounded-xl border border-[#7C4A21] bg-[#FAF6F0] px-3.5 py-2 text-sm font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA]"
            >
              <FileText className="h-4 w-4" />
              Propostas &amp; Contratos SaaS
            </Link>

            <Link
              href="/super-admin/pitch"
              className="inline-flex items-center gap-2 rounded-xl border border-[#7C4A21] bg-white px-3.5 py-2 text-sm font-semibold text-[#7C4A21] transition hover:bg-[#FAF6F0]"
            >
              <Presentation className="h-4 w-4" />
              Apresentação Comercial (Pitch &amp; Planos)
            </Link>

            <Link
              href="/super-admin/email-apresentacao"
              className="inline-flex items-center gap-2 rounded-xl border border-[#7C4A21] bg-[#FAF6F0] px-3.5 py-2 text-sm font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA]"
            >
              <Mail className="h-4 w-4" />
              Enviar E-mail de Apresentação (HappyDog)
            </Link>

            <Link
              href="/super-admin/usuarios"
              className="inline-flex items-center gap-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2 text-sm font-medium text-[#3E2723] transition hover:bg-[#EFE6DA]"
            >
              <Users className="h-4 w-4 text-[#7C4A21]" />
              Usuários Super-Admin &amp; Minha Senha
            </Link>

            <Link
              href="/super-admin/migracao"
              className="inline-flex items-center gap-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2 text-sm font-medium text-[#3E2723] transition hover:bg-[#EFE6DA]"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#7C4A21]" />
              Importar Planilha CSV
            </Link>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19]"
            >
              <Plus className="h-4 w-4" />
              Nova Creche
            </button>

            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-3.5 py-2 text-sm font-medium text-[#3E2723] transition hover:bg-[#FAF6F0]"
              >
                <LogOut className="h-4 w-4 text-[#7C4A21]" />
                Sair
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-5 py-6 lg:px-8">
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

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
              Creches cadastradas
            </p>
            <p className="mt-2 text-3xl font-semibold text-[#3E2723]">
              {tenants.length}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
              Creches ativas
            </p>
            <p className="mt-2 text-3xl font-semibold text-[#3E2723]">
              {tenants.filter((t) => t.isActive).length}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
              Total de cães na rede
            </p>
            <p className="mt-2 text-3xl font-semibold text-[#3E2723]">
              {tenants.reduce((acc, t) => acc + t.counts.dogs, 0)}
            </p>
          </div>
        </div>

        <div className="grid gap-4">
          {tenants.map((tenant) => (
            <div
              key={tenant.id}
              className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-20 w-28 shrink-0 items-center justify-center rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] p-2">
                    {tenant.logoUrl ? (
                      <Image
                        src={tenant.logoUrl}
                        alt={tenant.name}
                        width={140}
                        height={72}
                        unoptimized
                        className="h-16 w-auto max-w-[100px] object-contain"
                      />
                    ) : (
                      <PawPrint className="h-7 w-7 text-[#7C4A21]" />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-[#3E2723]">
                        {tenant.name}
                      </h2>
                      <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-xs font-semibold text-[#7C4A21]">
                        {tenant.plan}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          tenant.isActive
                            ? "bg-[#EEF7EA] text-[#2E6B24]"
                            : "bg-[#FDF3F2] text-[#8E2A20]"
                        }`}
                      >
                        {tenant.isActive ? "Ativo" : "Suspenso"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6D4C41]">
                      <code className="rounded-md bg-[#FAF6F0] px-2 py-0.5 text-[#3E2723]">
                        /login/{tenant.slug}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyLoginLink(tenant)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DFD2C0] bg-white px-2 py-0.5 text-xs font-medium text-[#7C4A21] hover:bg-[#FAF6F0]"
                      >
                        {copiedId === tenant.id ? (
                          <>
                            <Check className="h-3 w-3" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copiar link
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#6D4C41]">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                        {tenant.counts.branches} filiais
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Dog className="h-3.5 w-3.5 text-[#7C4A21]" />
                        {tenant.counts.dogs} cães
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-[#7C4A21]" />
                        {tenant.counts.users} usuários
                      </span>
                    </div>

                    {tenant.activeModules.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {tenant.activeModules.map((mod) => {
                          const label =
                            AVAILABLE_MODULES.find((m) => m.id === mod)?.label ?? mod;
                          return (
                            <span
                              key={mod}
                              className="rounded-md border border-[#EFE6DA] bg-[#FAF6F0] px-2 py-0.5 text-[11px] font-medium text-[#6D4C41]"
                            >
                              {label}
                            </span>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <form action={enterSupportModeAction.bind(null, tenant.id, undefined)}>
                    <button
                      type="submit"
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19]"
                    >
                      <Headset className="h-4 w-4" />
                      Entrar em Modo Suporte
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={() => openEditModal(tenant)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm font-medium text-[#3E2723] transition hover:bg-[#FAF6F0]"
                  >
                    <Edit3 className="h-4 w-4 text-[#7C4A21]" />
                    Editar
                  </button>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleToggleStatus(tenant)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm font-medium text-[#3E2723] transition hover:bg-[#FAF6F0] disabled:opacity-50"
                  >
                    <Power className="h-4 w-4 text-[#7C4A21]" />
                    {tenant.isActive ? "Suspender" : "Ativar"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>

      <footer className="border-t border-[#E6D9C8] bg-[#FFFFFF] py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 text-xs text-[#6D4C41] lg:px-8">
          <span>PetFlow V2 — Console Administrativo</span>
          <span className="rounded-full border border-[#E6D9C8] bg-[#FAF6F0] px-3 py-1 font-medium text-[#7C4A21]">
            Ambiente: {podId}
          </span>
        </div>
      </footer>

      {modalMode ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h2 className="text-lg font-semibold text-[#3E2723]">
                {modalMode === "create" ? "Cadastrar Nova Creche" : "Editar Creche"}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTenant} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Nome da creche *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (!slugTouched) {
                        setSlug(slugify(e.target.value));
                      }
                    }}
                    placeholder="Ex: HappyDog"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Slug único *
                  </label>
                  <input
                    required
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(slugify(e.target.value));
                    }}
                    placeholder="happydog"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    URL do Logo (opcional)
                  </label>
                  <input
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Plano *
                  </label>
                  <select
                    value={plan}
                    onChange={(e) => setPlan(e.target.value as PlanType)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                  >
                    {PLAN_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Módulos ativos
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {AVAILABLE_MODULES.map((mod) => (
                    <label
                      key={mod.id}
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/60 px-3 py-2 text-xs font-medium text-[#3E2723]"
                    >
                      <input
                        type="checkbox"
                        checked={activeModules.includes(mod.id)}
                        onChange={() => toggleModule(mod.id)}
                        className="accent-[#7C4A21]"
                      />
                      {mod.label}
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#3E2723]">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#7C4A21]"
                />
                Acesso ativo (desmarque para suspender a creche)
              </label>

              {modalMode === "create" ? (
                <>
                  <div className="border-t border-[#EFE6DA] pt-4">
                    <h3 className="mb-3 text-sm font-semibold text-[#7C4A21]">
                      Primeira Filial
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                          Nome da filial *
                        </label>
                        <input
                          required
                          value={firstBranchName}
                          onChange={(e) => setFirstBranchName(e.target.value)}
                          className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                          Endereço
                        </label>
                        <input
                          value={firstBranchAddress}
                          onChange={(e) => setFirstBranchAddress(e.target.value)}
                          className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                          Telefone
                        </label>
                        <input
                          value={firstBranchPhone}
                          onChange={(e) => setFirstBranchPhone(e.target.value)}
                          className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[#EFE6DA] pt-4">
                    <h3 className="mb-3 text-sm font-semibold text-[#7C4A21]">
                      Administrador Inicial
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                          Nome *
                        </label>
                        <input
                          required
                          value={adminName}
                          onChange={(e) => setAdminName(e.target.value)}
                          placeholder="Dra. Camila"
                          className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                          E-mail *
                        </label>
                        <input
                          required
                          type="email"
                          value={adminEmail}
                          onChange={(e) => setAdminEmail(e.target.value)}
                          placeholder="admin@creche.com.br"
                          className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                          Senha inicial *
                        </label>
                        <input
                          required
                          type="password"
                          minLength={6}
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          placeholder="Mínimo 6 caracteres"
                          className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                        />
                      </div>
                    </div>
                  </div>
                </>
              ) : null}

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723] hover:bg-[#FAF6F0]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending
                    ? "Salvando..."
                    : modalMode === "create"
                      ? "Criar Creche"
                      : "Salvar Alterações"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
