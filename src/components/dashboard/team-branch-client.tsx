"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  Clock,
  Crosshair,
  Edit3,
  ExternalLink,
  HeartHandshake,
  MapPin,
  Plus,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import type { UserRole } from "@prisma/client";
import {
  saveBranchAction,
  saveTeamMemberAction,
} from "@/app/actions/team-actions";
import {
  normalizeCoordinateText,
  parseCoordinateInput,
  parseCoordinatesOrMapsUrl,
} from "@/lib/geo";
import {
  AdminPasswordButtons,
  AdminPasswordModals,
  useAdminPasswordManager,
} from "@/components/dashboard/admin-password-manager";
import {
  JOB_ROLES,
  JOB_ROLE_LABELS,
  deriveRoleFromJobRoles,
} from "@/lib/constants";

export interface TeamMemberItem {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  jobRoles: string[];
  allowedBranchIds: string[];
  isAlsoTutor: boolean;
  exemptFromServiceFees: boolean;
  isActive: boolean;
}

export interface BranchItem {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusMeters?: number;
  closingTime: string;
  lateFeeToleranceMinutes?: number;
  lateFeePerBlock: number;
  lateFeeBlockMinutes?: number;
  price1xWeek?: number;
  price2xWeek?: number;
  price3xWeek?: number;
  price4xWeek?: number;
  price5xWeek?: number;
  extraDayPrice?: number;
  defaultHotelDailyRate?: number;
  hotelExtraHourRate?: number;
  hotelExtraHourToleranceMinutes?: number;
  siblingDiscountPercent?: number;
  breakfastTime: string;
  lunchTime: string;
  dinnerTime: string;
  medicationAdminAlertMinutes: number;
  mealAdminAlertMinutes: number;
  maxDaycareCapacity: number;
  maxHotelCapacity: number;
  pixKey?: string | null;
  pixKeyType?: string | null;
  pixRecipientName?: string | null;
  pixCity?: string | null;
}

interface TeamBranchClientProps {
  members: TeamMemberItem[];
  branches: BranchItem[];
  canManagePasswords: boolean;
}

const JOB_ROLE_BADGE_CLASS: Record<string, string> = {
  ADMIN: "bg-[#7C4A21] text-white",
  MANAGER: "bg-[#EFE6DA] text-[#5D3718]",
  ADMINISTRATIVE: "bg-[#ECE8F6] text-[#433878] border border-[#D8D0EC]",
  VET: "bg-[#E6F3EE] text-[#1E6B52]",
  MONITOR: "bg-[#EEF2FB] text-[#2F4B8F]",
  BATHER: "bg-[#FDF2EA] text-[#9A4B16]",
};

export function TeamBranchClient({
  members,
  branches,
  canManagePasswords,
}: TeamBranchClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const passwordManager = useAdminPasswordManager();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal de membro
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | undefined>();
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberPhone, setMemberPhone] = useState("");
  const [memberPassword, setMemberPassword] = useState("");
  const [memberJobRoles, setMemberJobRoles] = useState<string[]>(["MONITOR"]);
  const [allBranches, setAllBranches] = useState(true);
  const [allowedBranchIds, setAllowedBranchIds] = useState<string[]>([]);
  const [isAlsoTutor, setIsAlsoTutor] = useState(false);
  const [exemptFromServiceFees, setExemptFromServiceFees] = useState(false);
  const [memberIsActive, setMemberIsActive] = useState(true);

  // Modal de filial
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranchId, setEditingBranchId] = useState<string | undefined>();
  const [branchName, setBranchName] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchPhone, setBranchPhone] = useState("");
  const [branchLatitude, setBranchLatitude] = useState("");
  const [branchLongitude, setBranchLongitude] = useState("");
  const [branchGeofenceRadiusMeters, setBranchGeofenceRadiusMeters] =
    useState("200");
  const [branchLateFeeToleranceMinutes, setBranchLateFeeToleranceMinutes] =
    useState("10");
  const [branchMapsPasteInput, setBranchMapsPasteInput] = useState("");
  const [branchGeoLoading, setBranchGeoLoading] = useState(false);
  const [closingTime, setClosingTime] = useState("19:00");
  const [lateFeePerBlock, setLateFeePerBlock] = useState("0");
  const [hotelExtraHourRate, setHotelExtraHourRate] = useState("25");
  const [hotelExtraHourToleranceMinutes, setHotelExtraHourToleranceMinutes] =
    useState("15");
  const [maxDaycareCapacity, setMaxDaycareCapacity] = useState("30");
  const [maxHotelCapacity, setMaxHotelCapacity] = useState("15");
  const [breakfastTime, setBreakfastTime] = useState("08:30");
  const [lunchTime, setLunchTime] = useState("12:00");
  const [dinnerTime, setDinnerTime] = useState("18:00");
  const [medicationAdminAlertMinutes, setMedicationAdminAlertMinutes] =
    useState("60");
  const [mealAdminAlertMinutes, setMealAdminAlertMinutes] = useState("120");

  function openNewMemberModal() {
    setEditingMemberId(undefined);
    setMemberName("");
    setMemberEmail("");
    setMemberPhone("");
    setMemberPassword("");
    setMemberJobRoles(["MONITOR"]);
    setAllBranches(true);
    setAllowedBranchIds(branches.map((b) => b.id));
    setIsAlsoTutor(false);
    setExemptFromServiceFees(false);
    setMemberIsActive(true);
    setMemberModalOpen(true);
  }

  function openEditMemberModal(member: TeamMemberItem) {
    setEditingMemberId(member.id);
    setMemberName(member.name);
    setMemberEmail(member.email);
    setMemberPhone(member.phone ?? "");
    setMemberPassword("");
    setMemberJobRoles(member.jobRoles.length > 0 ? member.jobRoles : ["MONITOR"]);
    const hasAll = member.allowedBranchIds.length === 0;
    setAllBranches(hasAll);
    setAllowedBranchIds(
      hasAll ? branches.map((b) => b.id) : member.allowedBranchIds
    );
    setIsAlsoTutor(member.isAlsoTutor);
    setExemptFromServiceFees(member.exemptFromServiceFees);
    setMemberIsActive(member.isActive);
    setMemberModalOpen(true);
  }

  function toggleJobRole(roleId: string) {
    setMemberJobRoles((prev) =>
      prev.includes(roleId)
        ? prev.filter((r) => r !== roleId)
        : [...prev, roleId]
    );
  }

  function toggleAllowedBranch(branchId: string) {
    setAllowedBranchIds((prev) =>
      prev.includes(branchId)
        ? prev.filter((id) => id !== branchId)
        : [...prev, branchId]
    );
  }

  function handleSaveMember(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await saveTeamMemberAction({
        id: editingMemberId,
        name: memberName,
        email: memberEmail,
        phone: memberPhone,
        password: memberPassword || undefined,
        jobRoles: memberJobRoles,
        allBranches,
        allowedBranchIds,
        isAlsoTutor,
        exemptFromServiceFees: isAlsoTutor ? exemptFromServiceFees : false,
        isActive: memberIsActive,
      });

      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setMemberModalOpen(false);
        router.refresh();
      }
    });
  }

  function openNewBranchModal() {
    setEditingBranchId(undefined);
    setBranchName("");
    setBranchAddress("");
    setBranchPhone("");
    setBranchLatitude("");
    setBranchLongitude("");
    setBranchGeofenceRadiusMeters("200");
    setBranchLateFeeToleranceMinutes("10");
    setBranchMapsPasteInput("");
    setClosingTime("19:00");
    setLateFeePerBlock("0");
    setHotelExtraHourRate("25");
    setHotelExtraHourToleranceMinutes("15");
    setMaxDaycareCapacity("30");
    setMaxHotelCapacity("15");
    setBreakfastTime("08:30");
    setLunchTime("12:00");
    setDinnerTime("18:00");
    setMedicationAdminAlertMinutes("60");
    setMealAdminAlertMinutes("120");
    setBranchModalOpen(true);
  }

  function openEditBranchModal(branch: BranchItem) {
    setEditingBranchId(branch.id);
    setBranchName(branch.name);
    setBranchAddress(branch.address ?? "");
    setBranchPhone(branch.phone ?? "");
    setBranchLatitude(
      branch.latitude !== null && branch.latitude !== undefined
        ? String(branch.latitude)
        : ""
    );
    setBranchLongitude(
      branch.longitude !== null && branch.longitude !== undefined
        ? String(branch.longitude)
        : ""
    );
    setBranchGeofenceRadiusMeters(String(branch.geofenceRadiusMeters ?? 200));
    setBranchLateFeeToleranceMinutes(
      String(branch.lateFeeToleranceMinutes ?? 10)
    );
    setBranchMapsPasteInput("");
    setClosingTime(branch.closingTime);
    setLateFeePerBlock(String(branch.lateFeePerBlock));
    setHotelExtraHourRate(String(branch.hotelExtraHourRate ?? 25));
    setHotelExtraHourToleranceMinutes(
      String(branch.hotelExtraHourToleranceMinutes ?? 15)
    );
    setMaxDaycareCapacity(String(branch.maxDaycareCapacity));
    setMaxHotelCapacity(String(branch.maxHotelCapacity));
    setBreakfastTime(branch.breakfastTime);
    setLunchTime(branch.lunchTime);
    setDinnerTime(branch.dinnerTime);
    setMedicationAdminAlertMinutes(String(branch.medicationAdminAlertMinutes));
    setMealAdminAlertMinutes(String(branch.mealAdminAlertMinutes));
    setBranchModalOpen(true);
  }

  function handleBranchUseCurrentLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setFeedback({
        type: "error",
        text: "Seu navegador não suporta geolocalização.",
      });
      return;
    }
    setBranchGeoLoading(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBranchLatitude(pos.coords.latitude.toFixed(6));
        setBranchLongitude(pos.coords.longitude.toFixed(6));
        setBranchGeoLoading(false);
      },
      (err) => {
        setBranchGeoLoading(false);
        setFeedback({
          type: "error",
          text:
            err.code === 1
              ? "Permissão de localização negada pelo navegador."
              : "Não foi possível obter sua localização atual.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handleApplyBranchMapsInput() {
    const parsed = parseCoordinatesOrMapsUrl(branchMapsPasteInput);
    if (!parsed) {
      setFeedback({
        type: "error",
        text: "Não foi possível identificar latitude e longitude neste texto/link.",
      });
      return;
    }
    setBranchLatitude(String(parsed.latitude));
    setBranchLongitude(String(parsed.longitude));
    setBranchMapsPasteInput("");
  }

  function handleSaveBranch(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const parsedLat = parseCoordinateInput(branchLatitude);
    const parsedLng = parseCoordinateInput(branchLongitude);

    if (
      branchLatitude.trim() !== "" &&
      (parsedLat === null || parsedLat < -90 || parsedLat > 90)
    ) {
      setFeedback({
        type: "error",
        text: "Latitude inválida. Informe um número entre -90 e 90.",
      });
      return;
    }
    if (
      branchLongitude.trim() !== "" &&
      (parsedLng === null || parsedLng < -180 || parsedLng > 180)
    ) {
      setFeedback({
        type: "error",
        text: "Longitude inválida. Informe um número entre -180 e 180.",
      });
      return;
    }
    if ((parsedLat !== null) !== (parsedLng !== null)) {
      setFeedback({
        type: "error",
        text: "Preencha tanto a Latitude quanto a Longitude (ou deixe ambos vazios).",
      });
      return;
    }

    startTransition(async () => {
      const res = await saveBranchAction({
        id: editingBranchId,
        name: branchName,
        address: branchAddress,
        phone: branchPhone,
        latitude: parsedLat,
        longitude: parsedLng,
        geofenceRadiusMeters: Number(branchGeofenceRadiusMeters),
        lateFeeToleranceMinutes: Number(branchLateFeeToleranceMinutes),
        closingTime,
        lateFeePerBlock: Number(lateFeePerBlock),
        hotelExtraHourRate: Number(hotelExtraHourRate),
        hotelExtraHourToleranceMinutes: Number(hotelExtraHourToleranceMinutes),
        maxDaycareCapacity: Number(maxDaycareCapacity),
        maxHotelCapacity: Number(maxHotelCapacity),
        breakfastTime,
        lunchTime,
        dinnerTime,
        medicationAdminAlertMinutes: Number(medicationAdminAlertMinutes),
        mealAdminAlertMinutes: Number(mealAdminAlertMinutes),
      });

      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setBranchModalOpen(false);
        router.refresh();
      }
    });
  }

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));

  return (
    <div className="space-y-8">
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

      {/* SEÇÃO EQUIPE */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
              <Users className="h-5 w-5 text-[#7C4A21]" />
              Equipe da Creche
            </h2>
            <p className="text-sm text-[#6D4C41]">
              Funções acumuláveis, permissões por filial e benefício de sócio/funcionário tutor.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewMemberModal}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19]"
          >
            <Plus className="h-4 w-4" />
            Novo Membro
          </button>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-[#EFE6DA] bg-[#FAF6F0] text-xs font-semibold uppercase text-[#6D4C41]">
                <tr>
                  <th className="px-4 py-3">Membro</th>
                  <th className="px-4 py-3">Funções</th>
                  <th className="px-4 py-3">Filiais Permitidas</th>
                  <th className="px-4 py-3">Benefício & Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE6DA]">
                {members.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-sm text-[#6D4C41]"
                    >
                      Nenhum membro cadastrado nesta creche.
                    </td>
                  </tr>
                ) : (
                  members.map((member) => (
                    <tr key={member.id} className="hover:bg-[#FAF6F0]/50">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#3E2723]">
                          {member.name}
                        </p>
                        <p className="text-xs text-[#6D4C41]">{member.email}</p>
                        {member.phone ? (
                          <p className="text-xs text-[#8D6E63]">
                            {member.phone}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {member.jobRoles.map((jr) => (
                            <span
                              key={jr}
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                JOB_ROLE_BADGE_CLASS[jr] ??
                                "bg-[#FAF6F0] text-[#3E2723]"
                              }`}
                            >
                              {JOB_ROLE_LABELS[jr] ?? jr}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#6D4C41]">
                        {member.allowedBranchIds.length === 0
                          ? "Todas as filiais"
                          : member.allowedBranchIds
                              .map((id) => branchMap.get(id) ?? "Filial")
                              .join(", ")}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              member.isActive
                                ? "bg-[#EEF7EA] text-[#2E6B24]"
                                : "bg-[#FDF3F2] text-[#8E2A20]"
                            }`}
                          >
                            {member.isActive ? "Ativo" : "Inativo"}
                          </span>
                          {member.isAlsoTutor ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-xs font-semibold text-[#7C4A21]">
                              <HeartHandshake className="h-3 w-3" />
                              Também é Tutor
                            </span>
                          ) : null}
                          {member.isAlsoTutor && member.exemptFromServiceFees ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4D8] px-2.5 py-0.5 text-xs font-semibold text-[#8A5A00]">
                              <ShieldCheck className="h-3 w-3" />
                              Isento — Custo Zero
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {canManagePasswords ? (
                            <AdminPasswordButtons
                              compact
                              target={{
                                userId: member.id,
                                name: member.name,
                                email: member.email,
                              }}
                              onResendInitial={passwordManager.requestInitialPassword}
                              onSendReset={passwordManager.requestPasswordReset}
                            />
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openEditMemberModal(member)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-medium text-[#3E2723] hover:bg-[#FAF6F0]"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-[#7C4A21]" />
                            Editar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SEÇÃO FILIAIS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
              <Building2 className="h-5 w-5 text-[#7C4A21]" />
              Filiais & Parâmetros por Unidade
            </h2>
            <p className="text-sm text-[#6D4C41]">
              Cada filial possui horários, capacidades, refeições e alertas independentes.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewBranchModal}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0]"
          >
            <Plus className="h-4 w-4 text-[#7C4A21]" />
            Nova Filial
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {branches.map((branch) => (
            <div
              key={branch.id}
              className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-[#3E2723]">
                    {branch.name}
                  </h3>
                  {branch.address ? (
                    <p className="mt-0.5 text-xs text-[#6D4C41]">
                      {branch.address}
                    </p>
                  ) : null}
                  {branch.phone ? (
                    <p className="text-xs text-[#8D6E63]">{branch.phone}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => openEditBranchModal(branch)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-1.5 text-xs font-medium text-[#3E2723] hover:bg-[#EFE6DA]"
                >
                  <Edit3 className="h-3.5 w-3.5 text-[#7C4A21]" />
                  Editar
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-[#FAF6F0] p-3 text-xs text-[#6D4C41]">
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#7C4A21]" />
                  Fechamento: <strong className="text-[#3E2723]">{branch.closingTime}</strong>
                </div>
                <div>
                  Taxa atraso:{" "}
                  <strong className="text-[#3E2723]">
                    R$ {branch.lateFeePerBlock.toFixed(2)}
                  </strong>
                </div>
                <div>
                  Cap. Creche:{" "}
                  <strong className="text-[#3E2723]">
                    {branch.maxDaycareCapacity} cães
                  </strong>
                </div>
                <div>
                  Cap. Hotel:{" "}
                  <strong className="text-[#3E2723]">
                    {branch.maxHotelCapacity} vagas
                  </strong>
                </div>
                <div className="col-span-2">
                  Refeições: Café{" "}
                  <strong className="text-[#3E2723]">{branch.breakfastTime}</strong> •
                  Almoço <strong className="text-[#3E2723]">{branch.lunchTime}</strong> •
                  Jantar <strong className="text-[#3E2723]">{branch.dinnerTime}</strong>
                </div>
                <div className="col-span-2">
                  Alertas Admin: Medicação{" "}
                  <strong className="text-[#3E2723]">
                    {branch.medicationAdminAlertMinutes} min
                  </strong>{" "}
                  • Refeição{" "}
                  <strong className="text-[#3E2723]">
                    {branch.mealAdminAlertMinutes} min
                  </strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* MODAL MEMBRO DA EQUIPE */}
      {memberModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="text-lg font-semibold text-[#3E2723]">
                {editingMemberId ? "Editar Membro da Equipe" : "Novo Membro da Equipe"}
              </h3>
              <button
                type="button"
                onClick={() => setMemberModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMember} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Nome completo *
                  </label>
                  <input
                    required
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Ex: Lucas Silva"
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
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="lucas@creche.com.br"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Telefone
                  </label>
                  <input
                    value={memberPhone}
                    onChange={(e) => setMemberPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    {editingMemberId ? "Nova senha (opcional)" : "Senha inicial *"}
                  </label>
                  <input
                    type="password"
                    required={!editingMemberId}
                    minLength={6}
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    placeholder={
                      editingMemberId ? "Deixe em branco para manter" : "Mínimo 6 caracteres"
                    }
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              {/* Funções acumuláveis */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase text-[#6D4C41]">
                    Funções na Creche (acumuláveis) *
                  </label>
                  <span className="text-xs text-[#7C4A21]">
                    Role principal: <strong>{deriveRoleFromJobRoles(memberJobRoles)}</strong>
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {JOB_ROLES.map((jr) => (
                    <label
                      key={jr.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/70 px-3 py-2.5 text-sm font-medium text-[#3E2723]"
                    >
                      <input
                        type="checkbox"
                        checked={memberJobRoles.includes(jr.id)}
                        onChange={() => toggleJobRole(jr.id)}
                        className="accent-[#7C4A21]"
                      />
                      {jr.label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Filiais permitidas */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Filiais Permitidas
                </label>
                <div className="space-y-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/50 p-3">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#3E2723]">
                    <input
                      type="checkbox"
                      checked={allBranches}
                      onChange={(e) => setAllBranches(e.target.checked)}
                      className="accent-[#7C4A21]"
                    />
                    Todas as filiais
                  </label>

                  {!allBranches ? (
                    <div className="grid gap-2 pt-1 sm:grid-cols-2">
                      {branches.map((branch) => (
                        <label
                          key={branch.id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E6D9C8] bg-white px-3 py-2 text-xs font-medium text-[#3E2723]"
                        >
                          <input
                            type="checkbox"
                            checked={allowedBranchIds.includes(branch.id)}
                            onChange={() => toggleAllowedBranch(branch.id)}
                            className="accent-[#7C4A21]"
                          />
                          {branch.name}
                        </label>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Benefício Pet (Sócio / Funcionário como Tutor) */}
              <div className="space-y-3 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4">
                <h4 className="text-sm font-semibold text-[#7C4A21]">
                  Benefício Pet (Sócio / Funcionário como Tutor)
                </h4>

                <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#EFE6DA] bg-white px-3.5 py-2.5">
                  <span className="text-sm font-medium text-[#3E2723]">
                    Também é Tutor (possui cães na creche)
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={isAlsoTutor}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setIsAlsoTutor(next);
                      if (!next) {
                        setExemptFromServiceFees(false);
                      }
                    }}
                    className="h-4 w-4 accent-[#7C4A21]"
                  />
                </label>

                {isAlsoTutor ? (
                  <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#EFE6DA] bg-white px-3.5 py-2.5">
                    <span className="text-sm font-medium text-[#3E2723]">
                      Isentar cobrança de Creche, Hotel e Banho (Custo Zero)
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      checked={exemptFromServiceFees}
                      onChange={(e) => setExemptFromServiceFees(e.target.checked)}
                      className="h-4 w-4 accent-[#7C4A21]"
                    />
                  </label>
                ) : null}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#3E2723]">
                <input
                  type="checkbox"
                  checked={memberIsActive}
                  onChange={(e) => setMemberIsActive(e.target.checked)}
                  className="accent-[#7C4A21]"
                />
                Cadastro ativo
              </label>

              <div className="space-y-3 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0]/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#7C4A21]">
                      <MapPin className="h-3.5 w-3.5" />
                      Geolocalização &amp; Portaria GPS
                    </h4>
                    {parseCoordinateInput(branchLatitude) !== null &&
                    parseCoordinateInput(branchLongitude) !== null ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        Ativa ({branchGeofenceRadiusMeters || 200}m)
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        Não configurada
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleBranchUseCurrentLocation}
                    disabled={branchGeoLoading}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#7C4A21] hover:bg-[#EFE6DA] disabled:opacity-50"
                  >
                    <Crosshair className="h-3 w-3" />
                    {branchGeoLoading
                      ? "Obtendo GPS..."
                      : "Capturar minha localização atual"}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Colar coordenadas (-23.52762, -46.73178) ou link do Google Maps"
                    value={branchMapsPasteInput}
                    onChange={(e) => setBranchMapsPasteInput(e.target.value)}
                    className="min-w-[200px] flex-1 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs text-[#3E2723]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyBranchMapsInput}
                    className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                  >
                    Preencher
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                      Latitude
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="-23.52762"
                      value={branchLatitude}
                      onChange={(e) =>
                        setBranchLatitude(normalizeCoordinateText(e.target.value))
                      }
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                      Longitude
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="-46.73178"
                      value={branchLongitude}
                      onChange={(e) =>
                        setBranchLongitude(
                          normalizeCoordinateText(e.target.value)
                        )
                      }
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                      Raio Portaria (m)
                    </label>
                    <input
                      type="number"
                      min="50"
                      max="2000"
                      required
                      value={branchGeofenceRadiusMeters}
                      onChange={(e) =>
                        setBranchGeofenceRadiusMeters(e.target.value)
                      }
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                      Tolerância Atraso (min)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      required
                      value={branchLateFeeToleranceMinutes}
                      onChange={(e) =>
                        setBranchLateFeeToleranceMinutes(e.target.value)
                      }
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                    />
                  </div>
                </div>

                {parseCoordinateInput(branchLatitude) !== null &&
                parseCoordinateInput(branchLongitude) !== null ? (
                  <div className="flex justify-end">
                    <a
                      href={`https://www.google.com/maps?q=${encodeURIComponent(
                        `${parseCoordinateInput(branchLatitude)},${parseCoordinateInput(branchLongitude)}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C4A21] underline hover:text-[#5D3718]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Conferir ponto no Google Maps
                    </a>
                  </div>
                ) : null}
              </div>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setMemberModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723] hover:bg-[#FAF6F0]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending || memberJobRoles.length === 0}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Salvar Membro"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* MODAL FILIAL */}
      {branchModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="text-lg font-semibold text-[#3E2723]">
                {editingBranchId ? "Editar Filial" : "Cadastrar Nova Filial"}
              </h3>
              <button
                type="button"
                onClick={() => setBranchModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBranch} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Nome da filial *
                  </label>
                  <input
                    required
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="Ex: Unidade Vila Madalena"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Endereço
                  </label>
                  <input
                    value={branchAddress}
                    onChange={(e) => setBranchAddress(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Telefone
                  </label>
                  <input
                    value={branchPhone}
                    onChange={(e) => setBranchPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Fechamento *
                  </label>
                  <input
                    type="time"
                    required
                    value={closingTime}
                    onChange={(e) => setClosingTime(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Taxa Atraso (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={lateFeePerBlock}
                    onChange={(e) => setLateFeePerBlock(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Cap. Creche
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={maxDaycareCapacity}
                    onChange={(e) => setMaxDaycareCapacity(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Cap. Hotel
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={maxHotelCapacity}
                    onChange={(e) => setMaxHotelCapacity(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Hora Extra Hotel (R$/h)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={hotelExtraHourRate}
                    onChange={(e) => setHotelExtraHourRate(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Tolerância Hora Extra Hotel (min)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    required
                    value={hotelExtraHourToleranceMinutes}
                    onChange={(e) =>
                      setHotelExtraHourToleranceMinutes(e.target.value)
                    }
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Horário Café
                  </label>
                  <input
                    type="time"
                    required
                    value={breakfastTime}
                    onChange={(e) => setBreakfastTime(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Horário Almoço
                  </label>
                  <input
                    type="time"
                    required
                    value={lunchTime}
                    onChange={(e) => setLunchTime(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Horário Jantar
                  </label>
                  <input
                    type="time"
                    required
                    value={dinnerTime}
                    onChange={(e) => setDinnerTime(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Alerta Admin Medicação (min)
                  </label>
                  <input
                    type="number"
                    min="5"
                    required
                    value={medicationAdminAlertMinutes}
                    onChange={(e) =>
                      setMedicationAdminAlertMinutes(e.target.value)
                    }
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Alerta Admin Refeição (min)
                  </label>
                  <input
                    type="number"
                    min="5"
                    required
                    value={mealAdminAlertMinutes}
                    onChange={(e) => setMealAdminAlertMinutes(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0]/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#7C4A21]">
                      <MapPin className="h-3.5 w-3.5" />
                      Geolocalização &amp; Portaria GPS
                    </h4>
                    {parseCoordinateInput(branchLatitude) !== null &&
                    parseCoordinateInput(branchLongitude) !== null ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        Ativa ({branchGeofenceRadiusMeters || 200}m)
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        Não configurada
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleBranchUseCurrentLocation}
                    disabled={branchGeoLoading}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#7C4A21] hover:bg-[#EFE6DA] disabled:opacity-50"
                  >
                    <Crosshair className="h-3 w-3" />
                    {branchGeoLoading
                      ? "Obtendo GPS..."
                      : "Capturar minha localização atual"}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Colar coordenadas (-23.52762, -46.73178) ou link do Google Maps"
                    value={branchMapsPasteInput}
                    onChange={(e) => setBranchMapsPasteInput(e.target.value)}
                    className="min-w-[200px] flex-1 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs text-[#3E2723]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyBranchMapsInput}
                    className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                  >
                    Preencher
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                      Latitude
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="-23.52762"
                      value={branchLatitude}
                      onChange={(e) =>
                        setBranchLatitude(normalizeCoordinateText(e.target.value))
                      }
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                      Longitude
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="-46.73178"
                      value={branchLongitude}
                      onChange={(e) =>
                        setBranchLongitude(
                          normalizeCoordinateText(e.target.value)
                        )
                      }
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                      Raio Portaria (m)
                    </label>
                    <input
                      type="number"
                      min="50"
                      max="2000"
                      required
                      value={branchGeofenceRadiusMeters}
                      onChange={(e) =>
                        setBranchGeofenceRadiusMeters(e.target.value)
                      }
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                      Tolerância Atraso (min)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      required
                      value={branchLateFeeToleranceMinutes}
                      onChange={(e) =>
                        setBranchLateFeeToleranceMinutes(e.target.value)
                      }
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                    />
                  </div>
                </div>

                {parseCoordinateInput(branchLatitude) !== null &&
                parseCoordinateInput(branchLongitude) !== null ? (
                  <div className="flex justify-end">
                    <a
                      href={`https://www.google.com/maps?q=${encodeURIComponent(
                        `${parseCoordinateInput(branchLatitude)},${parseCoordinateInput(branchLongitude)}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C4A21] underline hover:text-[#5D3718]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Conferir ponto no Google Maps
                    </a>
                  </div>
                ) : null}
              </div>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setBranchModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723] hover:bg-[#FAF6F0]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Salvar Filial"}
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
