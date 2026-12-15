import type { ContractType } from "@prisma/client";
import { formatDateBR, getSaoPauloTodayDateString } from "@/lib/date";
import {
  formatCurrencyBRL,
  type BranchPricingConfig,
  type TutorMonthlyFeeCalculation,
} from "@/lib/pricing";

function escapeHtml(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface ContractDocumentInput {
  type: ContractType;
  tenantName: string;
  branchName: string;
  branchAddress: string | null;
  branchPhone: string | null;
  tutorName: string;
  tutorEmail: string;
  tutorPhone: string;
  tutorCpf: string | null;
  tutorAddress: string | null;
  pricing: BranchPricingConfig;
  feeCalculation: TutorMonthlyFeeCalculation;
  notes?: string | null;
}

export function buildContractHtmlAndTitle(
  input: ContractDocumentInput
): { title: string; contentHtml: string } {
  const todayLabel = formatDateBR(getSaoPauloTodayDateString());
  const dogNames =
    input.feeCalculation.items.map((i) => i.dogName).join(", ") || "Cães vinculados";

  const title =
    input.type === "ADDENDUM"
      ? `Aditivo Contratual — ${input.tutorName} (${dogNames})`
      : `Contrato de Prestação de Serviços — ${input.tutorName} (${dogNames})`;

  const dogRowsHtml =
    input.feeCalculation.items.length === 0
      ? `<tr><td colspan="4" style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;">Nenhum cão ativo vinculado no momento.</td></tr>`
      : input.feeCalculation.items
          .map((item, idx) => {
            const freqText =
              item.daysPerWeek > 0
                ? `${item.daysPerWeek}x/semana (${item.weekdaysLabel})`
                : "Avulso / Sem dias fixos";
            const discountInfo = input.feeCalculation.exemptFromServiceFees
              ? "Isenção Sócio/Equipe (100%)"
              : item.discountPercent > 0
                ? `${item.discountPercent}% Desconto Irmãos (-${formatCurrencyBRL(item.discountAmount)})`
                : "Integral (1º cão)";
            const valueText = input.feeCalculation.exemptFromServiceFees
              ? "R$ 0,00 (Benefício Sócio/Equipe)"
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

  const totalLabel = input.feeCalculation.exemptFromServiceFees
    ? "R$ 0,00 — Benefício Sócio/Equipe"
    : formatCurrencyBRL(input.feeCalculation.totalAmount);

  const lateFeeRuleText =
    input.pricing.lateFeePerBlock > 0
      ? `Após o horário de fechamento (${escapeHtml(input.pricing.closingTime)}), será cobrada taxa de permanência de ${escapeHtml(formatCurrencyBRL(input.pricing.lateFeePerBlock))} por bloco de ${input.pricing.lateFeeBlockMinutes} minutos de atraso, exceto quando o tutor registrar sua chegada na portaria pelo Portal do Tutor até o horário de fechamento.`
      : `O horário de fechamento da unidade é ${escapeHtml(input.pricing.closingTime)}. O tutor compromete-se a avisar a retirada ou registrar chegada na portaria pelo Portal do Tutor dentro do horário de funcionamento.`;

  const extraNotesHtml = input.notes?.trim()
    ? `
      <div style="margin-top:16px;padding:12px 14px;background:#FAF6F0;border:1px solid #E6D9C8;border-radius:10px;">
        <p style="margin:0 0 4px 0;font-size:12px;font-weight:700;color:#7C4A21;text-transform:uppercase;">Observações Específicas</p>
        <p style="margin:0;font-size:13px;color:#3E2723;line-height:1.5;">${escapeHtml(input.notes.trim())}</p>
      </div>
    `
    : "";

  const contentHtml = `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#3E2723;line-height:1.6;font-size:14px;">
      <div style="border-bottom:2px solid #7C4A21;padding-bottom:12px;margin-bottom:18px;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#7C4A21;">
          ${input.type === "ADDENDUM" ? "ADITIVO CONTRATUAL DE PLANO DE CRECHE" : "CONTRATO DE PRESTAÇÃO DE SERVIÇOS — CRECHE CANINA"}
        </p>
        <h2 style="margin:4px 0 0 0;font-size:18px;color:#3E2723;">
          ${escapeHtml(input.tenantName)} — ${escapeHtml(input.branchName)}
        </h2>
        <p style="margin:4px 0 0 0;font-size:12px;color:#6D4C41;">
          Emitido em ${escapeHtml(todayLabel)}
          ${input.branchAddress ? ` • ${escapeHtml(input.branchAddress)}` : ""}
          ${input.branchPhone ? ` • Tel: ${escapeHtml(input.branchPhone)}` : ""}
        </p>
      </div>

      <div style="background:#FAF6F0;border:1px solid #E6D9C8;border-radius:10px;padding:14px;margin-bottom:16px;">
        <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          1. Identificação do Contratante (Tutor Responsável)
        </p>
        <p style="margin:2px 0;"><strong>Nome:</strong> ${escapeHtml(input.tutorName)}</p>
        <p style="margin:2px 0;"><strong>E-mail:</strong> ${escapeHtml(input.tutorEmail)} • <strong>Telefone:</strong> ${escapeHtml(input.tutorPhone)}</p>
        ${input.tutorCpf ? `<p style="margin:2px 0;"><strong>CPF:</strong> ${escapeHtml(input.tutorCpf)}</p>` : ""}
        ${input.tutorAddress ? `<p style="margin:2px 0;"><strong>Endereço:</strong> ${escapeHtml(input.tutorAddress)}</p>` : ""}
      </div>

      <div style="margin-bottom:16px;">
        <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          2. Quadro de Cães, Frequência Semanal & Mensalidade (Folha Única)
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;background:#FFFFFF;">
          <thead>
            <tr style="background:#FAF6F0;color:#6D4C41;text-align:left;">
              <th style="padding:10px;border:1px solid #E6D9C8;">Cão</th>
              <th style="padding:10px;border:1px solid #E6D9C8;">Dias Fixos</th>
              <th style="padding:10px;border:1px solid #E6D9C8;">Regra Aplicada</th>
              <th style="padding:10px;border:1px solid #E6D9C8;text-align:right;">Valor Mensal</th>
            </tr>
          </thead>
          <tbody>
            ${dogRowsHtml}
          </tbody>
          <tfoot>
            <tr style="background:#FAF6F0;">
              <td colspan="3" style="padding:10px;border:1px solid #E6D9C8;font-weight:700;color:#3E2723;">
                Valor Mensal Consolidado
              </td>
              <td style="padding:10px;border:1px solid #E6D9C8;text-align:right;font-weight:700;font-size:15px;color:#7C4A21;">
                ${escapeHtml(totalLabel)}
              </td>
            </tr>
          </tfoot>
        </table>
        <p style="margin:8px 0 0 0;font-size:12px;color:#6D4C41;">
          Valores adicionais de referência na unidade: Dia Extra ${escapeHtml(formatCurrencyBRL(input.pricing.extraDayPrice))} • Diária Padrão de Hotel ${escapeHtml(formatCurrencyBRL(input.pricing.defaultHotelDailyRate))}.
        </p>
      </div>

      <div style="space-y:10px;font-size:13px;color:#3E2723;">
        <p style="margin:0 0 8px 0;">
          <strong>3. Cláusula de Faltas e Reposição:</strong> Eventuais faltas nos dias fixos contratados geram crédito de reposição <strong>válido exclusivamente dentro do mesmo mês calendário</strong>, mediante agendamento prévio junto à unidade e disponibilidade de vagas. Créditos não utilizados não são cumulativos para meses subsequentes nem convertidos em abatimento financeiro.
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>4. Horário de Funcionamento, Portaria & Taxa de Permanência:</strong> ${lateFeeRuleText}
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>5. Saúde, Vacinação & Adaptação:</strong> O contratante declara manter em dia as vacinas obrigatórias (V8/V10, Antirrábica e demais exigidas pela unidade), vermifugação e controle antipulgas, autorizando atendimento veterinário emergencial quando necessário mediante comunicação prévia.
        </p>
        <p style="margin:0;">
          <strong>6. Aceite Digital:</strong> A confirmação eletrônica realizada no Portal do Tutor PetFlow, mediante marcação de ciência e aceite com registro de data, hora e endereço IP, possui plena validade entre as partes.
          ${input.type === "ADDENDUM" ? " Este aditivo atualiza e substitui o quadro de frequência e valores do contrato anterior a partir da presente data." : ""}
        </p>
      </div>

      ${extraNotesHtml}
    </div>
  `.trim();

  return { title, contentHtml };
}
