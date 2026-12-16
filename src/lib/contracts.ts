import { ContractStatus, ContractType } from "@prisma/client";
import { buildContractHtmlAndTitle } from "@/lib/contract-template";
import {
  formatDateBR,
  formatShortDateBR,
  getSaoPauloTodayDateString,
} from "@/lib/date";
import { escapeHtml, sanitizeContractHtml } from "@/lib/html-security";
import { calculateHotelStayBilling } from "@/lib/hotel-pricing";
import { sendPendingContractEmail } from "@/lib/mailer";
import {
  calculateTutorMonthlyFee,
  extractBranchPricing,
  formatCurrencyBRL,
  formatWeekdaysShort,
  roundCurrency,
} from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

function normalizeWeekdays(days: number[]): number[] {
  return Array.from(new Set(days)).sort((a, b) => a - b);
}

function formatFrequencySummary(weekdays: number[]): string {
  const normalized = normalizeWeekdays(weekdays);
  if (normalized.length === 0) {
    return "Avulso / Sem dias fixos (0x/semana)";
  }
  return `${formatWeekdaysShort(normalized)} — ${normalized.length}x/semana`;
}

async function notifyTutorPendingContract(params: {
  tenantId: string;
  branchId: string;
  tenantName: string;
  tenantSlug: string;
  tutorId: string;
  tutorName: string;
  tutorEmail: string | null;
  senderUserId: string;
  contractTitle: string;
  contractType: ContractType;
  amountLabel: string;
  directMessageText: string;
}): Promise<void> {
  // 1. Mensagem no canal direto TUTOR_DIRECT (não lida pelo tutor, lida pela equipe)
  try {
    const sender = await prisma.user.findUnique({
      where: { id: params.senderUserId },
      select: { name: true },
    });

    await prisma.message.create({
      data: {
        tenantId: params.tenantId,
        branchId: params.branchId,
        channel: "TUTOR_DIRECT",
        tutorId: params.tutorId,
        senderUserId: params.senderUserId,
        senderName: sender?.name ?? "Equipe PetFlow",
        content: params.directMessageText,
        readByStaffAt: new Date(),
        readByTutorAt: null,
      },
    });
  } catch (err) {
    console.error("Erro ao registrar mensagem TUTOR_DIRECT de contrato:", err);
  }

  // 2. E-mail não bloqueante via mailer.ts
  if (params.tutorEmail) {
    try {
      await sendPendingContractEmail({
        to: params.tutorEmail,
        recipientName: params.tutorName,
        tenantName: params.tenantName,
        tenantSlug: params.tenantSlug,
        contractTitle: params.contractTitle,
        contractType: params.contractType,
        monthlyAmountLabel: params.amountLabel,
      });
    } catch (err) {
      console.error("Erro ao enviar e-mail de contrato pendente:", err);
    }
  }
}

export interface GeneratedContractResult {
  id: string;
  type: ContractType;
  title: string;
  status: ContractStatus;
  created: boolean;
}

/**
 * Gera automaticamente Contrato Inicial (se o tutor ainda não possui nenhum INITIAL)
 * ou Aditivo de Inclusão de Novo Cão (se já possui INITIAL).
 */
export async function generateInitialOrDogAddendumContract(params: {
  tenantId: string;
  branchId: string;
  tutorId: string;
  dogId: string;
  createdByUserId: string;
}): Promise<GeneratedContractResult | null> {
  const { tenantId, branchId, tutorId, dogId, createdByUserId } = params;

  const [tenant, branch, tutor, existingInitial] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, slug: true },
    }),
    prisma.branch.findFirst({
      where: { id: branchId, tenantId },
    }),
    prisma.tutor.findFirst({
      where: { id: tutorId, tenantId },
      include: {
        dogLinks: {
          where: {
            dog: {
              tenantId,
              branchId,
              isActive: true,
            },
          },
          include: {
            dog: {
              select: {
                id: true,
                name: true,
                breed: true,
                fixedWeekdays: true,
                isActive: true,
              },
            },
          },
        },
      },
    }),
    prisma.contract.findFirst({
      where: {
        tenantId,
        branchId,
        tutorId,
        type: "INITIAL",
        status: { in: ["SIGNED", "PENDING_SIGNATURE"] },
      },
      select: { id: true },
    }),
  ]);

  if (!tenant || !branch || !tutor) return null;

  const activeDogs = tutor.dogLinks.map((l) => l.dog);
  const addedDog = activeDogs.find((d) => d.id === dogId);
  if (!addedDog || activeDogs.length === 0) return null;

  const pricing = extractBranchPricing(branch);
  const feeCalculation = calculateTutorMonthlyFee({
    dogs: activeDogs,
    pricing,
    exemptFromServiceFees: tutor.exemptFromServiceFees,
  });

  const isAddendum = Boolean(existingInitial);
  const contractType: ContractType = isAddendum ? "ADDENDUM" : "INITIAL";

  let title: string;
  let contentHtml: string;

  if (!isAddendum) {
    const built = buildContractHtmlAndTitle({
      type: "INITIAL",
      tenantName: tenant.name,
      branchName: branch.name,
      branchAddress: branch.address,
      branchPhone: branch.phone,
      tutorName: tutor.name,
      tutorEmail: tutor.email,
      tutorPhone: tutor.phone,
      tutorCpf: tutor.cpf,
      tutorAddress: tutor.address,
      pricing,
      feeCalculation,
      notes:
        addedDog.fixedWeekdays.length === 0
          ? `Matrícula inicial / período de adaptação para ${addedDog.name} (sem dias fixos definidos no momento).`
          : undefined,
    });
    title = `Contrato Inicial — Creche (${addedDog.name})`;
    contentHtml = built.contentHtml;
  } else {
    const addedItem = feeCalculation.items.find((i) => i.dogId === addedDog.id);
    const addedFreq = formatFrequencySummary(addedDog.fixedWeekdays);
    const built = buildContractHtmlAndTitle({
      type: "ADDENDUM",
      tenantName: tenant.name,
      branchName: branch.name,
      branchAddress: branch.address,
      branchPhone: branch.phone,
      tutorName: tutor.name,
      tutorEmail: tutor.email,
      tutorPhone: tutor.phone,
      tutorCpf: tutor.cpf,
      tutorAddress: tutor.address,
      pricing,
      feeCalculation,
      notes: `Inclusão do novo cão ${addedDog.name} (${addedDog.breed}) • Frequência: ${addedFreq}${addedItem && addedItem.discountPercent > 0 ? ` • Desconto de irmãos aplicado (${addedItem.discountPercent}%)` : ""}.`,
    });
    title = `Aditivo de Inclusão de Cão (${addedDog.name})`;
    contentHtml = built.contentHtml;
  }

  const created = await prisma.contract.create({
    data: {
      tenantId,
      branchId,
      tutorId: tutor.id,
      type: contractType,
      title,
      contentHtml,
      monthlyAmount: feeCalculation.totalAmount,
      status: "PENDING_SIGNATURE",
    },
  });

  const amountLabel = tutor.exemptFromServiceFees
    ? "R$ 0,00 — Benefício Sócio/Equipe"
    : formatCurrencyBRL(feeCalculation.totalAmount);

  await notifyTutorPendingContract({
    tenantId,
    branchId,
    tenantName: tenant.name,
    tenantSlug: tenant.slug,
    tutorId: tutor.id,
    tutorName: tutor.name,
    tutorEmail: tutor.email,
    senderUserId: createdByUserId,
    contractTitle: title,
    contractType,
    amountLabel,
    directMessageText: isAddendum
      ? `Olá, ${tutor.name}! Geramos o Aditivo Contratual de inclusão de ${addedDog.name} (${amountLabel}/mês). Acesse o Portal do Tutor para ler e assinar digitalmente.`
      : `Olá, ${tutor.name}! Geramos o seu Contrato Inicial de Creche para ${addedDog.name} (${amountLabel}/mês). Acesse o Portal do Tutor para ler e assinar digitalmente.`,
  });

  return {
    id: created.id,
    type: created.type,
    title: created.title,
    status: created.status,
    created: true,
  };
}

/**
 * Gera Aditivo Contratual automático quando há alteração real nos dias fixos
 * de um cão na creche (inclusão ou remoção de pelo menos um dia).
 */
export async function generateDaycareScheduleAddendum(params: {
  tenantId: string;
  branchId: string;
  tutorId: string;
  dogId: string;
  previousWeekdays: number[];
  newWeekdays: number[];
  updatedByUserId: string;
}): Promise<GeneratedContractResult | null> {
  const {
    tenantId,
    branchId,
    tutorId,
    dogId,
    previousWeekdays,
    newWeekdays,
    updatedByUserId,
  } = params;

  const prevSorted = normalizeWeekdays(previousWeekdays);
  const nextSorted = normalizeWeekdays(newWeekdays);

  const addedDays = nextSorted.filter((d) => !prevSorted.includes(d));
  const removedDays = prevSorted.filter((d) => !nextSorted.includes(d));

  if (addedDays.length === 0 && removedDays.length === 0) {
    return null;
  }

  const [tenant, branch, tutor] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, slug: true },
    }),
    prisma.branch.findFirst({
      where: { id: branchId, tenantId },
    }),
    prisma.tutor.findFirst({
      where: { id: tutorId, tenantId },
      include: {
        dogLinks: {
          where: {
            dog: {
              tenantId,
              branchId,
              isActive: true,
            },
          },
          include: {
            dog: {
              select: {
                id: true,
                name: true,
                breed: true,
                fixedWeekdays: true,
                isActive: true,
              },
            },
          },
        },
      },
    }),
  ]);

  if (!tenant || !branch || !tutor) return null;

  const activeDogs = tutor.dogLinks.map((l) => l.dog);
  const targetDog = activeDogs.find((d) => d.id === dogId);
  if (!targetDog) return null;

  const pricing = extractBranchPricing(branch);

  const prevCalculation = calculateTutorMonthlyFee({
    dogs: activeDogs.map((d) =>
      d.id === dogId ? { ...d, fixedWeekdays: prevSorted } : d
    ),
    pricing,
    exemptFromServiceFees: tutor.exemptFromServiceFees,
  });

  const newCalculation = calculateTutorMonthlyFee({
    dogs: activeDogs.map((d) =>
      d.id === dogId ? { ...d, fixedWeekdays: nextSorted } : d
    ),
    pricing,
    exemptFromServiceFees: tutor.exemptFromServiceFees,
  });

  const todayLabel = formatDateBR(getSaoPauloTodayDateString());
  const prevSummary = formatFrequencySummary(prevSorted);
  const nextSummary = formatFrequencySummary(nextSorted);
  const addedLabel =
    addedDays.length > 0 ? formatWeekdaysShort(addedDays) : "Nenhum";
  const removedLabel =
    removedDays.length > 0 ? formatWeekdaysShort(removedDays) : "Nenhum";

  const prevAmountLabel = tutor.exemptFromServiceFees
    ? "R$ 0,00 (Isento)"
    : formatCurrencyBRL(prevCalculation.totalAmount);
  const newAmountLabel = tutor.exemptFromServiceFees
    ? "R$ 0,00 — Benefício Sócio/Equipe"
    : formatCurrencyBRL(newCalculation.totalAmount);

  const consolidatedRowsHtml = newCalculation.items
    .map((item, idx) => {
      const freqText = formatFrequencySummary(item.fixedWeekdays);
      const discountInfo = newCalculation.exemptFromServiceFees
        ? "Isenção Sócio/Equipe (100%)"
        : item.discountPercent > 0
          ? `${item.discountPercent}% Desconto Irmãos (-${formatCurrencyBRL(item.discountAmount)})`
          : "Integral (1º cão)";
      const valueText = newCalculation.exemptFromServiceFees
        ? "R$ 0,00"
        : formatCurrencyBRL(item.finalAmount);

      return `
        <tr>
          <td style="padding:10px;border:1px solid #E6D9C8;">
            <strong>${idx + 1}. ${escapeHtml(item.dogName)}</strong><br/>
            <span style="font-size:12px;color:#6D4C41;">${escapeHtml(item.breed)}</span>
          </td>
          <td style="padding:10px;border:1px solid #E6D9C8;">${escapeHtml(freqText)}</td>
          <td style="padding:10px;border:1px solid #E6D9C8;">${escapeHtml(discountInfo)}</td>
          <td style="padding:10px;border:1px solid #E6D9C8;text-align:right;font-weight:700;">${escapeHtml(valueText)}</td>
        </tr>
      `;
    })
    .join("");

  const rawHtml = `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#3E2723;line-height:1.6;font-size:14px;">
      <div style="border-bottom:2px solid #7C4A21;padding-bottom:12px;margin-bottom:18px;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#7C4A21;">
          ADITIVO CONTRATUAL — ALTERAÇÃO DE DIAS NA CRECHE
        </p>
        <h2 style="margin:4px 0 0 0;font-size:18px;color:#3E2723;">
          ${escapeHtml(tenant.name)} — ${escapeHtml(branch.name)}
        </h2>
        <p style="margin:4px 0 0 0;font-size:12px;color:#6D4C41;">
          Data da alteração: ${escapeHtml(todayLabel)}
          ${branch.address ? ` • ${escapeHtml(branch.address)}` : ""}
          ${branch.phone ? ` • Tel: ${escapeHtml(branch.phone)}` : ""}
        </p>
      </div>

      <div style="background:#FAF6F0;border:1px solid #E6D9C8;border-radius:10px;padding:14px;margin-bottom:16px;">
        <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          1. Identificação das Partes
        </p>
        <p style="margin:2px 0;"><strong>Tutor(a) Responsável:</strong> ${escapeHtml(tutor.name)}</p>
        <p style="margin:2px 0;"><strong>E-mail:</strong> ${escapeHtml(tutor.email)} • <strong>Telefone:</strong> ${escapeHtml(tutor.phone)}</p>
        <p style="margin:2px 0;"><strong>Cão Alterado:</strong> ${escapeHtml(targetDog.name)} (${escapeHtml(targetDog.breed)})</p>
      </div>

      <div style="background:#FFF8EE;border:1px solid #DFD2C0;border-radius:10px;padding:14px;margin-bottom:16px;">
        <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          2. Quadro Comparativo de Alteração de Dias & Mensalidade
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;background:#FFFFFF;">
          <tbody>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;width:35%;color:#6D4C41;"><strong>Dias anteriores</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;">${escapeHtml(prevSummary)}</td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;"><strong>Novos dias</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;font-weight:700;color:#7C4A21;">${escapeHtml(nextSummary)}</td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#1B5E20;"><strong>Dias incluídos (+)</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#1B5E20;font-weight:600;">${escapeHtml(addedLabel)}</td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#8E2A20;"><strong>Dias removidos (-)</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#8E2A20;font-weight:600;">${escapeHtml(removedLabel)}</td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;"><strong>Valor mensal anterior</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;">${escapeHtml(prevAmountLabel)}</td>
            </tr>
            <tr style="background:#FAF6F0;">
              <td style="padding:10px;border:1px solid #E6D9C8;font-weight:700;color:#3E2723;">Novo valor mensal recalculado</td>
              <td style="padding:10px;border:1px solid #E6D9C8;font-weight:700;font-size:15px;color:#7C4A21;">${escapeHtml(newAmountLabel)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style="margin-bottom:16px;">
        <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          3. Resumo Consolidado dos Cães do Tutor na Unidade
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;background:#FFFFFF;">
          <thead>
            <tr style="background:#FAF6F0;color:#6D4C41;text-align:left;">
              <th style="padding:10px;border:1px solid #E6D9C8;">Cão</th>
              <th style="padding:10px;border:1px solid #E6D9C8;">Frequência</th>
              <th style="padding:10px;border:1px solid #E6D9C8;">Regra Aplicada</th>
              <th style="padding:10px;border:1px solid #E6D9C8;text-align:right;">Valor Mensal</th>
            </tr>
          </thead>
          <tbody>
            ${consolidatedRowsHtml}
          </tbody>
        </table>
      </div>

      <div style="font-size:13px;color:#3E2723;">
        <p style="margin:0;">
          <strong>4. Aceite Digital:</strong> Este aditivo atualiza os dias fixos contratados e o valor mensal a partir de ${escapeHtml(todayLabel)}, permanecendo inalteradas as demais cláusulas do contrato vigente. A confirmação eletrônica no Portal do Tutor PetFlow, com registro de data, hora e endereço IP, possui plena validade entre as partes.
        </p>
      </div>
    </div>
  `.trim();

  const title = `Aditivo de Alteração de Dias (${targetDog.name})`;
  const contentHtml = sanitizeContractHtml(rawHtml);

  const created = await prisma.contract.create({
    data: {
      tenantId,
      branchId,
      tutorId: tutor.id,
      type: "ADDENDUM",
      title,
      contentHtml,
      monthlyAmount: newCalculation.totalAmount,
      status: "PENDING_SIGNATURE",
    },
  });

  await notifyTutorPendingContract({
    tenantId,
    branchId,
    tenantName: tenant.name,
    tenantSlug: tenant.slug,
    tutorId: tutor.id,
    tutorName: tutor.name,
    tutorEmail: tutor.email,
    senderUserId: updatedByUserId,
    contractTitle: title,
    contractType: "ADDENDUM",
    amountLabel: newAmountLabel,
    directMessageText: `Olá, ${tutor.name}! Atualizamos os dias fixos de ${targetDog.name} (${nextSummary}) e geramos o Aditivo Contratual (${newAmountLabel}/mês). Acesse o Portal do Tutor para ler e assinar digitalmente.`,
  });

  return {
    id: created.id,
    type: created.type,
    title: created.title,
    status: created.status,
    created: true,
  };
}

/**
 * Gera Contrato de Hospedagem / Hotel (idempotente por hotelReservationId).
 */
export async function generateHotelContract(params: {
  tenantId: string;
  branchId: string;
  reservationId: string;
  createdByUserId: string;
}): Promise<GeneratedContractResult | null> {
  const { tenantId, branchId, reservationId, createdByUserId } = params;

  // Idempotência: se já existe contrato não cancelado para esta reserva, retorna o existente
  const existing = await prisma.contract.findFirst({
    where: {
      tenantId,
      branchId,
      hotelReservationId: reservationId,
      status: { not: "CANCELED" },
    },
    select: {
      id: true,
      type: true,
      title: true,
      status: true,
    },
  });

  if (existing) {
    return {
      ...existing,
      created: false,
    };
  }

  const reservation = await prisma.hotelReservation.findFirst({
    where: {
      id: reservationId,
      tenantId,
      branchId,
    },
    include: {
      tenant: { select: { id: true, name: true, slug: true } },
      branch: {
        select: {
          id: true,
          name: true,
          address: true,
          phone: true,
          closingTime: true,
          hotelExtraHourRate: true,
          hotelExtraHourToleranceMinutes: true,
        },
      },
      dog: { select: { id: true, name: true, breed: true } },
      tutor: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          cpf: true,
          address: true,
          exemptFromServiceFees: true,
        },
      },
    },
  });

  if (!reservation) return null;

  const isExempt = reservation.tutor.exemptFromServiceFees;
  const dailyRate = isExempt ? 0 : roundCurrency(Number(reservation.dailyRate));
  const extraHourRate = isExempt
    ? 0
    : roundCurrency(
        Number(
          reservation.extraHourRate ??
            reservation.branch.hotelExtraHourRate ??
            25
        )
      );
  const toleranceMinutes =
    reservation.branch.hotelExtraHourToleranceMinutes ?? 15;

  const billing = calculateHotelStayBilling({
    checkInDate: reservation.checkInDate,
    checkInTime: reservation.expectedCheckInTime,
    checkOutDate: reservation.checkOutDate,
    checkOutTime: reservation.expectedCheckOutTime,
    dailyRate,
    extraHourRate,
    toleranceMinutes,
  });

  const daysCount = billing.ok ? billing.days : reservation.estimatedDays;
  const extraHoursCount = billing.ok
    ? billing.extraHours
    : reservation.estimatedExtraHours;
  const daysTotal = billing.ok
    ? billing.daysTotal
    : roundCurrency(dailyRate * daysCount);
  const extraHoursTotal = billing.ok
    ? billing.extraHoursTotal
    : roundCurrency(extraHourRate * extraHoursCount);
  const totalAmount = isExempt
    ? 0
    : billing.ok
      ? billing.grandTotal
      : roundCurrency(daysTotal + extraHoursTotal);

  const checkInLabel = `${formatDateBR(reservation.checkInDate)} às ${reservation.expectedCheckInTime}`;
  const checkOutLabel = `${formatDateBR(reservation.checkOutDate)} às ${reservation.expectedCheckOutTime}`;
  const shortPeriod = `${formatShortDateBR(reservation.checkInDate)} a ${formatShortDateBR(reservation.checkOutDate)}`;
  const todayLabel = formatDateBR(getSaoPauloTodayDateString());

  const dailyRateLabel = isExempt
    ? "R$ 0,00 (Benefício Sócio/Equipe)"
    : formatCurrencyBRL(dailyRate);
  const extraHourRateLabel = isExempt
    ? "R$ 0,00 (Isento)"
    : formatCurrencyBRL(extraHourRate);
  const stayBreakdownLabel = isExempt
    ? `${daysCount} diária${daysCount === 1 ? "" : "s"} (Isento)`
    : `${daysCount} diária${daysCount === 1 ? "" : "s"} × ${formatCurrencyBRL(dailyRate)} (${formatCurrencyBRL(daysTotal)})${
        extraHoursCount > 0
          ? ` + ${extraHoursCount} hora${extraHoursCount === 1 ? "" : "s"} adicional${extraHoursCount === 1 ? "" : "is"} × ${formatCurrencyBRL(extraHourRate)} (${formatCurrencyBRL(extraHoursTotal)})`
          : ""
      }${billing.ok && billing.dailyCapApplied ? " — Teto de diária aplicado" : ""}`;
  const totalLabel = isExempt
    ? "R$ 0,00 — Benefício Sócio/Equipe"
    : formatCurrencyBRL(totalAmount);

  const notesBlock = reservation.notes?.trim()
    ? `
      <div style="margin-top:16px;padding:12px 14px;background:#FAF6F0;border:1px solid #E6D9C8;border-radius:10px;">
        <p style="margin:0 0 4px 0;font-size:12px;font-weight:700;color:#7C4A21;text-transform:uppercase;">Observações da Reserva</p>
        <p style="margin:0;font-size:13px;color:#3E2723;line-height:1.5;">${escapeHtml(reservation.notes.trim())}</p>
      </div>
    `
    : "";

  const rawHtml = `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#3E2723;line-height:1.6;font-size:14px;">
      <div style="border-bottom:2px solid #7C4A21;padding-bottom:12px;margin-bottom:18px;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#7C4A21;">
          CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE HOSPEDAGEM / HOTEL PET
        </p>
        <h2 style="margin:4px 0 0 0;font-size:18px;color:#3E2723;">
          ${escapeHtml(reservation.tenant.name)} — ${escapeHtml(reservation.branch.name)}
        </h2>
        <p style="margin:4px 0 0 0;font-size:12px;color:#6D4C41;">
          Emitido em ${escapeHtml(todayLabel)}
          ${reservation.branch.address ? ` • ${escapeHtml(reservation.branch.address)}` : ""}
          ${reservation.branch.phone ? ` • Tel: ${escapeHtml(reservation.branch.phone)}` : ""}
        </p>
      </div>

      <div style="background:#FAF6F0;border:1px solid #E6D9C8;border-radius:10px;padding:14px;margin-bottom:16px;">
        <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          1. Identificação do Contratante (Tutor Responsável)
        </p>
        <p style="margin:2px 0;"><strong>Nome:</strong> ${escapeHtml(reservation.tutor.name)}</p>
        <p style="margin:2px 0;"><strong>E-mail:</strong> ${escapeHtml(reservation.tutor.email)} • <strong>Telefone:</strong> ${escapeHtml(reservation.tutor.phone)}</p>
        ${reservation.tutor.cpf ? `<p style="margin:2px 0;"><strong>CPF:</strong> ${escapeHtml(reservation.tutor.cpf)}</p>` : ""}
        ${reservation.tutor.address ? `<p style="margin:2px 0;"><strong>Endereço:</strong> ${escapeHtml(reservation.tutor.address)}</p>` : ""}
      </div>

      <div style="margin-bottom:16px;">
        <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          2. Dados da Hospedagem & Valores
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;background:#FFFFFF;">
          <tbody>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;width:35%;color:#6D4C41;"><strong>Cão Hospedado</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;"><strong>${escapeHtml(reservation.dog.name)}</strong> (${escapeHtml(reservation.dog.breed)})</td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;"><strong>Entrada / Saída Prevista</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;">Entrada prevista: <strong>${escapeHtml(checkInLabel)}</strong> • Saída prevista: <strong>${escapeHtml(checkOutLabel)}</strong></td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;"><strong>Regra de Diária (24h)</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;">Cada diária de hospedagem corresponde ao período de 24 (vinte e quatro) horas a partir do horário de entrada.</td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;"><strong>Tarifas (Diária / Hora Extra)</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;">Diária: <strong>${escapeHtml(dailyRateLabel)}</strong> • Hora adicional: <strong>${escapeHtml(extraHourRateLabel)}/h</strong> (tolerância: ${escapeHtml(String(toleranceMinutes))} min)</td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;"><strong>Detalhamento da Estadia</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;">${escapeHtml(stayBreakdownLabel)}</td>
            </tr>
            <tr style="background:#FAF6F0;">
              <td style="padding:10px;border:1px solid #E6D9C8;font-weight:700;color:#3E2723;">Total Estimado</td>
              <td style="padding:10px;border:1px solid #E6D9C8;font-weight:700;font-size:15px;color:#7C4A21;">${escapeHtml(totalLabel)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style="font-size:13px;color:#3E2723;">
        <p style="margin:0 0 8px 0;">
          <strong>3. Ração, Pertences & Receitas no Check-in:</strong> O contratante compromete-se a entregar no ato do check-in a ração habitual porcionada para todo o período da hospedagem, bem como pertences identificados e eventuais receitas/medicações com posologia clara.
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>4. Alimentação & Medicação:</strong> A equipe da unidade administrará alimentação e medicações estritamente conforme a ficha de check-in e prescrições entregues pelo tutor, com registro de horários no sistema PetFlow.
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>5. Autorização para Atendimento Veterinário de Emergência:</strong> Caso o cão apresente intercorrência clínica durante o pernoite ou estadia, o contratante autoriza expressamente a unidade a encaminhá-lo para atendimento veterinário de emergência, com comunicação imediata ao tutor pelos contatos cadastrados.
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>6. Política de Cancelamento & Hora Adicional:</strong> Cancelamentos devem ser comunicados com antecedência à unidade. Caso a retirada ultrapasse o período de 24h por diária além da tolerância de ${escapeHtml(String(toleranceMinutes))} minutos, será cobrado o valor adicional de ${escapeHtml(extraHourRateLabel)} por hora excedente (limitado ao valor de 1 nova diária). O horário de funcionamento da portaria é até ${escapeHtml(reservation.branch.closingTime)}.
        </p>
        <p style="margin:0;">
          <strong>7. Aceite Digital:</strong> A confirmação eletrônica realizada no Portal do Tutor PetFlow, com registro de data, hora e endereço IP, possui plena validade jurídica entre as partes.
        </p>
      </div>

      ${notesBlock}
    </div>
  `.trim();

  const title = `Contrato de Hospedagem (${shortPeriod}) — ${reservation.dog.name}`;
  const contentHtml = sanitizeContractHtml(rawHtml);

  const created = await prisma.contract.create({
    data: {
      tenantId,
      branchId,
      tutorId: reservation.tutor.id,
      hotelReservationId: reservation.id,
      type: "HOTEL",
      title,
      contentHtml,
      monthlyAmount: totalAmount,
      status: "PENDING_SIGNATURE",
    },
  });

  await notifyTutorPendingContract({
    tenantId,
    branchId,
    tenantName: reservation.tenant.name,
    tenantSlug: reservation.tenant.slug,
    tutorId: reservation.tutor.id,
    tutorName: reservation.tutor.name,
    tutorEmail: reservation.tutor.email,
    senderUserId: createdByUserId,
    contractTitle: title,
    contractType: "HOTEL",
    amountLabel: totalLabel,
    directMessageText: `Olá, ${reservation.tutor.name}! A reserva de Hotel de ${reservation.dog.name} (${shortPeriod}) foi confirmada e o Contrato de Hospedagem (${totalLabel}) está disponível para assinatura digital no Portal do Tutor.`,
  });

  return {
    id: created.id,
    type: created.type,
    title: created.title,
    status: created.status,
    created: true,
  };
}
