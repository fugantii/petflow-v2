import crypto from "node:crypto";
import { escapeHtml } from "@/lib/html-security";

export type LgpdProfileType = "STAFF" | "TUTOR" | "SUPER_ADMIN";

export const STAFF_TERM_VERSION = "STAFF-v1.0";
export const TUTOR_TERM_VERSION = "TUTOR-v1.0";
export const SUPER_ADMIN_TERM_VERSION = "SUPER_ADMIN-v1.0";

export interface LegalTermDocument {
  version: string;
  profileType: LgpdProfileType;
  title: string;
  html: string;
  sha256: string;
}

export interface CommercialDocInput {
  type: "PROPOSAL" | "SAAS_CONTRACT" | string;
  version?: string;
  title: string;
  recipientCompanyName: string;
  recipientCnpj?: string | null;
  recipientContactName: string;
  recipientEmail: string;
  recipientPhone?: string | null;
  planName: string;
  monthlyFee: number;
  setupFee: number;
  trialDays: number;
  billingDueDay: number;
  includedModulesJson: unknown;
  customNotes?: string | null;
  expiresAt?: Date | string | null;
}

export interface PlatformLegalSettingsInput {
  companyName?: string | null;
  legalName?: string | null;
  documentNumber?: string | null;
  address?: string | null;
  forumCity?: string | null;
  dpoEmail?: string | null;
  billingEmail?: string | null;
  defaultReadjustmentIndex?: string | null;
  incidentNoticeHours?: number | null;
}

function sha256Hex(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number.isFinite(value) ? value : 0);
}

function formatDatePtBR(value?: Date | string | null): string {
  if (!value) return "A definir";
  const dt = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dt.getTime())) return "A definir";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dt);
}

export function getTermVersionForProfile(profileType: LgpdProfileType): string {
  if (profileType === "TUTOR") return TUTOR_TERM_VERSION;
  if (profileType === "SUPER_ADMIN") return SUPER_ADMIN_TERM_VERSION;
  return STAFF_TERM_VERSION;
}

export function getLegalTermDocument(
  profileType: LgpdProfileType,
  params?: { tenantName?: string | null; dpoEmail?: string | null }
): LegalTermDocument {
  const safeTenant = escapeHtml(params?.tenantName?.trim() || "sua creche/unidade");
  const safeDpo = escapeHtml(
    params?.dpoEmail?.trim() || "a administração da unidade ou canal de privacidade PetFlow"
  );

  if (profileType === "TUTOR") {
    const title = "Termo de Uso do Portal do Tutor e Aviso de Privacidade (LGPD)";
    const html = `
      <div style="font-family:Arial,Helvetica,sans-serif;color:#3E2723;line-height:1.65;font-size:14px;">
        <p style="margin:0 0 12px 0;">
          Bem-vindo(a) ao <strong>Portal do Tutor PetFlow</strong> disponibilizado por <strong>${safeTenant}</strong>. Este documento explica de forma clara como seus dados pessoais e os dados do(s) seu(s) cão(ães) são tratados em conformidade com a Lei Geral de Proteção de Dados (<strong>LGPD — Lei nº 13.709/2018</strong>).
        </p>

        <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">1. Papéis na LGPD (Controladora e Operadora)</h3>
        <p style="margin:0 0 10px 0;">
          A creche/hotel <strong>${safeTenant}</strong> atua como <strong>Controladora</strong> dos seus dados, definindo as finalidades do atendimento. A plataforma <strong>PetFlow</strong> atua como <strong>Operadora</strong>, fornecendo a infraestrutura tecnológica segura para o gerenciamento dos serviços.
        </p>

        <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">2. Dados Tratados e Finalidades</h3>
        <ul style="margin:0 0 10px 18px;padding:0;">
          <li><strong>Identificação e contato:</strong> nome, e-mail, telefone, endereço e contatos de emergência para comunicação diária e emergências veterinárias.</li>
          <li><strong>Rotina e saúde do cão:</strong> histórico de presença, diário alimentar/comportamental, medicações, prescrições, vacinas e relatórios de adaptação.</li>
          <li><strong>Contratos e financeiro:</strong> contratos digitais, aditivos, faturas, comprovantes de pagamento e registro de créditos/reposições.</li>
          <li><strong>Autorização de retirada (co-tutores):</strong> nome, vínculo, contato e, quando informado com consentimento específico, CPF protegido (armazenado criptografado e exibido mascarado) para conferência segura na portaria.</li>
        </ul>

        <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">3. Bases Legais Transparentes</h3>
        <p style="margin:0 0 10px 0;">
          Os dados são tratados principalmente para <strong>execução do contrato de creche e hotel</strong> (Art. 7º, V da LGPD), cumprimento de <strong>obrigações legais ou regulatórias</strong> (Art. 7º, II) e <strong>segurança da conta e registros de acesso</strong> por legítimo interesse (Art. 7º, IX). Comunicações promocionais opcionais dependem do seu consentimento separado (Art. 7º, I).
        </p>

        <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">4. Compartilhamento Técnico e Suboperadores</h3>
        <p style="margin:0 0 10px 0;">
          Não vendemos nem compartilhamos seus dados com terceiros para fins comerciais externos. Os dados trafegam apenas por provedores técnicos essenciais (hospedagem em nuvem, banco de dados, envio de e-mail transacional e API de Inteligência Artificial da assistente <strong>nescAU</strong> quando habilitada pela unidade), o que pode envolver processamento em servidores internacionais sob salvaguardas contratuais e de segurança compatíveis com o Art. 33 da LGPD.
        </p>

        <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">5. Uso da Assistente Virtual nescAU</h3>
        <p style="margin:0 0 10px 0;">
          A assistente <strong>nescAU</strong> tem caráter exclusivamente informativo e educacional sobre a rotina da creche. <strong>Ela não substitui diagnóstico, consulta nem orientação médico-veterinária.</strong> Para sua segurança, evite inserir dados pessoais sensíveis (como CPF ou senhas) diretamente em mensagens livres no chat.
        </p>

        <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">6. Seus Direitos como Titular (Art. 18 da LGPD)</h3>
        <p style="margin:0 0 10px 0;">
          Você pode solicitar a confirmação do tratamento, acesso aos seus dados, correção de informações desatualizadas, revisão de consentimentos opcionais ou eliminação/anonimização quando cabível, entrando em contato diretamente com a administração de <strong>${safeTenant}</strong> ou pelo canal de privacidade (${safeDpo}).
        </p>

        <p style="margin:12px 0 0 0;font-size:12px;color:#6D4C41;">
          <strong>Aviso sobre comunicações:</strong> As notificações operacionais (entrada/saída, medicação, faturas e contratos para assinatura) continuam funcionando normalmente por execução contratual, independentemente da opção de novidades promocionais abaixo.
        </p>
      </div>
    `.trim();

    return {
      version: TUTOR_TERM_VERSION,
      profileType: "TUTOR",
      title,
      html,
      sha256: sha256Hex(html),
    };
  }

  const resolvedProfile: LgpdProfileType =
    profileType === "SUPER_ADMIN" ? "SUPER_ADMIN" : "STAFF";
  const version = getTermVersionForProfile(resolvedProfile);
  const title = "Termo de Uso, Sigilo Operacional e Aviso de Privacidade Interno (LGPD)";
  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#3E2723;line-height:1.65;font-size:14px;">
      <p style="margin:0 0 12px 0;">
        Este Termo estabelece as diretrizes de segurança da informação, sigilo e privacidade aplicáveis ao seu acesso operacional no sistema <strong>PetFlow</strong> pela unidade <strong>${safeTenant}</strong>, em conformidade com a <strong>LGPD (Lei nº 13.709/2018)</strong>.
      </p>

      <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">1. Papéis na LGPD</h3>
      <p style="margin:0 0 10px 0;">
        A creche/empresa <strong>${safeTenant}</strong> é a <strong>Controladora</strong> dos dados de tutores, co-tutores, cães e registros financeiros. O <strong>PetFlow</strong> atua como <strong>Operador</strong> da plataforma tecnológica.
      </p>

      <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">2. Dever de Sigilo e Confidencialidade</h3>
      <p style="margin:0 0 10px 0;">
        Todos os dados acessados no painel — incluindo cadastros de tutores e co-tutores, contatos, informações financeiras, contratos, ocorrências, vacinas e registros de saúde/diário dos cães — são confidenciais e devem ser utilizados exclusivamente para a prestação de serviços da creche. É proibido copiar, fotografar, exportar ou divulgar informações fora da finalidade operacional autorizada.
      </p>

      <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">3. Conta Pessoal e Senha Forte</h3>
      <p style="margin:0 0 10px 0;">
        Seu login e senha são pessoais e intransferíveis. É expressamente proibido compartilhar credenciais com colegas ou terceiros. Mantenha sua senha forte atualizada e bloqueie a tela ao se ausentar do posto de trabalho.
      </p>

      <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">4. Acesso Mínimo Necessário (RBAC) e Proteção de CPF</h3>
      <p style="margin:0 0 10px 0;">
        O sistema limita suas ações ao seu perfil operacional. Quando seu perfil autorizar a visualização ou revelação de CPF (ex.: conferência cadastral ou retirada autorizada na portaria), o uso deve restringir-se estritamente à conferência presencial/cadastral, sendo vedada a anotação paralela ou reutilização indevida.
      </p>

      <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">5. Boas Práticas com a Assistente nescAU (IA)</h3>
      <p style="margin:0 0 10px 0;">
        Ao utilizar a assistente <strong>nescAU</strong>, não cole CPF, telefone, e-mail, dados bancários ou informações sensíveis de terceiros em perguntas livres no chat. A assistente apoia a gestão e não substitui parecer veterinário ou jurídico.
      </p>

      <h3 style="margin:16px 0 6px 0;font-size:14px;color:#7C4A21;">6. Auditoria, Segurança e Canal de Dúvidas</h3>
      <p style="margin:0 0 10px 0;">
        Para proteção da operação e dos titulares, eventos críticos como logins, aceites de termos, assinaturas e acessos sensíveis podem ser registrados com data, hora e IP. Dúvidas sobre privacidade podem ser encaminhadas à administração da unidade ou pelo canal (${safeDpo}).
      </p>
    </div>
  `.trim();

  return {
    version,
    profileType: resolvedProfile,
    title,
    html,
    sha256: sha256Hex(html),
  };
}

function renderIncludedModulesHtml(rawModules: unknown): string {
  if (!rawModules || typeof rawModules !== "object") {
    return "<li>Módulos padrão do plano contratado (Creche, Hotel 24h, Contratos, Financeiro e Portal do Tutor).</li>";
  }

  const obj = rawModules as Record<string, unknown>;
  const labels: Array<[string, string]> = [
    ["daycare", "Gestão de Creche & Diário Digital"],
    ["hotel", "Hotel Pet 24h + Cálculo Automático de Hora Extra"],
    ["contracts", "Contratos & Aditivos Digitais com Aceite Eletrônico"],
    ["replacements", "Controle de Faltas & Créditos de Reposição"],
    ["finance", "Financeiro, Livro-Caixa & Pix Valor Exato"],
    ["tutorPortal", "Portal do Tutor & Co-tutores (com proteção LGPD de CPF)"],
    ["nescauBasicFaq", "nescAU — Nível Essencial (FAQ, Horários e Regras)"],
    ["nescauOperations", "nescAU — Nível Operacional (Fluxo, Picos e Aniversariantes)"],
    ["nescauFinancial", "nescAU — Nível Financeiro Executivo"],
    ["nescauProactive", "nescAU — Central Proativa de Insights"],
    ["nescauMarketRadar", "nescAU — Radar de Mercado"],
  ];

  const items: string[] = [];
  for (const [key, label] of labels) {
    if (obj[key] === true) {
      items.push(`<li>${escapeHtml(label)}</li>`);
    }
  }

  if (items.length === 0) {
    return "<li>Módulos operacionais do plano contratado conforme configuração da plataforma PetFlow.</li>";
  }
  return items.join("");
}

export function generateCommercialProposalHtml(
  doc: CommercialDocInput,
  settings: PlatformLegalSettingsInput
): { html: string; sha256: string } {
  const providerName = escapeHtml(
    settings.legalName?.trim() || settings.companyName?.trim() || "PetFlow [PREENCHER]"
  );
  const providerDoc = escapeHtml(settings.documentNumber?.trim() || "[PREENCHER CNPJ/CPF]");
  const providerAddress = escapeHtml(settings.address?.trim() || "[PREENCHER ENDEREÇO]");
  const dpoEmail = escapeHtml(
    settings.dpoEmail?.trim() || settings.billingEmail?.trim() || "[PREENCHER E-MAIL LGPD]"
  );
  const todayStr = escapeHtml(formatDatePtBR(new Date()));
  const expiresStr = escapeHtml(formatDatePtBR(doc.expiresAt));
  const modulesHtml = renderIncludedModulesHtml(doc.includedModulesJson);

  const notesBlock = doc.customNotes?.trim()
    ? `
      <div style="margin:18px 0;padding:14px;background:#FFF8EE;border:1px solid #DFD2C0;border-radius:10px;">
        <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">Observações & Condições Específicas</p>
        <p style="margin:0;font-size:13px;white-space:pre-line;">${escapeHtml(doc.customNotes.trim())}</p>
      </div>
    `
    : "";

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#3E2723;line-height:1.6;font-size:14px;">
      <div style="border-bottom:2px solid #7C4A21;padding-bottom:14px;margin-bottom:20px;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#7C4A21;">
          PROPOSTA COMERCIAL • PETFLOW SAAS
        </p>
        <h1 style="margin:6px 0 0 0;font-size:20px;color:#3E2723;">${escapeHtml(doc.title)}</h1>
        <p style="margin:6px 0 0 0;font-size:12px;color:#6D4C41;">
          Emitente: <strong>${providerName}</strong> (${providerDoc}) • ${providerAddress}<br/>
          Emissão: ${todayStr} • Validade da Proposta: <strong>${expiresStr}</strong> • Contato LGPD: ${dpoEmail}
        </p>
      </div>

      <div style="background:#FAF6F0;border:1px solid #E6D9C8;border-radius:10px;padding:14px;margin-bottom:18px;">
        <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          1. Destinatário (Creche / Hotel Pet)
        </p>
        <p style="margin:2px 0;"><strong>Empresa:</strong> ${escapeHtml(doc.recipientCompanyName)}${doc.recipientCnpj ? ` • CNPJ/CPF: ${escapeHtml(doc.recipientCnpj)}` : ""}</p>
        <p style="margin:2px 0;"><strong>Responsável:</strong> ${escapeHtml(doc.recipientContactName)}</p>
        <p style="margin:2px 0;"><strong>E-mail:</strong> ${escapeHtml(doc.recipientEmail)}${doc.recipientPhone ? ` • <strong>Telefone:</strong> ${escapeHtml(doc.recipientPhone)}` : ""}</p>
      </div>

      <div style="margin-bottom:18px;">
        <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          2. Escopo e Módulos Incluídos
        </p>
        <p style="margin:0 0 8px 0;">
          O <strong>PetFlow</strong> centraliza a operação completa da sua creche e hotel pet em nuvem com isolamento multi-tenant:
        </p>
        <ul style="margin:0 0 8px 18px;padding:0;font-size:13px;">
          ${modulesHtml}
        </ul>
      </div>

      <div style="margin-bottom:18px;">
        <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          3. Condições Comerciais
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;background:#FFFFFF;">
          <tbody>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;width:38%;color:#6D4C41;"><strong>Plano Ofertado</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;font-weight:700;">${escapeHtml(doc.planName)}</td>
            </tr>
            <tr style="background:#FAF6F0;">
              <td style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;"><strong>Mensalidade Recorrente</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;font-weight:700;font-size:15px;color:#7C4A21;">${escapeHtml(formatBRL(doc.monthlyFee))} / mês</td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;"><strong>Taxa de Implantação / Setup</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;">${doc.setupFee > 0 ? escapeHtml(formatBRL(doc.setupFee)) : "Isenta (R$ 0,00)"}</td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;"><strong>Período de Teste (Trial)</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;">${escapeHtml(String(doc.trialDays))} dias corridos</td>
            </tr>
            <tr>
              <td style="padding:10px;border:1px solid #E6D9C8;color:#6D4C41;"><strong>Vencimento & Forma de Pagamento</strong></td>
              <td style="padding:10px;border:1px solid #E6D9C8;">Todo dia ${escapeHtml(String(doc.billingDueDay))} via Pix (fatura com QR Code / Copia e Cola)</td>
            </tr>
          </tbody>
        </table>
      </div>

      ${notesBlock}

      <div style="background:#FAF6F0;border:1px solid #E6D9C8;border-radius:10px;padding:14px;margin-bottom:14px;font-size:13px;">
        <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          4. Segurança & Conformidade LGPD
        </p>
        <p style="margin:0;">
          A plataforma opera com isolamento lógico multi-tenant por unidade, criptografia AES-256-GCM para proteção de CPFs sensíveis, registros auditáveis de aceite digital e compromisso estrito de não comercializar ou cruzar dados entre creches.
        </p>
      </div>

      <p style="margin:14px 0 0 0;font-size:12px;color:#6D4C41;border-top:1px solid #E6D9C8;padding-top:10px;">
        Proposta válida até <strong>${expiresStr}</strong>. [Revisar condições comerciais finais antes da contratação]. Versão ${escapeHtml(doc.version || "1.0")}.
      </p>
    </div>
  `.trim();

  return { html, sha256: sha256Hex(html) };
}

export function generateSaasContractHtml(
  doc: CommercialDocInput,
  settings: PlatformLegalSettingsInput
): { html: string; sha256: string } {
  const providerName = escapeHtml(
    settings.legalName?.trim() || settings.companyName?.trim() || "PetFlow [PREENCHER]"
  );
  const providerDoc = escapeHtml(settings.documentNumber?.trim() || "[PREENCHER CNPJ/CPF]");
  const providerAddress = escapeHtml(settings.address?.trim() || "[PREENCHER ENDEREÇO]");
  const forumCity = escapeHtml(settings.forumCity?.trim() || "São Paulo/SP");
  const dpoEmail = escapeHtml(
    settings.dpoEmail?.trim() || settings.billingEmail?.trim() || "[PREENCHER E-MAIL LGPD]"
  );
  const readjustmentIndex = escapeHtml(settings.defaultReadjustmentIndex?.trim() || "IPCA");
  const incidentHours = escapeHtml(String(settings.incidentNoticeHours ?? 48));
  const todayStr = escapeHtml(formatDatePtBR(new Date()));
  const modulesHtml = renderIncludedModulesHtml(doc.includedModulesJson);

  const notesBlock = doc.customNotes?.trim()
    ? `
      <div style="margin:16px 0;padding:12px 14px;background:#FFF8EE;border:1px solid #DFD2C0;border-radius:10px;">
        <p style="margin:0 0 4px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">Cláusulas / Observações Adicionais</p>
        <p style="margin:0;font-size:13px;white-space:pre-line;">${escapeHtml(doc.customNotes.trim())}</p>
      </div>
    `
    : "";

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#3E2723;line-height:1.62;font-size:13.5px;">
      <div style="border-bottom:2px solid #7C4A21;padding-bottom:14px;margin-bottom:18px;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#7C4A21;">
          CONTRATO DE LICENÇA DE USO SAAS & ANEXO LGPD (DPA)
        </p>
        <h1 style="margin:6px 0 0 0;font-size:19px;color:#3E2723;">${escapeHtml(doc.title)}</h1>
        <p style="margin:4px 0 0 0;font-size:12px;color:#6D4C41;">
          Emitido em ${todayStr} • Versão ${escapeHtml(doc.version || "1.0")}
        </p>
      </div>

      <div style="background:#FAF6F0;border:1px solid #E6D9C8;border-radius:10px;padding:14px;margin-bottom:16px;">
        <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;text-transform:uppercase;color:#7C4A21;">
          1. Identificação das Partes e Objeto
        </p>
        <p style="margin:2px 0;"><strong>LICENCIANTE / OPERADORA (PetFlow):</strong> ${providerName}, inscrita sob nº ${providerDoc}, com endereço em ${providerAddress}, e-mail LGPD: ${dpoEmail}.</p>
        <p style="margin:6px 0 2px 0;"><strong>LICENCIADA / CONTROLADORA (Creche):</strong> ${escapeHtml(doc.recipientCompanyName)}${doc.recipientCnpj ? `, CNPJ/CPF ${escapeHtml(doc.recipientCnpj)}` : ""}, representada por ${escapeHtml(doc.recipientContactName)} (${escapeHtml(doc.recipientEmail)}${doc.recipientPhone ? ` • ${escapeHtml(doc.recipientPhone)}` : ""}).</p>
        <p style="margin:8px 0 0 0;">
          <strong>Objeto:</strong> Concessão de licença de uso não exclusiva, intransferível e temporária do software como serviço (SaaS) <strong>PetFlow</strong>, com suporte multi-filial conforme o plano contratado, para gestão de creche, hotel pet, contratos, financeiro e portal do tutor.
        </p>
      </div>

      <p style="margin:0 0 10px 0;">
        <strong>2. Planos, Valores, Implantação e Reajuste:</strong> Pela licença do plano <strong>${escapeHtml(doc.planName)}</strong>, a CONTRATANTE pagará a mensalidade de <strong>${escapeHtml(formatBRL(doc.monthlyFee))}</strong> com vencimento todo dia <strong>${escapeHtml(String(doc.billingDueDay))}</strong> via Pix, além de taxa de implantação de <strong>${doc.setupFee > 0 ? escapeHtml(formatBRL(doc.setupFee)) : "R$ 0,00 (isenta)"}</strong>, após eventual período de teste de <strong>${escapeHtml(String(doc.trialDays))} dias</strong>. Os valores serão reajustados anualmente pelo índice <strong>${readjustmentIndex}</strong> (ou outro índice oficial que o substitua). O atraso superior a 10 (dez) dias poderá ensejar suspensão temporária do acesso até regularização.
      </p>

      <div style="margin:12px 0;">
        <p style="margin:0 0 6px 0;"><strong>3. Módulos Contratados e Assistente Virtual nescAU:</strong> Integram este contrato os seguintes recursos:</p>
        <ul style="margin:0 0 8px 18px;padding:0;font-size:13px;">
          ${modulesHtml}
        </ul>
        <p style="margin:0;">
          Quando habilitada, a assistente <strong>nescAU</strong> utiliza modelos de Inteligência Artificial com finalidade estritamente informativa e de apoio operacional, <strong>não substituindo diagnóstico, prescrição ou orientação médico-veterinária, contábil ou jurídica</strong>.
        </p>
      </div>

      <p style="margin:0 0 10px 0;">
        <strong>4. Propriedade dos Dados, Exportação e Encerramento:</strong> Todos os dados inseridos pela CONTRATANTE pertencem exclusivamente à CONTRATANTE. Qualquer parte poderá rescindir mediante aviso prévio de 30 (trinta) dias, sem multa após o período de teste. Após o cancelamento, a CONTRATANTE terá o prazo de 30 (trinta) dias para exportar seus registros, após o qual os dados serão excluídos ou anonimizados, ressalvadas obrigações legais de guarda.
      </p>

      <p style="margin:0 0 10px 0;">
        <strong>5. Disponibilidade, Suporte e Limitação de Responsabilidade:</strong> O PetFlow envidará esforços comercialmente razoáveis para manter a plataforma disponível e segura, não garantindo disponibilidade ininterrupta de 100% em razão de manutenções programadas, falhas de terceiros ou força maior. A responsabilidade da LICENCIANTE limita-se aos danos diretos comprovados, limitada ao valor pago nos últimos 3 (três) meses de assinatura.
      </p>

      <p style="margin:0 0 10px 0;">
        <strong>6. Confidencialidade, Propriedade Intelectual e Aceite Eletrônico:</strong> O código-fonte, marcas, layout e arquitetura do PetFlow pertencem exclusivamente à LICENCIANTE. As partes reconhecem plena validade jurídica ao aceite eletrônico realizado por link exclusivo com registro de identificação, data, hora, IP e hash criptográfico SHA-256.
      </p>

      <p style="margin:0 0 16px 0;">
        <strong>7. Foro:</strong> Fica eleito o foro da comarca de <strong>${forumCity}</strong> para dirimir quaisquer controvérsias oriundas deste contrato.
      </p>

      ${notesBlock}

      <div style="border-top:2px solid #7C4A21;padding-top:14px;margin-top:18px;">
        <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#7C4A21;">
          ANEXO I — ACORDO DE TRATAMENTO DE DADOS PESSOAIS (DPA / LGPD — LEI Nº 13.709/2018)
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>A. Papéis:</strong> Nos dados operacionais da creche (tutores, co-tutores, cães, contratos e financeiro), a CONTRATANTE é a <strong>Controladora</strong> e o PetFlow atua como <strong>Operador</strong>. O PetFlow atua como Controlador apenas quanto aos dados cadastrais e de faturamento B2B da própria relação contratual com a CONTRATANTE.
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>B. Finalidade e Restrição de Uso:</strong> O Operador tratará os dados pessoais estritamente para executar os serviços contratados pela Controladora, sendo expressamente vedado comercializar, ceder ou cruzar bases de dados entre creches distintas.
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>C. Medidas Técnicas e Organizacionais:</strong> O PetFlow adota isolamento lógico por <em>tenantId</em> e <em>branchId</em>, controle de acesso baseado em funções (RBAC), cabeçalhos <code>Cache-Control: private, no-store</code> em respostas sensíveis, criptografia AES-256-GCM para CPFs sensíveis, hash seguro de senhas fortes e backups gerenciados em nuvem.
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>D. Suboperadores e Transferência Internacional:</strong> A Controladora autoriza o uso de suboperadores técnicos essenciais (infraestrutura em nuvem, banco de dados PostgreSQL/Neon, envio transacional de e-mails e provedores de IA da nescAU quando habilitados), inclusive em servidores internacionais sob cláusulas e padrões de proteção compatíveis com o Art. 33 da LGPD.
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>E. Notificação de Incidentes de Segurança:</strong> Em caso de incidente de segurança relevante envolvendo dados sob custódia da plataforma, o PetFlow compromete-se a notificar a Controladora em até <strong>${incidentHours} horas</strong> após a confirmação do incidente, fornecendo informações técnicas necessárias para apoiar o cumprimento do prazo legal perante a ANPD e os titulares.
        </p>
        <p style="margin:0 0 8px 0;">
          <strong>F. Direitos dos Titulares e Término:</strong> O Operador apoiará a Controladora no atendimento a solicitações de titulares (Art. 18 da LGPD) por meio das ferramentas do sistema e procederá à exclusão ou devolução dos dados ao término do contrato conforme Cláusula 4.
        </p>
      </div>

      <p style="margin:14px 0 0 0;font-size:11.5px;color:#6D4C41;border-top:1px solid #E6D9C8;padding-top:10px;">
        Versão ${escapeHtml(doc.version || "1.0")} — recomenda-se revisão final por assessoria jurídica antes da assinatura definitiva.
      </p>
    </div>
  `.trim();

  return { html, sha256: sha256Hex(html) };
}
