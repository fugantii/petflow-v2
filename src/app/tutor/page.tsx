import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  BookOpenText,
  CalendarDays,
  Dog as DogIcon,
  LogOut,
  PawPrint,
  ShieldAlert,
  ShieldCheck,
  Syringe,
  Utensils,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth-actions";
import {
  TutorStaysSection,
  type TutorHotelStayItem,
} from "@/components/tutor/tutor-stays-section";
import { requireAuthContext } from "@/lib/auth-context";
import {
  DOG_SIZE_LABELS,
  MEAL_STATUS_LABELS,
  STOOL_STATUS_LABELS,
  WEEKDAY_OPTIONS,
} from "@/lib/constants";
import { getSaoPauloTodayDateString } from "@/lib/date";
import { getEffectiveMealStatusForToday } from "@/lib/diary-helpers";
import { formatDisplayGreetingName } from "@/lib/format";
import { prisma } from "@/lib/prisma";

export default async function TutorPortalPage() {
  const ctx = await requireAuthContext();

  const canAccessTutorPortal =
    ctx.role === "TUTOR" || ctx.isAlsoTutor || (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!canAccessTutorPortal || !ctx.tenantId) {
    redirect(ctx.isSuperAdmin ? "/super-admin" : "/dashboard");
  }

  const isInternalAlsoTutor = ctx.role !== "TUTOR";
  const greetingName = formatDisplayGreetingName(ctx.name);

  // Busca Tutor principal ou CoTutor vinculado ao usuário logado dentro do tenant
  const [directTutor, coTutorLinks] = await Promise.all([
    prisma.tutor.findFirst({
      where: {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
      },
      select: {
        id: true,
        name: true,
        exemptFromServiceFees: true,
        isStaffOrPartnerBenefit: true,
      },
    }),
    prisma.coTutor.findMany({
      where: {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
      },
      select: {
        tutorId: true,
        relationship: true,
        tutor: {
          select: {
            id: true,
            name: true,
            exemptFromServiceFees: true,
          },
        },
      },
    }),
  ]);

  const tutorIds = Array.from(
    new Set([
      ...(directTutor ? [directTutor.id] : []),
      ...coTutorLinks.map((c) => c.tutorId),
    ])
  );

  const dogLinks =
    tutorIds.length > 0
      ? await prisma.dogTutorLink.findMany({
          where: {
            tenantId: ctx.tenantId,
            tutorId: { in: tutorIds },
            dog: { isActive: true },
          },
          include: {
            dog: {
              include: {
                branch: { select: { name: true } },
                vaccineRecords: {
                  orderBy: { expiresAt: "desc" },
                },
              },
            },
          },
        })
      : [];

  // Deduplica cães caso o usuário seja tutor e co-tutor ao mesmo tempo
  const uniqueDogsMap = new Map<string, (typeof dogLinks)[number]["dog"]>();
  for (const link of dogLinks) {
    uniqueDogsMap.set(link.dog.id, link.dog);
  }
  const dogs = Array.from(uniqueDogsMap.values());
  const dogIds = dogs.map((d) => d.id);
  const todaySP = getSaoPauloTodayDateString();

  const [hotelStayRows, todayDiaryRows] =
    dogIds.length > 0
      ? await Promise.all([
          prisma.attendance.findMany({
            where: {
              tenantId: ctx.tenantId,
              dogId: { in: dogIds },
              modality: "HOTEL",
              status: { in: ["PRESENT", "CHECKED_OUT"] },
            },
            include: {
              dog: { select: { name: true } },
              branch: { select: { name: true } },
              _count: { select: { medicationItems: true } },
            },
            orderBy: [{ checkInAt: "desc" }, { date: "desc" }],
            take: 25,
          }),
          prisma.attendance.findMany({
            where: {
              tenantId: ctx.tenantId,
              dogId: { in: dogIds },
              OR: [
                {
                  date: todaySP,
                  status: { in: ["PRESENT", "CHECKED_OUT"] },
                },
                {
                  modality: "HOTEL",
                  status: "PRESENT",
                  date: { lt: todaySP },
                },
              ],
            },
            orderBy: [{ checkInAt: "desc" }, { id: "desc" }],
          }),
        ])
      : [[], []];

  const todayDiaryByDogId = new Map<string, (typeof todayDiaryRows)[number]>();
  for (const row of todayDiaryRows) {
    if (!todayDiaryByDogId.has(row.dogId)) {
      todayDiaryByDogId.set(row.dogId, row);
    }
  }

  const hotelStays: TutorHotelStayItem[] = hotelStayRows.map((row) => ({
    id: row.id,
    dogId: row.dogId,
    dogName: row.dog.name,
    branchName: row.branch.name,
    date: row.date,
    status: row.status,
    checkInAt: row.checkInAt ? row.checkInAt.toISOString() : null,
    checkOutAt: row.checkOutAt ? row.checkOutAt.toISOString() : null,
    belongingsCount: row.belongings.length,
    medicationCount: row._count.medicationItems,
    checkoutBelongingsConfirmed: row.checkoutBelongingsConfirmed,
    checkoutConfirmedByName: row.checkoutConfirmedByName,
    checkoutConfirmedAt: row.checkoutConfirmedAt
      ? row.checkoutConfirmedAt.toISOString()
      : null,
  }));

  const hasExemptBenefit =
    ctx.exemptFromServiceFees || Boolean(directTutor?.exemptFromServiceFees);

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3E2723]">
      <header className="border-b border-[#E6D9C8] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            {ctx.tenant?.logoUrl ? (
              <Image
                src={ctx.tenant.logoUrl}
                alt={ctx.tenant.name}
                width={120}
                height={48}
                unoptimized
                className="h-12 w-auto max-w-[120px] object-contain"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                <PawPrint className="h-5 w-5" />
              </div>
            )}
            <div>
              <h1 className="text-lg font-semibold text-[#3E2723]">
                Olá, {greetingName}
              </h1>
              <p className="text-xs text-[#6D4C41]">
                Portal do Tutor • {ctx.tenant?.name}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isInternalAlsoTutor ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19]"
              >
                <ArrowLeft className="h-4 w-4" />
                Voltar ao Painel da Creche
              </Link>
            ) : null}

            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-3.5 py-2 text-sm font-medium text-[#3E2723] hover:bg-[#FAF6F0]"
              >
                <LogOut className="h-4 w-4 text-[#7C4A21]" />
                Sair
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8">
        {hasExemptBenefit ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#E6D9C8] bg-[#FFF8E6] px-4 py-3 text-sm font-medium text-[#8A5A00]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            Benefício Sócio/Equipe ativo: seus cães possuem isenção de cobrança (Custo Zero) para Creche, Hotel e Banho.
          </div>
        ) : null}

        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-[#3E2723]">
            Meus Cães ({dogs.length})
          </h2>
        </div>

        {dogs.length === 0 ? (
          <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 text-center">
            <DogIcon className="mx-auto h-10 w-10 text-[#8D6E63]" />
            <h3 className="mt-3 text-base font-semibold text-[#3E2723]">
              Nenhum cão vinculado ainda
            </h3>
            <p className="mt-1 text-sm text-[#6D4C41]">
              {isInternalAlsoTutor
                ? "Acesse 'Cães & Vacinas' no Painel da Creche para cadastrar seus cães e vinculá-los ao seu perfil de tutor."
                : "Entre em contato com a recepção da creche para vincular seus cães ao seu perfil."}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {dogs.map((dog) => {
              const weekdayLabels = dog.fixedWeekdays
                .map(
                  (d) => WEEKDAY_OPTIONS.find((w) => w.value === d)?.short ?? String(d)
                )
                .join(", ");

              const meals = [
                dog.hasBreakfast ? "Café" : null,
                dog.hasLunch ? "Almoço" : null,
                dog.hasDinner ? "Jantar" : null,
              ].filter(Boolean);

              const todayDiary = todayDiaryByDogId.get(dog.id);
              const todayDiaryMeals = todayDiary
                ? [
                    todayDiary.breakfastEnabled
                      ? {
                          label: "Café da Manhã",
                          status: getEffectiveMealStatusForToday(
                            todayDiary,
                            "breakfast",
                            todaySP
                          ),
                        }
                      : null,
                    todayDiary.lunchEnabled
                      ? {
                          label: "Almoço",
                          status: getEffectiveMealStatusForToday(
                            todayDiary,
                            "lunch",
                            todaySP
                          ),
                        }
                      : null,
                    todayDiary.dinnerEnabled
                      ? {
                          label: "Jantar",
                          status: getEffectiveMealStatusForToday(
                            todayDiary,
                            "dinner",
                            todaySP
                          ),
                        }
                      : null,
                  ].filter(
                    (item): item is { label: string; status: string | null } =>
                      Boolean(item)
                  )
                : [];

              return (
                <div
                  key={dog.id}
                  className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
                >
                  <div className="flex items-start gap-4">
                    {dog.photoUrl ? (
                      <Image
                        src={dog.photoUrl}
                        alt={dog.name}
                        width={64}
                        height={64}
                        unoptimized
                        className="h-16 w-16 shrink-0 rounded-full border border-[#E6D9C8] object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#E6D9C8] bg-[#FAF6F0] text-[#7C4A21]">
                        <DogIcon className="h-7 w-7" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-[#3E2723]">
                          {dog.name}
                        </h3>
                        <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-xs font-medium text-[#7C4A21]">
                          {DOG_SIZE_LABELS[dog.size] ?? dog.size}
                        </span>
                      </div>
                      <p className="text-sm text-[#6D4C41]">
                        {dog.breed} • {dog.branch.name}
                      </p>
                      {weekdayLabels ? (
                        <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#6D4C41]">
                          <CalendarDays className="h-3.5 w-3.5 text-[#7C4A21]" />
                          Dias fixos: {weekdayLabels}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {dog.allergies ? (
                    <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FDF3F2] px-3 py-2 text-xs font-medium text-[#8E2A20]">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      Alergias: {dog.allergies}
                    </div>
                  ) : null}

                  <div className="mt-3 rounded-xl bg-[#FAF6F0] p-3 text-xs text-[#6D4C41]">
                    <p className="flex items-center gap-1.5 font-semibold text-[#3E2723]">
                      <Utensils className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Rotina de Refeições:{" "}
                      {meals.length > 0 ? meals.join(" • ") : "Sem refeições cadastradas"}
                    </p>
                    {dog.feedingInstructions ? (
                      <p className="mt-1">{dog.feedingInstructions}</p>
                    ) : null}
                  </div>

                  {todayDiary ? (
                    <div className="mt-3 space-y-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/70 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-semibold text-[#7C4A21]">
                          <BookOpenText className="h-3.5 w-3.5" />
                          Diário de Hoje
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#3E2723] border border-[#E6D9C8]">
                          {todayDiary.status === "PRESENT"
                            ? "Na unidade agora"
                            : "Saída registrada"}
                        </span>
                      </div>

                      {todayDiaryMeals.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {todayDiaryMeals.map((m) => (
                            <span
                              key={m.label}
                              className="rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3E2723]"
                            >
                              <strong>{m.label}:</strong>{" "}
                              {m.status
                                ? MEAL_STATUS_LABELS[m.status] ?? m.status
                                : "Aguardando registro"}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {todayDiary.stoolStatus ? (
                        <p className="text-[#3E2723]">
                          <strong>Fezes:</strong>{" "}
                          {STOOL_STATUS_LABELS[todayDiary.stoolStatus] ??
                            todayDiary.stoolStatus}
                        </p>
                      ) : null}

                      {todayDiary.behaviors.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {todayDiary.behaviors.map((b) => (
                            <span
                              key={b}
                              className="rounded-full bg-[#EFE6DA] px-2 py-0.5 text-[11px] font-medium text-[#5D3718]"
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {todayDiary.diaryNotes ? (
                        <p className="rounded-lg bg-white px-2.5 py-1.5 text-[#3E2723] border border-[#EFE6DA]">
                          {todayDiary.diaryNotes}
                        </p>
                      ) : null}

                      {todayDiary.photoOfDayUrl ? (
                        <div className="overflow-hidden rounded-lg border border-[#E6D9C8] bg-white p-1.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={todayDiary.photoOfDayUrl}
                            alt={`Foto do dia de ${dog.name}`}
                            className="mx-auto max-h-48 w-auto rounded object-contain"
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-3 border-t border-[#EFE6DA] pt-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#3E2723]">
                      <Syringe className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Carteira de Vacinas ({dog.vaccineRecords.length})
                    </p>
                    {dog.vaccineRecords.length === 0 ? (
                      <p className="text-xs text-[#8D6E63]">
                        Nenhuma vacina registrada.
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {dog.vaccineRecords.slice(0, 3).map((v) => {
                          const isExpired = v.expiresAt < new Date();
                          return (
                            <div
                              key={v.id}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="font-medium text-[#3E2723]">
                                {v.name}
                              </span>
                              <div className="flex items-center gap-2">
                                <span
                                  className={
                                    isExpired ? "text-[#8E2A20]" : "text-[#2E6B24]"
                                  }
                                >
                                  Val.: {v.expiresAt.toLocaleDateString("pt-BR")}
                                </span>
                                {v.verifiedByVet ? (
                                  <span className="rounded bg-[#E6F3EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#1E6B52]">
                                    Vet OK
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <TutorStaysSection stays={hotelStays} />
      </main>
    </div>
  );
}
