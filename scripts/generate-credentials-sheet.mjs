import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";

const OUTPUT_DIR = path.resolve(process.cwd(), "public/downloads");
const XLSX_PATH = path.join(OUTPUT_DIR, "acessos-happydog-homolog.xlsx");
const CSV_PATH = path.join(OUTPUT_DIR, "acessos-happydog-homolog.csv");
const LOGIN_URL = "https://petflow-main.vercel.app/login/happydog-homolog";

const STAFF_ROWS = [
  {
    perfil: "Sócia / Admin (TENANT_ADMIN)",
    nome: "Dany",
    unidade: "HappyDog (Paulo Franco) + Camândulas",
    email: "dany@happydog-homolog.com.br",
    senha: "Happy@2026",
    url: LOGIN_URL,
    testar:
      "Painel completo, Portaria, Pedidos (Banho/Hotel), Mensagens, Check-in/Check-out, Financeiro, Livro-Caixa e RH.",
  },
  {
    perfil: "Sócia / Admin (TENANT_ADMIN)",
    nome: "Teila",
    unidade: "HappyDoguinhos (Camândulas) + Paulo Franco",
    email: "teila@happydog-homolog.com.br",
    senha: "Happy@2026",
    url: LOGIN_URL,
    testar:
      "Alternância entre as 2 filiais, presença de Camândulas (Fred, Luna no Hotel, Nina e Bob), contratos e financeiro.",
  },
  {
    perfil: "Sócia / Veterinária (TENANT_ADMIN + VET)",
    nome: "Dra. Camila",
    unidade: "Paulo Franco + Camândulas",
    email: "camila.vet@happydog-homolog.com.br",
    senha: "Happy@2026",
    url: LOGIN_URL,
    testar:
      "Prontuário de medicações (dose do Thor — Apoquel 16mg), carteirinha de vacinas e aprovação de relatórios de adaptação.",
  },
  {
    perfil: "Coordenador / Administrativo (STAFF / ADMINISTRATIVE)",
    nome: "Fernanda (Coordenadora)",
    unidade: "Paulo Franco + Camândulas",
    email: "coordenador@happydog-homolog.com.br",
    senha: "Happy@2026",
    url: LOGIN_URL,
    testar:
      "DESTAQUE COORDENADOR (Administrativo): Gerencia cadastros de Tutores/Cães, Presença, Check-in/Check-out, Pedidos, Contratos, Loja/PDV e Mensagens — bloqueado para Financeiro, RH/Folha e Equipe.",
  },
  {
    perfil: "Monitor de Pátio (STAFF / MONITOR)",
    nome: "Lucas (Monitor)",
    unidade: "Paulo Franco + Camândulas",
    email: "monitor@happydog-homolog.com.br",
    senha: "Happy@2026",
    url: LOGIN_URL,
    testar:
      "Diário do Cão (refeições, fezes, comportamento), Alimentação por horário e Medicação. TRAVA CADASTRAL: não pode criar/editar cadastros de cães ou tutores e não acessa Financeiro/RH.",
  },
  {
    perfil: "Banhista (STAFF / BATHER)",
    nome: "Carla (Banho)",
    unidade: "Paulo Franco + Camândulas",
    email: "banho@happydog-homolog.com.br",
    senha: "Happy@2026",
    url: LOGIN_URL,
    testar:
      "Fila de banhos do dia (Paçoca solicitado, Maya concluído), chamada para a TV do pátio e conclusão de banho. TRAVA CADASTRAL: não pode criar/editar cadastros de cães ou tutores e não acessa Financeiro/RH.",
  },
  {
    perfil: "Modo TV do Pátio (STAFF / TV)",
    nome: "TV Pátio HappyDog",
    unidade: "Paulo Franco + Camândulas",
    email: "tv.patio@happydog-homolog.com.br",
    senha: "Happy@2026",
    url: `${LOGIN_URL} (abrir /dashboard/tv)`,
    testar:
      "Painel em tempo real com cães presentes, aviso de retirada da Pipoca & Paçoca e alertas sonoros/visuais de banho e medicação.",
  },
];

const TUTOR_ROWS = [
  {
    grupo: "Tutores 01–06 (Contrato Assinado + Demo Viva)",
    tutor: "Mariana Costa",
    caes: "Pipoca (SRD) & Paçoca (Beagle)",
    contrato: "Assinado • Seg, Qua, Sex (3x/sem)",
    lgpd: "Aceito",
    email: "tutor01@happydog-homolog.com.br",
    senha: "Tutor@2026",
    testar:
      "Pipoca com aviso de retirada ativo hoje (aniversariante do dia!), pedido de banho do Paçoca, Portaria em 1 toque ('Tutor chegou'), Pix valor exato e Diário.",
  },
  {
    grupo: "Tutores 01–06 (Contrato Assinado + Demo Viva)",
    tutor: "Rafael Almeida",
    caes: "Thor (Golden Retriever) & Maya (Border Collie)",
    contrato: "Assinado • Seg a Sex (5x/sem)",
    lgpd: "Aceito",
    email: "tutor02@happydog-homolog.com.br",
    senha: "Tutor@2026",
    testar:
      "Thor com mochila, alergia a frango e medicação Apoquel 16mg (12:30 e 18:30); Maya com banho concluído hoje.",
  },
  {
    grupo: "Tutores 01–06 (Contrato Assinado + Demo Viva)",
    tutor: "Juliana Ferreira",
    caes: "Amora (Shih-Tzu) & Bolinha (Pug)",
    contrato: "Assinado • Ter, Qui (2x/sem)",
    lgpd: "Aceito",
    email: "tutor03@happydog-homolog.com.br",
    senha: "Tutor@2026",
    testar:
      "Amora hospedada no Hotel hoje (check-in ativo, 3 refeições) e solicitação de nova reserva de Hotel.",
  },
  {
    grupo: "Tutores 01–06 (Contrato Assinado + Demo Viva)",
    tutor: "Fernanda Ribeiro",
    caes: "Mel (Lhasa Apso) & Luke (Spitz Alemão)",
    contrato: "Assinado • Seg, Ter, Qui (3x/sem)",
    lgpd: "Aceito",
    email: "tutor04@happydog-homolog.com.br",
    senha: "Tutor@2026",
    testar:
      "Desconto automático de irmãos (10% no 2º cão), contrato assinado digitalmente e histórico financeiro.",
  },
  {
    grupo: "Tutores 01–06 (Contrato Assinado + Demo Viva)",
    tutor: "Bruno Oliveira",
    caes: "Fred (Dachshund) & Luna (Yorkshire)",
    contrato: "Assinado • Seg, Qua, Sex (3x/sem) • Camândulas",
    lgpd: "Aceito",
    email: "tutor05@happydog-homolog.com.br",
    senha: "Tutor@2026",
    testar:
      "Unidade HappyDoguinhos (Camândulas): Luna hospedada no Hotel e Fred presente na creche.",
  },
  {
    grupo: "Tutores 01–06 (Contrato Assinado + Demo Viva)",
    tutor: "Camila Duarte",
    caes: "Nina (Maltês) & Bob (Bulldog Francês)",
    contrato: "Assinado • Ter a Sex (4x/sem) • Camândulas",
    lgpd: "Aceito",
    email: "tutor06@happydog-homolog.com.br",
    senha: "Tutor@2026",
    testar:
      "Unidade HappyDoguinhos (Camândulas): envio de mensagem direta para a recepção e consulta de vacinas.",
  },
  {
    grupo: "Tutores 07–09 (Sem Contrato — Demo Adaptação)",
    tutor: "Gustavo Martins",
    caes: "Max (Labrador) & Cacau (Cocker Spaniel)",
    contrato: "Sem contrato ([]) • Paulo Franco",
    lgpd: "Aceito",
    email: "tutor07@happydog-homolog.com.br",
    senha: "Tutor@2026",
    testar:
      "Fluxo de Adaptação sem contrato fixo e posterior geração/assinatura digital de Contrato no portal.",
  },
  {
    grupo: "Tutores 07–09 (Sem Contrato — Demo Adaptação)",
    tutor: "Patrícia Nogueira",
    caes: "Zoe (Jack Russell) & Simba (Australian Shepherd)",
    contrato: "Sem contrato ([]) • Paulo Franco",
    lgpd: "Aceito",
    email: "tutor08@happydog-homolog.com.br",
    senha: "Tutor@2026",
    testar:
      "Avaliação de adaptação pela equipe/veterinária e liberação do relatório para o tutor.",
  },
  {
    grupo: "Tutores 07–09 (Sem Contrato — Demo Adaptação)",
    tutor: "Eduardo Teixeira",
    caes: "Lola (Poodle Toy) & Toby (Bichon Frisé)",
    contrato: "Sem contrato ([]) • Camândulas",
    lgpd: "Aceito",
    email: "tutor09@happydog-homolog.com.br",
    senha: "Tutor@2026",
    testar:
      "Demo de adaptação e contratação inicial na unidade HappyDoguinhos (Camândulas).",
  },
  {
    grupo: "Tutor 10 (Termo LGPD Pendente)",
    tutor: "Larissa Mendes",
    caes: "Bela (Cavalier) & Chico (Schnauzer Mini)",
    contrato: "Sem contrato ([]) • Camândulas",
    lgpd: "Pendente (Modal LGPD)",
    email: "tutor10@happydog-homolog.com.br",
    senha: "Tutor@2026",
    testar:
      "Ao fazer login, exibe o modal obrigatório de aceite dos Termos de Uso e Política de Privacidade (LGPD) com registro de IP.",
  },
];

const SCRIPT_STEPS = [
  {
    passo: "1",
    tempo: "00:00 – 01:45",
    perfil: "Tutor 01 (Mariana Costa) + TV (tv.patio@)",
    acao: "Portaria em 1 toque + botão 'Tutor chegou'",
    detalhe:
      "No Portal do Tutor (/tutor), clique em avisar chegada / 'Tutor chegou' em 1 toque (sem GPS). Veja o alerta instantâneo na TV do Pátio (/dashboard/tv) junto com o aviso de aniversário da Pipoca.",
  },
  {
    passo: "2",
    tempo: "01:45 – 03:30",
    perfil: "Admin (dany@) ou Coordenador (coordenador@)",
    acao: "Hotel 24h + Contrato automático",
    detalhe:
      "Em /dashboard/pedidos?tab=hotel, veja a reserva do Bolinha (16/12 12:30 → 17/12 12:30 = 1 diária de 24h, R$ 140,00) ou crie '+ Nova Reserva de Hotel' e gere o Contrato de Hotel automático em /dashboard/contratos.",
  },
  {
    passo: "3",
    tempo: "03:30 – 05:00",
    perfil: "Admin (dany@) + Tutor 04 (tutor04@)",
    acao: "Falta justificável → Reposição pelo Tutor",
    detalhe:
      "Em /dashboard/presenca, registre uma falta justificável concedendo crédito de reposição. Em /dashboard/pedidos?tab=reposicoes, aprove a solicitação pendente da Mel feita pelo tutor.",
  },
  {
    passo: "4",
    tempo: "05:00 – 06:30",
    perfil: "Admin (dany@) + Banhista (banho@) + Monitor (monitor@)",
    acao: "Banho agendado pela equipe + Diário & Medicação",
    detalhe:
      "Em /dashboard/pedidos?tab=banhos, use '+ Agendar Banho' pela equipe; em /dashboard/banhos, chame o cão na TV. Em /dashboard/diario, /alimentacao e /medicacao, confira a dose do Thor (Apoquel 16mg).",
  },
  {
    passo: "5",
    tempo: "06:30 – 08:30",
    perfil: "Admin (dany@) + Tutor 01 (tutor01@)",
    acao: "Financeiro com 'Detalhar despesas', Validação prévia, Pix exato e Fechamento antecipado",
    detalhe:
      "Em /dashboard/financeiro, clique em 'Validar antes de gerar', expanda 'Detalhar despesas' e veja o Livro-Caixa. No /tutor (aba Financeiro), teste 'Detalhar despesas', 'Pagar via Pix' (valor exato) e 'Pedir Fechamento Antecipado'.",
  },
  {
    passo: "6",
    tempo: "08:30 – 10:00",
    perfil: "Admin (dany@ ou camila.vet@)",
    acao: "Painel de Inteligência + Aniversariantes + nescAU com IA",
    detalhe:
      "Em /dashboard/inteligencia, explore gráficos financeiros, picos de entrada/saída, radar de feriados (Natal/Ano Novo) e Aniversariantes do Mês ('Enviar Parabéns' / WhatsApp). Abra o widget da nescAU e faça uma pergunta.",
  },
  {
    passo: "Extra",
    tempo: "Opcional",
    perfil: "Coordenador (coordenador@) + Tutor 10 (tutor10@)",
    acao: "Validar travas de perfil e aceite LGPD",
    detalhe:
      "Entre com coordenador@ para confirmar o acesso completo a tutores/cães/pedidos sem Financeiro/RH; entre com tutor10@ para ver o modal obrigatório de aceite LGPD.",
  },
];

function styleWorksheet(sheet, colWidths) {
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: colWidths.length },
  };

  const headerRow = sheet.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF7C4A21" },
    };
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: "FF5D3516" } },
      bottom: { style: "thin", color: { argb: "FF5D3516" } },
      left: { style: "thin", color: { argb: "FF5D3516" } },
      right: { style: "thin", color: { argb: "FF5D3516" } },
    };
  });

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const isEven = rowNumber % 2 === 0;
    row.height = 36;
    row.eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: isEven ? "FFFAF6F0" : "FFFFFFFF" },
      };
      cell.font = {
        name: "Calibri",
        size: 10.5,
        color: { argb: "FF3E2723" },
      };
      cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: "FFE6D9C8" } },
        bottom: { style: "thin", color: { argb: "FFE6D9C8" } },
        left: { style: "thin", color: { argb: "FFE6D9C8" } },
        right: { style: "thin", color: { argb: "FFE6D9C8" } },
      };
    });
  });

  colWidths.forEach((width, idx) => {
    sheet.getColumn(idx + 1).width = width;
  });
}

function escapeCsvCell(value) {
  const str = String(value ?? "").replace(/\r?\n/g, " ");
  if (str.includes(";") || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PetFlow";
  workbook.created = new Date();

  // Aba 1: Admins e Equipe
  const staffSheet = workbook.addWorksheet("Admins e Equipe");
  staffSheet.addRow([
    "Perfil / Função",
    "Nome",
    "Unidade Principal",
    "E-mail",
    "Senha",
    "URL de Acesso",
    "O que testar neste perfil",
  ]);
  for (const row of STAFF_ROWS) {
    staffSheet.addRow([
      row.perfil,
      row.nome,
      row.unidade,
      row.email,
      row.senha,
      row.url,
      row.testar,
    ]);
  }
  styleWorksheet(staffSheet, [30, 20, 34, 34, 14, 46, 54]);

  // Aba 2: Tutores e Cães
  const tutorSheet = workbook.addWorksheet("Tutores e Cães");
  tutorSheet.addRow([
    "Grupo de Teste",
    "Tutor",
    "Cães & Raças",
    "Contrato / Dias Fixos",
    "Status LGPD",
    "E-mail",
    "Senha",
    "O que testar",
  ]);
  for (const row of TUTOR_ROWS) {
    tutorSheet.addRow([
      row.grupo,
      row.tutor,
      row.caes,
      row.contrato,
      row.lgpd,
      row.email,
      row.senha,
      row.testar,
    ]);
  }
  styleWorksheet(tutorSheet, [36, 20, 34, 34, 22, 34, 14, 54]);

  // Aba 3: Roteiro de Teste 10 min
  const scriptSheet = workbook.addWorksheet("Roteiro de Teste 10 min");
  scriptSheet.addRow([
    "Passo",
    "Tempo Sugerido",
    "Perfil Utilizado",
    "O que fazer",
    "Resultado esperado no PetFlow",
  ]);
  for (const row of SCRIPT_STEPS) {
    scriptSheet.addRow([
      row.passo,
      row.tempo,
      row.perfil,
      row.acao,
      row.detalhe,
    ]);
  }
  styleWorksheet(scriptSheet, [10, 16, 30, 38, 68]);

  await workbook.xlsx.writeFile(XLSX_PATH);

  // CSV com UTF-8 BOM e separador ';'
  const csvLines = [
    [
      "Categoria",
      "Perfil / Grupo",
      "Nome / Tutor",
      "Unidade / Cães",
      "Contrato / LGPD",
      "E-mail",
      "Senha",
      "URL de Acesso",
      "O que testar",
    ]
      .map(escapeCsvCell)
      .join(";"),
    ...STAFF_ROWS.map((r) =>
      [
        "Equipe",
        r.perfil,
        r.nome,
        r.unidade,
        "Ativo",
        r.email,
        r.senha,
        r.url,
        r.testar,
      ]
        .map(escapeCsvCell)
        .join(";")
    ),
    ...TUTOR_ROWS.map((r) =>
      [
        "Tutor",
        r.grupo,
        r.tutor,
        r.caes,
        `${r.contrato} | LGPD: ${r.lgpd}`,
        r.email,
        r.senha,
        LOGIN_URL,
        r.testar,
      ]
        .map(escapeCsvCell)
        .join(";")
    ),
  ];

  fs.writeFileSync(CSV_PATH, `\uFEFF${csvLines.join("\r\n")}`, "utf8");

  console.log("Arquivos gerados com sucesso:");
  console.log(" -", XLSX_PATH);
  console.log(" -", CSV_PATH);
}

main().catch((err) => {
  console.error("Erro ao gerar planilhas:", err);
  process.exit(1);
});
