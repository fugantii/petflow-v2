export interface PresentationSlide {
  id: number;
  tag: string;
  title: string;
  subtitle: string;
  imageSrc?: string;
  imageAlt?: string;
  highlights: string[];
  audioSrc: string;
}

export const SLIDES: PresentationSlide[] = [
  {
    id: 1,
    tag: "PetFlow • Apresentação Oficial",
    title: "Mais tempo cuidando dos cães, menos tempo em planilhas",
    subtitle:
      "Plataforma completa pensada para HappyDog (Paulo Franco) e HappyDoguinhos (Camândulas), conectando tutores, pátio, banho e gestão financeira em um único lugar.",
    highlights: [
      "Duas unidades conectadas com isolamento e visão gerencial unificada",
      "Experiência acolhedora no tema Sépia, leve em qualquer celular, tablet ou TV",
      "Assistente virtual nescAU integrada para apoiar tutores e equipe",
    ],
    audioSrc: "/audio/apresentacao/slide-1.mp3",
  },
  {
    id: 2,
    tag: "Slide 2 de 5 • Experiência do Tutor",
    title: "Portal do Tutor transparente, prático e seguro pela LGPD",
    subtitle:
      "Tudo o que a família precisa acompanhar no dia a dia sem mensagens perdidas no WhatsApp.",
    imageSrc: "/images/demo-tour/perfil-tutor-mobile.jpg",
    imageAlt: "Portal do Tutor PetFlow no celular",
    highlights: [
      "Portaria Expressa com GPS pontual e transparência LGPD (zero rastreamento de trajeto)",
      "Diário limpo com refeições, humor, fezes, foto do dia e histórico de hotel",
      "Contratos e aditivos assinados digitalmente com registro de data e IP",
      "Fichas de hotel imprimíveis, gestão de co-tutores e suporte da nescAU",
    ],
    audioSrc: "/audio/apresentacao/slide-2.mp3",
  },
  {
    id: 3,
    tag: "Slide 3 de 5 • Pátio, Banho e Prontuário",
    title: "Operação de pátio sincronizada com a TV e segurança clínica",
    subtitle:
      "Cada medicação, refeição e banho com rastreabilidade clara para monitores, banhistas e veterinária.",
    imageSrc: "/images/demo-tour/perfil-tv.jpg",
    imageAlt: "Modo TV no Pátio PetFlow",
    highlights: [
      "Modo TV no pátio com alerta visual e sonoro de retirada e chamada do banho em tempo real",
      "Fluxo sincronizado Banho ↔ TV ↔ OK para saber exatamente quem está no banho ou pronto",
      "Check-in estruturado com Remédio 1 e 2, anexo de receita médica e conferência obrigatória no check-out",
      "Abas dedicadas de Alimentação e Medicação com alertas de atraso para a equipe e gerência",
    ],
    audioSrc: "/audio/apresentacao/slide-3.mp3",
  },
  {
    id: 4,
    tag: "Slide 4 de 5 • Gestão, Financeiro e Livro-Caixa",
    title: "Controle financeiro justo, contabilidade organizada e RH integrado",
    subtitle:
      "Fechamento mensal sem dor de cabeça, com regras claras e proteção total dos dados.",
    imageSrc: "/images/demo-tour/func-livro-caixa.jpg",
    imageAlt: "Financeiro e Livro-Caixa Contábil no PetFlow",
    highlights: [
      "Mensalidades automáticas por frequência semanal com desconto automático para irmãos",
      "Regra justa de taxa de atraso por blocos após o horário de fechamento da filial",
      "PDV / Loja integrada ao extrato do tutor e Livro-Caixa contábil com exportação CSV e PDF",
      "Gestão de RH, holerites individuais e isolamento multi-tenant em conformidade com a LGPD",
    ],
    audioSrc: "/audio/apresentacao/slide-4.mp3",
  },
  {
    id: 5,
    tag: "Slide 5 de 5 • Implantação Simples",
    title: "Implantação rápida com os aparelhos que você já tem",
    subtitle:
      "Sem servidor local e sem instalação complicada: acesse do navegador e comece com migração assistida.",
    highlights: [
      "Funciona em celulares, tablets e TVs comuns usando apenas um Fire TV ou Mi TV Stick",
      "Migração assistida das planilhas atuais de tutores, cães, vacinas e mensalidades",
      "Ambiente HappyDog Homolog pronto agora para testes com dados das duas unidades",
    ],
    audioSrc: "/audio/apresentacao/slide-5.mp3",
  },
];

export type AccessCategoryId =
  | "admins"
  | "equipe"
  | "tutores-contrato"
  | "tutores-adaptacao";

export interface AccessAccountItem {
  id: string;
  category: AccessCategoryId;
  name: string;
  roleOrDogs: string;
  branch: string;
  email: string;
  password: string;
  testTag: string;
}

export const ACCESS_CATEGORIES: {
  id: AccessCategoryId;
  label: string;
  count: number;
}[] = [
  { id: "admins", label: "Sócias & Admins (3)", count: 3 },
  { id: "equipe", label: "Equipe Operacional & Admin (4)", count: 4 },
  {
    id: "tutores-contrato",
    label: "Tutores Contrato & Demo Viva (6)",
    count: 6,
  },
  {
    id: "tutores-adaptacao",
    label: "Tutores Adaptação & LGPD (4)",
    count: 4,
  },
];

export const ACCESS_ACCOUNTS: AccessAccountItem[] = [
  // Sócias & Admins (3)
  {
    id: "dany",
    category: "admins",
    name: "Dany",
    roleOrDogs: "Sócia / Admin (TENANT_ADMIN)",
    branch: "Paulo Franco + Camândulas",
    email: "dany@happydog-homolog.com.br",
    password: "Happy@2026",
    testTag: "Painel completo, Pedidos, Mensagens, Check-in/out e Livro-Caixa",
  },
  {
    id: "teila",
    category: "admins",
    name: "Teila",
    roleOrDogs: "Sócia / Admin (TENANT_ADMIN)",
    branch: "Camândulas + Paulo Franco",
    email: "teila@happydog-homolog.com.br",
    password: "Happy@2026",
    testTag: "Alternância de filiais, Luna no Hotel e gestão de Camândulas",
  },
  {
    id: "camila",
    category: "admins",
    name: "Dra. Camila",
    roleOrDogs: "Sócia / Veterinária (ADMIN + VET)",
    branch: "Paulo Franco + Camândulas",
    email: "camila.vet@happydog-homolog.com.br",
    password: "Happy@2026",
    testTag: "Medicação do Thor, vacinas e aprovação de adaptação",
  },

  // Equipe Operacional & Administrativo (4)
  {
    id: "coordenador",
    category: "equipe",
    name: "Fernanda (Coordenadora)",
    roleOrDogs: "Administrativo (ADMINISTRATIVE)",
    branch: "Paulo Franco + Camândulas",
    email: "coordenador@happydog-homolog.com.br",
    password: "Happy@2026",
    testTag:
      "Cadastra tutores e cães, opera Check-in, Pedidos e Contratos (sem Financeiro/RH)",
  },
  {
    id: "monitor",
    category: "equipe",
    name: "Lucas (Monitor)",
    roleOrDogs: "Monitor de Pátio (MONITOR)",
    branch: "Paulo Franco + Camândulas",
    email: "monitor@happydog-homolog.com.br",
    password: "Happy@2026",
    testTag:
      "Diário do Cão, Alimentação e Medicação (não altera cadastros de tutores/cães)",
  },
  {
    id: "banho",
    category: "equipe",
    name: "Carla (Banho)",
    roleOrDogs: "Banhista (BATHER)",
    branch: "Paulo Franco + Camândulas",
    email: "banho@happydog-homolog.com.br",
    password: "Happy@2026",
    testTag:
      "Fila de banhos (Paçoca pendente) e chamada na TV (não altera cadastros)",
  },
  {
    id: "tv",
    category: "equipe",
    name: "TV Pátio HappyDog",
    roleOrDogs: "Modo TV do Pátio (/dashboard/tv)",
    branch: "Paulo Franco + Camândulas",
    email: "tv.patio@happydog-homolog.com.br",
    password: "Happy@2026",
    testTag: "Painel ao vivo com aviso de retirada da Pipoca & Paçoca",
  },

  // Tutores Contrato & Demo Viva (6)
  {
    id: "tutor01",
    category: "tutores-contrato",
    name: "Mariana Costa",
    roleOrDogs: "Pipoca (SRD) & Paçoca (Beagle) • 3x/sem",
    branch: "Paulo Franco",
    email: "tutor01@happydog-homolog.com.br",
    password: "Tutor@2026",
    testTag: "Pipoca com aviso de retirada + pedido de banho do Paçoca",
  },
  {
    id: "tutor02",
    category: "tutores-contrato",
    name: "Rafael Almeida",
    roleOrDogs: "Thor (Golden) & Maya (Border Collie) • 5x/sem",
    branch: "Paulo Franco",
    email: "tutor02@happydog-homolog.com.br",
    password: "Tutor@2026",
    testTag: "Thor com mochila, alergia a frango e remédio Apoquel 16mg",
  },
  {
    id: "tutor03",
    category: "tutores-contrato",
    name: "Juliana Ferreira",
    roleOrDogs: "Amora (Shih-Tzu) & Bolinha (Pug) • 2x/sem",
    branch: "Paulo Franco",
    email: "tutor03@happydog-homolog.com.br",
    password: "Tutor@2026",
    testTag: "Amora hospedada no Hotel hoje + reserva pendente do Bolinha",
  },
  {
    id: "tutor04",
    category: "tutores-contrato",
    name: "Fernanda Ribeiro",
    roleOrDogs: "Mel (Lhasa Apso) & Luke (Spitz) • 3x/sem",
    branch: "Paulo Franco",
    email: "tutor04@happydog-homolog.com.br",
    password: "Tutor@2026",
    testTag: "Desconto automático de 10% para irmãos + contrato assinado",
  },
  {
    id: "tutor05",
    category: "tutores-contrato",
    name: "Bruno Oliveira",
    roleOrDogs: "Fred (Dachshund) & Luna (Yorkshire) • 3x/sem",
    branch: "Camândulas",
    email: "tutor05@happydog-homolog.com.br",
    password: "Tutor@2026",
    testTag: "Unidade Camândulas: Luna no Hotel + Fred na creche",
  },
  {
    id: "tutor06",
    category: "tutores-contrato",
    name: "Camila Duarte",
    roleOrDogs: "Nina (Maltês) & Bob (Bulldog Francês) • 4x/sem",
    branch: "Camândulas",
    email: "tutor06@happydog-homolog.com.br",
    password: "Tutor@2026",
    testTag: "Unidade Camândulas: chat direto com a recepção e vacinas",
  },

  // Tutores Adaptação & LGPD (4)
  {
    id: "tutor07",
    category: "tutores-adaptacao",
    name: "Gustavo Martins",
    roleOrDogs: "Max (Labrador) & Cacau (Cocker) • Sem contrato",
    branch: "Paulo Franco",
    email: "tutor07@happydog-homolog.com.br",
    password: "Tutor@2026",
    testTag: "Demo de Adaptação e geração/assinatura de novo contrato",
  },
  {
    id: "tutor08",
    category: "tutores-adaptacao",
    name: "Patrícia Nogueira",
    roleOrDogs: "Zoe (Jack Russell) & Simba (Aussie) • Sem contrato",
    branch: "Paulo Franco",
    email: "tutor08@happydog-homolog.com.br",
    password: "Tutor@2026",
    testTag: "Relatório de adaptação avaliado pela Dra. Camila",
  },
  {
    id: "tutor09",
    category: "tutores-adaptacao",
    name: "Eduardo Teixeira",
    roleOrDogs: "Lola (Poodle Toy) & Toby (Bichon) • Sem contrato",
    branch: "Camândulas",
    email: "tutor09@happydog-homolog.com.br",
    password: "Tutor@2026",
    testTag: "Adaptação e matrícula inicial na unidade Camândulas",
  },
  {
    id: "tutor10",
    category: "tutores-adaptacao",
    name: "Larissa Mendes",
    roleOrDogs: "Bela (Cavalier) & Chico (Schnauzer) • Sem contrato",
    branch: "Camândulas",
    email: "tutor10@happydog-homolog.com.br",
    password: "Tutor@2026",
    testTag: "Pendente de aceite LGPD — exibe modal obrigatório ao logar",
  },
];

export interface RoleShowcaseItem {
  id: "admin" | "coordenador" | "tutor" | "tv" | "banhista" | "monitor";
  label: string;
  title: string;
  subtitle: string;
  imageSrc: string;
  isMobileFrame?: boolean;
  loginEmail: string;
  loginPassword: string;
  routeHint: string;
  benefits: string[];
}

export const ROLE_SHOWCASES: RoleShowcaseItem[] = [
  {
    id: "admin",
    label: "Admin (Sócias)",
    title: "Visão executiva das duas unidades em um só painel",
    subtitle:
      "Acompanhe presença de Creche e Hotel, alertas de medicação, pedidos pendentes, mensagens não lidas e resultados financeiros sem precisar estar no pátio.",
    imageSrc: "/images/demo-tour/perfil-admin.jpg",
    loginEmail: "dany@happydog-homolog.com.br",
    loginPassword: "Happy@2026",
    routeHint: "/dashboard",
    benefits: [
      "Badges em tempo real no menu para Pedidos de Banho/Hotel e Mensagens de Tutores",
      "Troca instantânea entre HappyDog (Paulo Franco) e HappyDoguinhos (Camândulas)",
      "Acesso total a Contratos digitais, Financeiro, Livro-Caixa contábil e RH",
    ],
  },
  {
    id: "coordenador",
    label: "Coordenador (Administrativo)",
    title: "Recepção e coordenação com cadastros liberados e sigilo financeiro",
    subtitle:
      "Perfil Administrativo acumulável: gerencia tutores, cães, presença, pedidos, contratos e loja sem visualizar folha de pagamento nem financeiro das sócias.",
    imageSrc: "/images/demo-tour/perfil-coordenador.jpg",
    loginEmail: "coordenador@happydog-homolog.com.br",
    loginPassword: "Happy@2026",
    routeHint: "/dashboard/tutores",
    benefits: [
      "Cadastro completo de tutores, co-tutores, cães, dias fixos e contratos",
      "Acesso a Check-in, Check-out, Pedidos, Loja/PDV e Mensagens de tutores",
      "Isolamento rígido: Financeiro, RH & Folha e Equipe ficam 100% ocultos",
    ],
  },
  {
    id: "tutor",
    label: "Portal do Tutor (Celular)",
    title: "Experiência acolhedora no celular da família",
    subtitle:
      "O tutor avisa que está chegando na portaria, acompanha o diário com foto do dia, solicita banho ou hotel e assina contratos direto pelo smartphone.",
    imageSrc: "/images/demo-tour/perfil-tutor-mobile.jpg",
    isMobileFrame: true,
    loginEmail: "tutor01@happydog-homolog.com.br",
    loginPassword: "Tutor@2026",
    routeHint: "/tutor",
    benefits: [
      "Portaria Expressa com GPS pontual (zero rastreamento contínuo, 100% LGPD)",
      "Diário claro com refeições, fezes, comportamento e lembretes de vacinas",
      "Assistente virtual nescAU disponível 24h para tirar dúvidas sobre horários e regras",
    ],
  },
  {
    id: "tv",
    label: "Modo TV (Pátio)",
    title: "Tela ao vivo no pátio para retirada e chamadas do banho",
    subtitle:
      "Funciona em qualquer TV com Fire TV Stick ou Mi TV Stick: mostra quem está no pátio, alertas sonoros quando o tutor chega e cães chamados para o banho.",
    imageSrc: "/images/demo-tour/perfil-tv.jpg",
    loginEmail: "tv.patio@happydog-homolog.com.br",
    loginPassword: "Happy@2026",
    routeHint: "/dashboard/tv",
    benefits: [
      "Alerta visual e sonoro imediato quando um tutor aciona a Portaria Expressa",
      "Sincronização Banho ↔ TV para o monitor saber exatamente qual cão levar",
      "Destaque diferenciado para hóspedes de Hotel e cães com medicação agendada",
    ],
  },
  {
    id: "banhista",
    label: "Banhista",
    title: "Fila organizada de banhos integrada à TV do pátio",
    subtitle:
      "A banhista visualiza os serviços solicitados e agendados do dia, chama o cão para a TV com um clique e finaliza o banho avisando a equipe.",
    imageSrc: "/images/demo-tour/perfil-banhista.jpg",
    loginEmail: "banho@happydog-homolog.com.br",
    loginPassword: "Happy@2026",
    routeHint: "/dashboard/banhos",
    benefits: [
      "Detalhes de pelagem e observações do tutor sempre visíveis no card do banho",
      "Botão de chamada direta para a TV do pátio sem precisar gritar ou usar rádio",
      "Histórico de banhos concluídos com lançamento automático no extrato quando aplicável",
    ],
  },
  {
    id: "monitor",
    label: "Monitor de Pátio",
    title: "Diário rápido no tablet sem expor dados financeiros",
    subtitle:
      "Interface focada no cuidado diário dos cães: preenchimento rápido de refeições, fezes, humor e checagem de horários de alimentação e remédios.",
    imageSrc: "/images/demo-tour/perfil-monitor.jpg",
    loginEmail: "monitor@happydog-homolog.com.br",
    loginPassword: "Happy@2026",
    routeHint: "/dashboard/diario",
    benefits: [
      "Seleção limpa de refeições (somente as habilitadas para o cão, sem N/A)",
      "Registro rápido de fezes, comportamento e foto do dia para encantar o tutor",
      "Isolamento de permissões: equipe operacional não vê faturamento nem folha",
    ],
  },
];

export type FeatureCategory =
  | "all"
  | "portaria"
  | "alertas"
  | "cuidados"
  | "gestao";

export interface FeatureTourItem {
  id: string;
  category: Exclude<FeatureCategory, "all">;
  categoryLabel: string;
  title: string;
  shortDesc: string;
  imageSrc: string;
  howItWorks: [string, string, string];
  testIn30Sec: string;
}

export const FEATURE_FILTERS: { id: FeatureCategory; label: string }[] = [
  { id: "all", label: "Todas (11)" },
  { id: "portaria", label: "Portaria & Pátio" },
  { id: "alertas", label: "Alertas & Comunicação" },
  { id: "cuidados", label: "Cuidados do Cão" },
  { id: "gestao", label: "Gestão & Financeiro" },
];

export const FEATURE_TOUR_ITEMS: FeatureTourItem[] = [
  {
    id: "reserva-hotel",
    category: "portaria",
    categoryLabel: "Portaria & Pátio",
    title: "Reserva de Hotel",
    shortDesc:
      "Controle de diárias, datas de entrada/saída e aprovação de solicitações feitas pelo tutor.",
    imageSrc: "/images/demo-tour/func-reserva-hotel.jpg",
    howItWorks: [
      "O tutor solicita a hospedagem pelo Portal do Tutor escolhendo cão e período.",
      "A solicitação chega em Pedidos com badge de alerta e cálculo automático de diárias.",
      "Ao aprovar, o cão já fica vinculado ao Hotel para o Check-in e cálculo financeiro.",
    ],
    testIn30Sec:
      "Entre como dany@happydog-homolog.com.br, abra Pedidos e veja a reserva pendente do Bolinha.",
  },
  {
    id: "checkin",
    category: "portaria",
    categoryLabel: "Portaria & Pátio",
    title: "Check-in de Creche & Hotel",
    shortDesc:
      "Registro de modalidade, mochila/pertences, instruções do tutor, receita médica e Remédio 1 e 2.",
    imageSrc: "/images/demo-tour/func-checkin.jpg",
    howItWorks: [
      "Selecione o cão (ex: Thor) e escolha a modalidade (Creche, Extra, Adaptação ou Hotel).",
      "Marque os pertences trazidos (mochila, ração, medicamentos) e anexe receita se houver.",
      "Cadastre até 2 medicações com horários e dosagens — as doses vão direto para a agenda.",
    ],
    testIn30Sec:
      "Acesse /dashboard/checkin como dany@ e selecione o cão Thor para ver o formulário completo.",
  },
  {
    id: "checkout",
    category: "portaria",
    categoryLabel: "Portaria & Pátio",
    title: "Check-out com Conferência & De Acordo",
    shortDesc:
      "Conferência obrigatória de pertences, medicações aplicadas e aceite de retirada sem esquecer nada.",
    imageSrc: "/images/demo-tour/func-checkout.jpg",
    howItWorks: [
      "Na fila de Check-out, clique em 'Realizar Check-out' no card do cão (Creche ou Hotel).",
      "Confira a lista de pertences registrados no Check-in e o status das doses de medicação.",
      "Marque o checkbox 'De Acordo' informando quem retirou o cão para concluir com segurança.",
    ],
    testIn30Sec:
      "Em /dashboard/checkout como dany@, clique em 'Realizar Check-out' em qualquer cão presente.",
  },
  {
    id: "aviso-mensagem",
    category: "alertas",
    categoryLabel: "Alertas & Comunicação",
    title: "Aviso de Mensagem Nova",
    shortDesc:
      "Badge em tempo real no menu lateral destacando mensagens não lidas enviadas pelos tutores.",
    imageSrc: "/images/demo-tour/func-aviso-mensagem.jpg",
    howItWorks: [
      "Quando um tutor envia uma mensagem pelo portal, o contador aparece no menu 'Mensagens'.",
      "A equipe visualiza a conversa direta organizada por tutor, separada de comunicados gerais.",
      "Ao abrir a conversa, a leitura é registrada automaticamente e o atendimento fica salvo.",
    ],
    testIn30Sec:
      "Logue como dany@, observe o badge em 'Mensagens' e abra a conversa da Mariana Costa.",
  },
  {
    id: "aviso-pedidos",
    category: "alertas",
    categoryLabel: "Alertas & Comunicação",
    title: "Aviso de Pedido Novo (Banho & Hotel)",
    shortDesc:
      "Notificação centralizada no menu 'Pedidos' para reservas de Hotel e solicitações de Banho.",
    imageSrc: "/images/demo-tour/func-aviso-pedidos.jpg",
    howItWorks: [
      "Pedidos de Banho e reservas de Hotel feitos pelo tutor somam no badge de 'Pedidos'.",
      "As abas separam claramente Reservas de Hotel e Solicitações de Banho pendentes.",
      "Ao aprovar um banho, ele entra automaticamente na fila da Banhista e na agenda do dia.",
    ],
    testIn30Sec:
      "Acesse /dashboard/pedidos?tab=banhos como dany@ para ver o pedido pendente do Paçoca.",
  },
  {
    id: "diario",
    category: "cuidados",
    categoryLabel: "Cuidados do Cão",
    title: "Diário do Cão",
    shortDesc:
      "Preenchimento ágil de refeições habilitadas (sem N/A), fezes, comportamento e foto do dia.",
    imageSrc: "/images/demo-tour/func-diario.jpg",
    howItWorks: [
      "O monitor vê apenas os cães presentes hoje e as refeições configuradas para cada cão.",
      "Com poucos toques, registra como comeu, aspecto das fezes e tags de comportamento.",
      "O tutor acompanha o diário atualizado em tempo real no Portal do Tutor pelo celular.",
    ],
    testIn30Sec:
      "Entre como monitor@happydog-homolog.com.br e abra /dashboard/diario.",
  },
  {
    id: "alimentacao",
    category: "cuidados",
    categoryLabel: "Cuidados do Cão",
    title: "Alimentação por Horário",
    shortDesc:
      "Grade organizada por café, almoço e janta com horários da filial e alerta de atraso.",
    imageSrc: "/images/demo-tour/func-alimentacao.jpg",
    howItWorks: [
      "A unidade define os horários padrão de café da manhã, almoço e janta.",
      "A equipe visualiza rapidamente quem precisa comer em cada janela de horário.",
      "Se passar da tolerância configurada sem registro, o sistema alerta equipe e gerência.",
    ],
    testIn30Sec:
      "Acesse /dashboard/alimentacao como monitor@ ou dany@ para ver a grade de refeições.",
  },
  {
    id: "medicacao",
    category: "cuidados",
    categoryLabel: "Cuidados do Cão",
    title: "Medicação & Alertas",
    shortDesc:
      "Agenda clínica de doses com forma (comprimido/gotas), dosagem e registro de quem aplicou.",
    imageSrc: "/images/demo-tour/func-medicacao.jpg",
    howItWorks: [
      "As medicações cadastradas no Check-in geram doses individuais nos horários programados.",
      "O botão 'Marcar como Remédio Dado' registra hora exata e nome do profissional responsável.",
      "Doses atrasadas disparam alerta visual para evitar esquecimentos no pátio.",
    ],
    testIn30Sec:
      "Acesse /dashboard/medicacao como camila.vet@ ou dany@ e veja as doses do Thor (Apoquel 16mg).",
  },
  {
    id: "equipe-rh",
    category: "gestao",
    categoryLabel: "Gestão & Financeiro",
    title: "Gestão de Funcionários & RH",
    shortDesc:
      "Papéis acumuláveis (Monitor, Banhista, Vet, Admin), folha de pagamento e holerites individuais.",
    imageSrc: "/images/demo-tour/func-equipe-rh.jpg",
    howItWorks: [
      "Cada colaborador pode acumular funções operacionais (ex: Monitor + Banhista) e filiais.",
      "O módulo de RH calcula salário base, bônus, descontos e valor líquido por competência.",
      "Cada funcionário acessa seus próprios holerites pagos com privacidade total.",
    ],
    testIn30Sec:
      "Entre como dany@ e acesse /dashboard/rh para ver a folha do mês atual.",
  },
  {
    id: "financeiro",
    category: "gestao",
    categoryLabel: "Gestão & Financeiro",
    title: "Financeiro & Contabilidade",
    shortDesc:
      "Mensalidades automáticas por frequência semanal, desconto de irmãos e controle de recebimentos.",
    imageSrc: "/images/demo-tour/func-financeiro.jpg",
    howItWorks: [
      "Geração em lote de mensalidades com base nos dias fixos do contrato e desconto de irmãos.",
      "Indicadores claros de Previsto, Recebido, Em Aberto e Isenções por competência.",
      "Suporta lançamentos de Hotel, Banho, Loja/PDV e taxa justa de atraso após fechamento.",
    ],
    testIn30Sec:
      "Acesse /dashboard/financeiro como dany@ para conferir os recebimentos do mês.",
  },
  {
    id: "livro-caixa",
    category: "gestao",
    categoryLabel: "Gestão & Financeiro",
    title: "Livro-Caixa Contábil",
    shortDesc:
      "Consolidado de Entradas × Saídas (despesas + folha paga) com exportação CSV e PDF A4.",
    imageSrc: "/images/demo-tour/func-livro-caixa.jpg",
    howItWorks: [
      "Cruza automaticamente todas as receitas pagas com despesas operacionais e folha paga.",
      "Exibe o Saldo Líquido do mês por filial para facilitar a rotina da contabilidade.",
      "Exporta o relatório completo em CSV ou PDF A4 pronto para envio ao contador.",
    ],
    testIn30Sec:
      "Em /dashboard/financeiro como dany@, clique na aba 'Livro-Caixa Contábil'.",
  },
];
