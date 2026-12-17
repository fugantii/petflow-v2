import bcrypt from "bcryptjs";
import {
  AttendanceModality,
  AttendanceStatus,
  BathStatus,
  ContractStatus,
  ContractType,
  DogSize,
  HotelReservationStatus,
  MedicationFormType,
  MessageChannel,
  PlanType,
  PrismaClient,
  UserRole,
} from "@prisma/client";

const prisma = new PrismaClient();

function getSaoPauloToday(baseDate = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(baseDate);
}

function spDateTime(dateStr: string, timeStr: string): Date {
  return new Date(`${dateStr}T${timeStr}:00-03:00`);
}

function buildDemoContractHtml(params: {
  tutorName: string;
  tutorEmail: string;
  tutorPhone: string;
  branchName: string;
  dogs: { name: string; breed: string; fixedWeekdays: number[] }[];
  monthlyAmount: number;
  todayStr: string;
}) {
  const weekdayNames: Record<number, string> = {
    1: "Seg",
    2: "Ter",
    3: "Qua",
    4: "Qui",
    5: "Sex",
  };
  const rows = params.dogs
    .map((d, idx) => {
      const freq = `${d.fixedWeekdays.length}x/sem (${d.fixedWeekdays
        .map((w) => weekdayNames[w] ?? String(w))
        .join(", ")})`;
      const discountLabel = idx === 0 ? "Integral (1º cão)" : "10% Desconto Irmãos";
      return `<tr>
        <td style="padding:8px;border:1px solid #E6D9C8;"><strong>${d.name}</strong> (${d.breed})</td>
        <td style="padding:8px;border:1px solid #E6D9C8;">${freq}</td>
        <td style="padding:8px;border:1px solid #E6D9C8;">${discountLabel}</td>
      </tr>`;
    })
    .join("");

  return `<div style="font-family:Arial,sans-serif;color:#3E2723;font-size:14px;line-height:1.5;">
    <h3 style="margin:0 0 6px 0;color:#7C4A21;">Contrato de Prestação de Serviços — HappyDog Homolog (${params.branchName})</h3>
    <p style="margin:0 0 12px 0;font-size:12px;color:#6D4C41;">Emitido em ${params.todayStr.split("-").reverse().join("/")}</p>
    <p><strong>Contratante:</strong> ${params.tutorName} • ${params.tutorEmail} • ${params.tutorPhone}</p>
    <table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:13px;">
      <thead>
        <tr style="background:#FAF6F0;text-align:left;">
          <th style="padding:8px;border:1px solid #E6D9C8;">Cão</th>
          <th style="padding:8px;border:1px solid #E6D9C8;">Frequência</th>
          <th style="padding:8px;border:1px solid #E6D9C8;">Regra</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <p><strong>Valor Mensal Total:</strong> R$ ${params.monthlyAmount.toFixed(2).replace(".", ",")}</p>
    <p style="font-size:12px;color:#6D4C41;">Fechamento às 19h00 com tolerância de 10 minutos, conforme política operacional e LGPD da PetFlow.</p>
  </div>`;
}

async function main() {
  const now = new Date();
  const todaySP = getSaoPauloToday(now);
  const tomorrowDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const inThreeDaysDate = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

  const superAdminHash = await bcrypt.hash("PetFlow@2026", 10);
  const staffDefaultHash = await bcrypt.hash("Happy@2026", 10);
  const tutorDefaultHash = await bcrypt.hash("Tutor@2026", 10);

  // 1. Preservar Super-Admin global (tenantId = null)
  await prisma.user.upsert({
    where: { email: "admin@petflow.com.br" },
    update: {
      name: "Admin PetFlow",
      passwordHash: superAdminHash,
      role: UserRole.SUPER_ADMIN,
      jobRoles: ["ADMIN"],
      tenantId: null,
      allowedBranchIds: [],
      isActive: true,
      lgpdAcceptedAt: now,
      lgpdAcceptedIp: "127.0.0.1",
    },
    create: {
      id: "seed-user-super-admin",
      tenantId: null,
      name: "Admin PetFlow",
      email: "admin@petflow.com.br",
      passwordHash: superAdminHash,
      role: UserRole.SUPER_ADMIN,
      jobRoles: ["ADMIN"],
      allowedBranchIds: [],
      isActive: true,
      lgpdAcceptedAt: now,
      lgpdAcceptedIp: "127.0.0.1",
    },
  });

  // 2. Limpeza segura e exclusiva do tenant HappyDog Homolog (preservando outros tenants)
  const existingHappyDog = await prisma.tenant.findUnique({
    where: { slug: "happydog-homolog" },
    select: { id: true },
  });

  if (existingHappyDog) {
    const tid = existingHappyDog.id;
    await prisma.$transaction(async (tx) => {
      await tx.stayMedicationDoseLog.deleteMany({ where: { tenantId: tid } });
      await tx.stayMedicationItem.deleteMany({ where: { tenantId: tid } });
      await tx.replacementRequest.deleteMany({ where: { tenantId: tid } });
      await tx.replacementCredit.deleteMany({ where: { tenantId: tid } });
      await tx.attendance.deleteMany({ where: { tenantId: tid } });
      await tx.bathAppointment.deleteMany({ where: { tenantId: tid } });
      await tx.hotelReservation.deleteMany({ where: { tenantId: tid } });
      await tx.pickupNotice.deleteMany({ where: { tenantId: tid } });
      await tx.contract.deleteMany({ where: { tenantId: tid } });
      await tx.ledgerEntry.deleteMany({ where: { tenantId: tid } });
      await tx.expenseEntry.deleteMany({ where: { tenantId: tid } });
      await tx.staffPayrollRecord.deleteMany({ where: { tenantId: tid } });
      await tx.storeProduct.deleteMany({ where: { tenantId: tid } });
      await tx.message.deleteMany({ where: { tenantId: tid } });
      await tx.nescauInsight.deleteMany({ where: { tenantId: tid } });
      await tx.nescauKnowledge.deleteMany({ where: { tenantId: tid } });
      await tx.vaccineRecord.deleteMany({ where: { tenantId: tid } });
      await tx.dogTutorLink.deleteMany({ where: { tenantId: tid } });
      await tx.coTutor.deleteMany({ where: { tenantId: tid } });
      await tx.dog.deleteMany({ where: { tenantId: tid } });
      await tx.tutor.deleteMany({ where: { tenantId: tid } });
      await tx.passwordResetToken.deleteMany({
        where: { user: { tenantId: tid } },
      });
      await tx.user.deleteMany({ where: { tenantId: tid } });
      await tx.branch.deleteMany({ where: { tenantId: tid } });
    });
  }

  // 2B. Configurações padrão de faturamento SaaS PetFlow
  await prisma.platformBillingSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      companyName: "PetFlow",
      pixCity: "SAO PAULO",
      defaultDueDay: 10,
    },
  });

  // 3. Tenant HappyDog Homolog
  const tenant = await prisma.tenant.upsert({
    where: { slug: "happydog-homolog" },
    update: {
      name: "HappyDog Homolog",
      logoUrl: "/images/happydog-logo.png",
      plan: PlanType.ENTERPRISE,
      activeModules: [
        "DAYCARE",
        "HOTEL",
        "BATH",
        "CONTRACTS",
        "FINANCE",
        "CHAT",
        "NESCAU",
      ],
      isActive: true,
      isBillable: false,
      planName: "PetFlow Enterprise (Homologação)",
      monthlyFee: 0,
      billingStatus: "EXEMPT",
      nescauEnabledForTutors: true,
      nescauEnabledForStaff: true,
      nescauPausedForTutorsByTenant: false,
      nescauBasicFaqEnabled: true,
      nescauOperationsEnabled: true,
      nescauFinancialEnabled: true,
      nescauProactiveEnabled: true,
      nescauMarketRadarEnabled: true,
    },
    create: {
      id: "seed-tenant-happydog",
      name: "HappyDog Homolog",
      slug: "happydog-homolog",
      logoUrl: "/images/happydog-logo.png",
      plan: PlanType.ENTERPRISE,
      activeModules: [
        "DAYCARE",
        "HOTEL",
        "BATH",
        "CONTRACTS",
        "FINANCE",
        "CHAT",
        "NESCAU",
      ],
      isActive: true,
      isBillable: false,
      planName: "PetFlow Enterprise (Homologação)",
      monthlyFee: 0,
      billingStatus: "EXEMPT",
      nescauEnabledForTutors: true,
      nescauEnabledForStaff: true,
      nescauPausedForTutorsByTenant: false,
      nescauBasicFaqEnabled: true,
      nescauOperationsEnabled: true,
      nescauFinancialEnabled: true,
      nescauProactiveEnabled: true,
      nescauMarketRadarEnabled: true,
    },
  });

  // 4. Duas Filiais com Coordenadas Reais & Regras de Portaria
  const pauloFranco = await prisma.branch.create({
    data: {
      id: "seed-branch-paulo-franco",
      tenantId: tenant.id,
      name: "HappyDog (Paulo Franco)",
      address: "Rua Paulo Franco, Vila Leopoldina, São Paulo - SP",
      phone: "(11) 3641-2020",
      latitude: -23.52762,
      longitude: -46.73178,
      geofenceRadiusMeters: 200,
      closingTime: "19:00",
      lateFeeToleranceMinutes: 10,
      lateFeePerBlock: 25,
      lateFeeBlockMinutes: 30,
      defaultHotelDailyRate: 140,
      hotelExtraHourRate: 25,
      hotelExtraHourToleranceMinutes: 15,
      breakfastTime: "08:30",
      lunchTime: "12:00",
      dinnerTime: "18:00",
      maxDaycareCapacity: 35,
      maxHotelCapacity: 18,
      pixKey: "financeiro@happydog-homolog.com.br",
      pixKeyType: "EMAIL",
      pixRecipientName: "HAPPYDOG CRECHE",
      pixCity: "SAO PAULO",
    },
  });

  const camandulas = await prisma.branch.create({
    data: {
      id: "seed-branch-camandulas",
      tenantId: tenant.id,
      name: "HappyDoguinhos (Camândulas)",
      address: "Rua Camândulas, Vila Leopoldina, São Paulo - SP",
      phone: "(11) 3641-3030",
      latitude: -23.52418,
      longitude: -46.72535,
      geofenceRadiusMeters: 200,
      closingTime: "19:00",
      lateFeeToleranceMinutes: 10,
      lateFeePerBlock: 25,
      lateFeeBlockMinutes: 30,
      defaultHotelDailyRate: 140,
      hotelExtraHourRate: 25,
      hotelExtraHourToleranceMinutes: 15,
      breakfastTime: "08:30",
      lunchTime: "12:00",
      dinnerTime: "18:00",
      maxDaycareCapacity: 25,
      maxHotelCapacity: 12,
      pixKey: "financeiro@happydog-homolog.com.br",
      pixKeyType: "EMAIL",
      pixRecipientName: "HAPPYDOG CRECHE",
      pixCity: "SAO PAULO",
    },
  });

  // 5. 7 Usuários Internos — Senha padrão: Happy@2026
  const staffDefinitions = [
    {
      id: "seed-user-dany",
      name: "Dany",
      email: "dany@happydog-homolog.com.br",
      role: UserRole.TENANT_ADMIN,
      jobRoles: ["ADMIN"],
      allowedBranchIds: [pauloFranco.id, camandulas.id],
    },
    {
      id: "seed-user-teila",
      name: "Teila",
      email: "teila@happydog-homolog.com.br",
      role: UserRole.TENANT_ADMIN,
      jobRoles: ["ADMIN"],
      allowedBranchIds: [camandulas.id, pauloFranco.id],
    },
    {
      id: "seed-user-camila",
      name: "Dra. Camila",
      email: "camila.vet@happydog-homolog.com.br",
      role: UserRole.TENANT_ADMIN,
      jobRoles: ["ADMIN", "VET"],
      allowedBranchIds: [pauloFranco.id, camandulas.id],
    },
    {
      id: "seed-user-coordenador",
      name: "Fernanda (Coordenadora)",
      email: "coordenador@happydog-homolog.com.br",
      role: UserRole.STAFF,
      jobRoles: ["ADMINISTRATIVE"],
      allowedBranchIds: [pauloFranco.id, camandulas.id],
    },
    {
      id: "seed-user-monitor",
      name: "Lucas (Monitor)",
      email: "monitor@happydog-homolog.com.br",
      role: UserRole.STAFF,
      jobRoles: ["MONITOR"],
      allowedBranchIds: [pauloFranco.id, camandulas.id],
    },
    {
      id: "seed-user-banho",
      name: "Carla (Banho)",
      email: "banho@happydog-homolog.com.br",
      role: UserRole.STAFF,
      jobRoles: ["BATHER"],
      allowedBranchIds: [pauloFranco.id, camandulas.id],
    },
    {
      id: "seed-user-tv-patio",
      name: "TV Pátio HappyDog",
      email: "tv.patio@happydog-homolog.com.br",
      role: UserRole.STAFF,
      jobRoles: ["MONITOR"],
      allowedBranchIds: [pauloFranco.id, camandulas.id],
    },
  ];

  const createdStaffByEmail = new Map<string, { id: string; name: string }>();

  for (const s of staffDefinitions) {
    const user = await prisma.user.create({
      data: {
        id: s.id,
        tenantId: tenant.id,
        name: s.name,
        email: s.email,
        passwordHash: staffDefaultHash,
        role: s.role,
        jobRoles: s.jobRoles,
        allowedBranchIds: s.allowedBranchIds,
        isActive: true,
        lgpdAcceptedAt: now,
        lgpdAcceptedIp: "187.12.44.10",
      },
    });
    createdStaffByEmail.set(s.email, { id: user.id, name: user.name });
  }

  // 6. 10 Tutores (Tutor@2026) & 20 Cães
  interface SeedDogSpec {
    id: string;
    name: string;
    breed: string;
    size: DogSize;
    fixedWeekdays: number[];
    hasBreakfast?: boolean;
    hasLunch?: boolean;
    hasDinner?: boolean;
    birthDate?: Date;
    allergies?: string;
    feedingInstructions?: string;
  }

  interface SeedTutorSpec {
    userId: string;
    tutorId: string;
    name: string;
    email: string;
    phone: string;
    cpf: string;
    branch: typeof pauloFranco;
    hasSignedContract: boolean;
    lgpdAcceptedAt: Date | null;
    dogs: SeedDogSpec[];
  }

  const tutorSpecs: SeedTutorSpec[] = [
    // Tutores 01–04 (Paulo Franco, COM contrato SIGNED)
    {
      userId: "seed-user-tutor01",
      tutorId: "seed-tutor-01",
      name: "Mariana Costa",
      email: "tutor01@happydog-homolog.com.br",
      phone: "(11) 99101-0001",
      cpf: "111.222.333-01",
      branch: pauloFranco,
      hasSignedContract: true,
      lgpdAcceptedAt: now,
      dogs: [
        {
          id: "seed-dog-pipoca",
          name: "Pipoca",
          breed: "SRD",
          size: DogSize.MEDIUM,
          birthDate: spDateTime("2023-12-16", "12:00"),
          fixedWeekdays: [1, 3, 5],
          hasBreakfast: false,
          hasLunch: true,
          hasDinner: false,
          feedingInstructions: "Ração super premium (120g no almoço).",
        },
        {
          id: "seed-dog-pacoca",
          name: "Paçoca",
          breed: "Beagle",
          size: DogSize.MEDIUM,
          birthDate: spDateTime("2022-04-12", "12:00"),
          fixedWeekdays: [1, 3, 5],
          hasBreakfast: false,
          hasLunch: true,
          hasDinner: false,
          feedingInstructions: "Comer em comedouro lento.",
        },
      ],
    },
    {
      userId: "seed-user-tutor02",
      tutorId: "seed-tutor-02",
      name: "Rafael Almeida",
      email: "tutor02@happydog-homolog.com.br",
      phone: "(11) 99102-0002",
      cpf: "111.222.333-02",
      branch: pauloFranco,
      hasSignedContract: true,
      lgpdAcceptedAt: now,
      dogs: [
        {
          id: "seed-dog-thor",
          name: "Thor",
          breed: "Golden Retriever",
          size: DogSize.LARGE,
          birthDate: spDateTime("2022-12-20", "12:00"),
          fixedWeekdays: [1, 2, 3, 4, 5],
          hasBreakfast: true,
          hasLunch: true,
          hasDinner: false,
          allergies: "Frango",
          feedingInstructions: "Ração de salmão (220g) + Apoquel conforme receita.",
        },
        {
          id: "seed-dog-maya",
          name: "Maya",
          breed: "Border Collie",
          size: DogSize.LARGE,
          birthDate: spDateTime("2021-08-05", "12:00"),
          fixedWeekdays: [1, 2, 3, 4, 5],
          hasBreakfast: false,
          hasLunch: true,
          hasDinner: false,
          feedingInstructions: "200g no almoço após descanso.",
        },
      ],
    },
    {
      userId: "seed-user-tutor03",
      tutorId: "seed-tutor-03",
      name: "Juliana Ferreira",
      email: "tutor03@happydog-homolog.com.br",
      phone: "(11) 99103-0003",
      cpf: "111.222.333-03",
      branch: pauloFranco,
      hasSignedContract: true,
      lgpdAcceptedAt: now,
      dogs: [
        {
          id: "seed-dog-amora",
          name: "Amora",
          breed: "Shih-Tzu",
          size: DogSize.SMALL,
          birthDate: spDateTime("2024-12-24", "12:00"),
          fixedWeekdays: [2, 4],
          hasBreakfast: true,
          hasLunch: true,
          hasDinner: true,
          feedingInstructions: "80g por refeição; gosta de água fresca.",
        },
        {
          id: "seed-dog-bolinha",
          name: "Bolinha",
          breed: "Pug",
          size: DogSize.SMALL,
          fixedWeekdays: [2, 4],
          hasBreakfast: false,
          hasLunch: true,
          hasDinner: false,
          feedingInstructions: "Evitar calor intenso após as refeições.",
        },
      ],
    },
    {
      userId: "seed-user-tutor04",
      tutorId: "seed-tutor-04",
      name: "Fernanda Ribeiro",
      email: "tutor04@happydog-homolog.com.br",
      phone: "(11) 99104-0004",
      cpf: "111.222.333-04",
      branch: pauloFranco,
      hasSignedContract: true,
      lgpdAcceptedAt: now,
      dogs: [
        {
          id: "seed-dog-mel",
          name: "Mel",
          breed: "Lhasa Apso",
          size: DogSize.SMALL,
          fixedWeekdays: [1, 2, 4],
          hasBreakfast: false,
          hasLunch: true,
          hasDinner: false,
        },
        {
          id: "seed-dog-luke",
          name: "Luke",
          breed: "Spitz Alemão",
          size: DogSize.SMALL,
          birthDate: spDateTime("2021-12-28", "12:00"),
          fixedWeekdays: [1, 2, 4],
          hasBreakfast: false,
          hasLunch: true,
          hasDinner: false,
        },
      ],
    },
    // Tutores 05–06 (Camândulas, COM contrato SIGNED)
    {
      userId: "seed-user-tutor05",
      tutorId: "seed-tutor-05",
      name: "Bruno Oliveira",
      email: "tutor05@happydog-homolog.com.br",
      phone: "(11) 99105-0005",
      cpf: "111.222.333-05",
      branch: camandulas,
      hasSignedContract: true,
      lgpdAcceptedAt: now,
      dogs: [
        {
          id: "seed-dog-fred",
          name: "Fred",
          breed: "Dachshund",
          size: DogSize.SMALL,
          birthDate: spDateTime("2022-12-18", "12:00"),
          fixedWeekdays: [1, 3, 5],
          hasBreakfast: false,
          hasLunch: true,
          hasDinner: false,
        },
        {
          id: "seed-dog-luna",
          name: "Luna",
          breed: "Yorkshire",
          size: DogSize.SMALL,
          fixedWeekdays: [1, 3, 5],
          hasBreakfast: true,
          hasLunch: true,
          hasDinner: true,
          feedingInstructions: "Ração mini bits (65g por refeição).",
        },
      ],
    },
    {
      userId: "seed-user-tutor06",
      tutorId: "seed-tutor-06",
      name: "Camila Duarte",
      email: "tutor06@happydog-homolog.com.br",
      phone: "(11) 99106-0006",
      cpf: "111.222.333-06",
      branch: camandulas,
      hasSignedContract: true,
      lgpdAcceptedAt: now,
      dogs: [
        {
          id: "seed-dog-nina",
          name: "Nina",
          breed: "Maltês",
          size: DogSize.SMALL,
          fixedWeekdays: [2, 3, 4, 5],
          hasBreakfast: false,
          hasLunch: true,
          hasDinner: false,
        },
        {
          id: "seed-dog-bob",
          name: "Bob",
          breed: "Bulldog Francês",
          size: DogSize.MEDIUM,
          fixedWeekdays: [2, 3, 4, 5],
          hasBreakfast: false,
          hasLunch: true,
          hasDinner: false,
        },
      ],
    },
    // Tutores 07–10 (SEM contrato, fixedWeekdays: [] para demo de Adaptação)
    {
      userId: "seed-user-tutor07",
      tutorId: "seed-tutor-07",
      name: "Gustavo Martins",
      email: "tutor07@happydog-homolog.com.br",
      phone: "(11) 99107-0007",
      cpf: "111.222.333-07",
      branch: pauloFranco,
      hasSignedContract: false,
      lgpdAcceptedAt: now,
      dogs: [
        {
          id: "seed-dog-max",
          name: "Max",
          breed: "Labrador",
          size: DogSize.LARGE,
          fixedWeekdays: [],
        },
        {
          id: "seed-dog-cacau",
          name: "Cacau",
          breed: "Cocker Spaniel",
          size: DogSize.MEDIUM,
          fixedWeekdays: [],
        },
      ],
    },
    {
      userId: "seed-user-tutor08",
      tutorId: "seed-tutor-08",
      name: "Patrícia Nogueira",
      email: "tutor08@happydog-homolog.com.br",
      phone: "(11) 99108-0008",
      cpf: "111.222.333-08",
      branch: pauloFranco,
      hasSignedContract: false,
      lgpdAcceptedAt: now,
      dogs: [
        {
          id: "seed-dog-zoe",
          name: "Zoe",
          breed: "Jack Russell",
          size: DogSize.SMALL,
          fixedWeekdays: [],
        },
        {
          id: "seed-dog-simba",
          name: "Simba",
          breed: "Australian Shepherd",
          size: DogSize.MEDIUM,
          fixedWeekdays: [],
        },
      ],
    },
    {
      userId: "seed-user-tutor09",
      tutorId: "seed-tutor-09",
      name: "Eduardo Teixeira",
      email: "tutor09@happydog-homolog.com.br",
      phone: "(11) 99109-0009",
      cpf: "111.222.333-09",
      branch: camandulas,
      hasSignedContract: false,
      lgpdAcceptedAt: now,
      dogs: [
        {
          id: "seed-dog-lola",
          name: "Lola",
          breed: "Poodle Toy",
          size: DogSize.SMALL,
          fixedWeekdays: [],
        },
        {
          id: "seed-dog-toby",
          name: "Toby",
          breed: "Bichon Frisé",
          size: DogSize.SMALL,
          fixedWeekdays: [],
        },
      ],
    },
    {
      userId: "seed-user-tutor10",
      tutorId: "seed-tutor-10",
      name: "Larissa Mendes",
      email: "tutor10@happydog-homolog.com.br",
      phone: "(11) 99110-0010",
      cpf: "111.222.333-10",
      branch: camandulas,
      hasSignedContract: false,
      lgpdAcceptedAt: null, // Pendente para demonstração do modal LGPD!
      dogs: [
        {
          id: "seed-dog-bela",
          name: "Bela",
          breed: "Cavalier King Charles",
          size: DogSize.SMALL,
          fixedWeekdays: [],
        },
        {
          id: "seed-dog-chico",
          name: "Chico",
          breed: "Schnauzer Miniatura",
          size: DogSize.SMALL,
          fixedWeekdays: [],
        },
      ],
    },
  ];

  const planByDays: Record<number, number> = {
    1: 350,
    2: 620,
    3: 850,
    4: 1050,
    5: 1200,
  };

  const vaccineAppliedAt = new Date(now.getTime() - 120 * 24 * 60 * 60 * 1000);
  const vaccineExpiresAt = new Date(now.getTime() + 245 * 24 * 60 * 60 * 1000);

  for (const spec of tutorSpecs) {
    const tutorUser = await prisma.user.create({
      data: {
        id: spec.userId,
        tenantId: tenant.id,
        name: spec.name,
        email: spec.email,
        passwordHash: tutorDefaultHash,
        phone: spec.phone,
        role: UserRole.TUTOR,
        jobRoles: [],
        allowedBranchIds: [spec.branch.id],
        isActive: true,
        lgpdAcceptedAt: spec.lgpdAcceptedAt,
        lgpdAcceptedIp: spec.lgpdAcceptedAt ? "187.12.44.10" : null,
      },
    });

    const tutor = await prisma.tutor.create({
      data: {
        id: spec.tutorId,
        tenantId: tenant.id,
        branchId: spec.branch.id,
        userId: tutorUser.id,
        name: spec.name,
        email: spec.email,
        phone: spec.phone,
        cpf: spec.cpf,
      },
    });

    for (const d of spec.dogs) {
      await prisma.dog.create({
        data: {
          id: d.id,
          tenantId: tenant.id,
          branchId: spec.branch.id,
          name: d.name,
          breed: d.breed,
          size: d.size,
          birthDate: d.birthDate ?? null,
          hasBreakfast: d.hasBreakfast ?? false,
          hasLunch: d.hasLunch ?? true,
          hasDinner: d.hasDinner ?? false,
          fixedWeekdays: d.fixedWeekdays,
          allergies: d.allergies ?? null,
          feedingInstructions: d.feedingInstructions ?? null,
          isActive: true,
        },
      });

      await prisma.dogTutorLink.create({
        data: {
          tenantId: tenant.id,
          dogId: d.id,
          tutorId: tutor.id,
          isPrimary: true,
        },
      });

      await prisma.vaccineRecord.createMany({
        data: [
          {
            tenantId: tenant.id,
            dogId: d.id,
            name: "V10 (Óctupla / Déctupla)",
            appliedAt: vaccineAppliedAt,
            expiresAt: vaccineExpiresAt,
            verifiedByVet: true,
          },
          {
            tenantId: tenant.id,
            dogId: d.id,
            name: "Antirrábica",
            appliedAt: vaccineAppliedAt,
            expiresAt: vaccineExpiresAt,
            verifiedByVet: true,
          },
          {
            tenantId: tenant.id,
            dogId: d.id,
            name: "Gripe Canina (Bordetella)",
            appliedAt: vaccineAppliedAt,
            expiresAt: vaccineExpiresAt,
            verifiedByVet: true,
          },
        ],
      });
    }

    if (spec.hasSignedContract) {
      const basePerDog = spec.dogs.map((d) => planByDays[d.fixedWeekdays.length] ?? 0);
      const monthlyAmount = basePerDog.reduce(
        (acc, val, idx) => acc + (idx === 0 ? val : val * 0.9),
        0
      );
      const dogNamesLabel = spec.dogs.map((d) => d.name).join(" & ");

      await prisma.contract.create({
        data: {
          tenantId: tenant.id,
          branchId: spec.branch.id,
          tutorId: tutor.id,
          type: ContractType.INITIAL,
          title: `Contrato de Prestação de Serviços — ${spec.name} (${dogNamesLabel})`,
          contentHtml: buildDemoContractHtml({
            tutorName: spec.name,
            tutorEmail: spec.email,
            tutorPhone: spec.phone,
            branchName: spec.branch.name,
            dogs: spec.dogs,
            monthlyAmount,
            todayStr: todaySP,
          }),
          monthlyAmount,
          status: ContractStatus.SIGNED,
          signedAt: now,
          signedIp: "187.12.44.10",
        },
      });
    }
  }

  // 7. Cenário Vivo de HOJE (America/Sao_Paulo)
  const checkInBase = spDateTime(todaySP, "08:45");

  // 7A. 6 Cães PRESENT na HappyDog (Paulo Franco): Thor, Pipoca, Paçoca, Amora, Bolinha, Maya
  const thorAttendance = await prisma.attendance.create({
    data: {
      id: "seed-att-thor-today",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      dogId: "seed-dog-thor",
      date: todaySP,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.PRESENT,
      checkInAt: checkInBase,
      belongings: ["Mochila", "Medicamentos", "Ração"],
      belongingsNotes: "Mochila azul com frasco de Apoquel e pote dobrável",
      tutorInstructions:
        "Dar medicação após o almoço e conferir se bebeu bastante água.",
      breakfastEnabled: true,
      lunchEnabled: true,
      dinnerEnabled: false,
    },
  });

  const apoquelItem = await prisma.stayMedicationItem.create({
    data: {
      id: "seed-med-thor-apoquel",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      attendanceId: thorAttendance.id,
      dogId: "seed-dog-thor",
      slotIndex: 1,
      medicationName: "Apoquel 16mg",
      timesPerDay: 2,
      schedules: ["12:30", "18:30"],
      formType: MedicationFormType.COMPRIMIDO,
      dosage: "1 comprimido",
      notes: "Administrar após refeição.",
    },
  });

  await prisma.stayMedicationDoseLog.createMany({
    data: [
      {
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        medicationItemId: apoquelItem.id,
        attendanceId: thorAttendance.id,
        dogId: "seed-dog-thor",
        scheduledDate: todaySP,
        scheduledTime: "12:30",
        scheduledDateTime: spDateTime(todaySP, "12:30"),
        administeredAt: spDateTime(todaySP, "12:35"),
        administeredByName: "Dra. Camila",
      },
      {
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        medicationItemId: apoquelItem.id,
        attendanceId: thorAttendance.id,
        dogId: "seed-dog-thor",
        scheduledDate: todaySP,
        scheduledTime: "18:30",
        scheduledDateTime: spDateTime(todaySP, "18:30"),
      },
    ],
  });

  // Pipoca & Paçoca (com PickupNotice ativo para Pipoca + Paçoca)
  await prisma.attendance.create({
    data: {
      id: "seed-att-pipoca-today",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      dogId: "seed-dog-pipoca",
      date: todaySP,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.PRESENT,
      checkInAt: checkInBase,
      breakfastEnabled: false,
      lunchEnabled: true,
      dinnerEnabled: false,
    },
  });

  await prisma.attendance.create({
    data: {
      id: "seed-att-pacoca-today",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      dogId: "seed-dog-pacoca",
      date: todaySP,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.PRESENT,
      checkInAt: checkInBase,
      breakfastEnabled: false,
      lunchEnabled: true,
      dinnerEnabled: false,
    },
  });

  await prisma.pickupNotice.create({
    data: {
      id: "seed-pickup-pipoca-pacoca",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      tutorId: "seed-tutor-01",
      dogIds: ["seed-dog-pipoca", "seed-dog-pacoca"],
      estimatedTime: "Em 25 min",
      arrivedAtGate: false,
      viaGps: false,
      dismissedAt: null,
    },
  });

  // Amora (HOTEL + HotelReservation ativa cobrindo hoje)
  await prisma.hotelReservation.create({
    data: {
      id: "seed-hotel-amora",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      dogId: "seed-dog-amora",
      tutorId: "seed-tutor-03",
      checkInDate: spDateTime(todaySP, "09:00"),
      checkOutDate: spDateTime(getSaoPauloToday(inThreeDaysDate), "09:00"),
      expectedCheckInTime: "09:00",
      expectedCheckOutTime: "09:00",
      estimatedDays: 3,
      estimatedExtraHours: 0,
      dailyRate: 140,
      extraHourRate: 25,
      dailyCapApplied: false,
      status: HotelReservationStatus.CHECKED_IN,
      notes: "Amora hospedada no Hotel com manta e ração porcionada.",
    },
  });

  await prisma.attendance.create({
    data: {
      id: "seed-att-amora-today",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      dogId: "seed-dog-amora",
      date: todaySP,
      modality: AttendanceModality.HOTEL,
      status: AttendanceStatus.PRESENT,
      checkInAt: checkInBase,
      breakfastEnabled: true,
      lunchEnabled: true,
      dinnerEnabled: true,
    },
  });

  // Bolinha & Maya (DAYCARE)
  await prisma.attendance.create({
    data: {
      id: "seed-att-bolinha-today",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      dogId: "seed-dog-bolinha",
      date: todaySP,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.PRESENT,
      checkInAt: checkInBase,
      breakfastEnabled: false,
      lunchEnabled: true,
      dinnerEnabled: false,
    },
  });

  await prisma.attendance.create({
    data: {
      id: "seed-att-maya-today",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      dogId: "seed-dog-maya",
      date: todaySP,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.PRESENT,
      checkInAt: checkInBase,
      breakfastEnabled: false,
      lunchEnabled: true,
      dinnerEnabled: false,
    },
  });

  // 7B. 4 Cães PRESENT na HappyDoguinhos (Camândulas): Fred, Luna, Nina, Bob
  await prisma.attendance.create({
    data: {
      id: "seed-att-fred-today",
      tenantId: tenant.id,
      branchId: camandulas.id,
      dogId: "seed-dog-fred",
      date: todaySP,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.PRESENT,
      checkInAt: checkInBase,
      breakfastEnabled: false,
      lunchEnabled: true,
      dinnerEnabled: false,
    },
  });

  await prisma.hotelReservation.create({
    data: {
      id: "seed-hotel-luna",
      tenantId: tenant.id,
      branchId: camandulas.id,
      dogId: "seed-dog-luna",
      tutorId: "seed-tutor-05",
      checkInDate: spDateTime(todaySP, "12:30"),
      checkOutDate: spDateTime(getSaoPauloToday(tomorrowDate), "12:30"),
      expectedCheckInTime: "12:30",
      expectedCheckOutTime: "12:30",
      estimatedDays: 1,
      estimatedExtraHours: 0,
      dailyRate: 140,
      extraHourRate: 25,
      dailyCapApplied: false,
      status: HotelReservationStatus.CHECKED_IN,
      notes: "Luna hospedada no Hotel da unidade Camândulas.",
    },
  });

  await prisma.attendance.create({
    data: {
      id: "seed-att-luna-today",
      tenantId: tenant.id,
      branchId: camandulas.id,
      dogId: "seed-dog-luna",
      date: todaySP,
      modality: AttendanceModality.HOTEL,
      status: AttendanceStatus.PRESENT,
      checkInAt: checkInBase,
      breakfastEnabled: true,
      lunchEnabled: true,
      dinnerEnabled: true,
    },
  });

  await prisma.attendance.create({
    data: {
      id: "seed-att-nina-today",
      tenantId: tenant.id,
      branchId: camandulas.id,
      dogId: "seed-dog-nina",
      date: todaySP,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.PRESENT,
      checkInAt: checkInBase,
      breakfastEnabled: false,
      lunchEnabled: true,
      dinnerEnabled: false,
    },
  });

  await prisma.attendance.create({
    data: {
      id: "seed-att-bob-today",
      tenantId: tenant.id,
      branchId: camandulas.id,
      dogId: "seed-dog-bob",
      date: todaySP,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.PRESENT,
      checkInAt: checkInBase,
      breakfastEnabled: false,
      lunchEnabled: true,
      dinnerEnabled: false,
    },
  });

  // 8. 2 Pedidos de Banho hoje na Paulo Franco
  await prisma.bathAppointment.createMany({
    data: [
      {
        id: "seed-bath-pacoca-today",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        dogId: "seed-dog-pacoca",
        tutorId: "seed-tutor-01",
        scheduledDate: todaySP,
        scheduledTime: "15:00",
        serviceType: "Banho + Tosa Higiênica",
        coatDetails: "Pelagem curta; atenção às orelhas.",
        price: 85,
        status: BathStatus.REQUESTED,
      },
      {
        id: "seed-bath-maya-today",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        dogId: "seed-dog-maya",
        tutorId: "seed-tutor-02",
        scheduledDate: todaySP,
        scheduledTime: "11:00",
        serviceType: "Banho Simples",
        coatDetails: "Pelagem longa dupla.",
        price: 75,
        status: BathStatus.DONE,
        startedAt: spDateTime(todaySP, "11:05"),
        completedAt: now,
      },
    ],
  });

  // 8B. Reserva pendente de Hotel para demonstrar badge em Pedidos + Reservas de Feriados (Natal/Ano Novo)
  await prisma.hotelReservation.createMany({
    data: [
      {
        id: "seed-hotel-pending-bolinha",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        dogId: "seed-dog-bolinha",
        tutorId: "seed-tutor-03",
        checkInDate: spDateTime(todaySP, "12:30"),
        checkOutDate: spDateTime(getSaoPauloToday(tomorrowDate), "12:30"),
        expectedCheckInTime: "12:30",
        expectedCheckOutTime: "12:30",
        estimatedDays: 1,
        estimatedExtraHours: 0,
        dailyRate: 140,
        extraHourRate: 25,
        dailyCapApplied: false,
        status: HotelReservationStatus.PENDING,
        notes: "Solicitação de hospedagem 24h (1 diária de R$ 140,00) para o Bolinha.",
      },
      {
        id: "seed-hotel-natal-thor",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        dogId: "seed-dog-thor",
        tutorId: "seed-tutor-02",
        checkInDate: spDateTime("2026-12-23", "09:00"),
        checkOutDate: spDateTime("2026-12-27", "18:00"),
        expectedCheckInTime: "09:00",
        expectedCheckOutTime: "18:00",
        estimatedDays: 4,
        estimatedExtraHours: 0,
        dailyRate: 140,
        extraHourRate: 25,
        dailyCapApplied: false,
        status: HotelReservationStatus.CONFIRMED,
        notes: "Hospedagem confirmada para o Natal.",
      },
      {
        id: "seed-hotel-anonovo-pipoca",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        dogId: "seed-dog-pipoca",
        tutorId: "seed-tutor-01",
        checkInDate: spDateTime("2026-12-30", "08:30"),
        checkOutDate: spDateTime("2027-01-03", "17:00"),
        expectedCheckInTime: "08:30",
        expectedCheckOutTime: "17:00",
        estimatedDays: 4,
        estimatedExtraHours: 0,
        dailyRate: 140,
        extraHourRate: 25,
        dailyCapApplied: false,
        status: HotelReservationStatus.CONFIRMED,
        notes: "Hospedagem confirmada para o Réveillon / Ano Novo.",
      },
    ],
  });

  // 8C. Histórico de presenças dos últimos 30 dias (fluxo semanal e horários de pico)
  const historyDogPool = [
    { id: "seed-dog-pipoca", inTime: "08:15", outTime: "17:45" },
    { id: "seed-dog-pacoca", inTime: "08:35", outTime: "18:10" },
    { id: "seed-dog-thor", inTime: "07:50", outTime: "18:20" },
    { id: "seed-dog-maya", inTime: "09:10", outTime: "17:30" },
    { id: "seed-dog-amora", inTime: "09:30", outTime: "16:45" },
    { id: "seed-dog-mel", inTime: "08:45", outTime: "18:05" },
  ];

  const historicalAttendances = [];
  for (let daysAgo = 1; daysAgo <= 30; daysAgo += 1) {
    const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const dStr = getSaoPauloToday(d);
    const wd = new Date(`${dStr}T12:00:00-03:00`).getUTCDay();
    if (wd === 0) continue; // Domingo fechado para creche
    const countForDay =
      wd === 3 ? 6 : wd === 2 || wd === 4 ? 5 : wd === 1 || wd === 5 ? 4 : 2;
    for (let i = 0; i < countForDay; i += 1) {
      const dog = historyDogPool[i % historyDogPool.length];
      historicalAttendances.push({
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        dogId: dog.id,
        date: dStr,
        modality: AttendanceModality.DAYCARE,
        status: AttendanceStatus.CHECKED_OUT,
        checkInAt: spDateTime(dStr, dog.inTime),
        checkOutAt: spDateTime(dStr, dog.outTime),
        breakfastEnabled: false,
        lunchEnabled: true,
        dinnerEnabled: false,
      });
    }
  }
  if (historicalAttendances.length > 0) {
    await prisma.attendance.createMany({ data: historicalAttendances });
  }

  // 8D. Falta Justificável -> Crédito e Solicitação de Reposição Pendente
  const twoDaysAgoStr = getSaoPauloToday(
    new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000)
  );
  const currentMonthSP = todaySP.slice(0, 7);
  const absentMelAttendance = await prisma.attendance.create({
    data: {
      id: "seed-att-mel-absent",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      dogId: "seed-dog-mel",
      date: twoDaysAgoStr,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.ABSENT,
      absenceJustified: true,
      absenceReason: "Consulta veterinária de rotina avisada com antecedência",
      replacementGranted: true,
    },
  });

  const melReplacementCredit = await prisma.replacementCredit.create({
    data: {
      id: "seed-repl-credit-mel",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      dogId: "seed-dog-mel",
      tutorId: "seed-tutor-04",
      sourceAttendanceId: absentMelAttendance.id,
      referenceMonth: currentMonthSP,
      expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      reason: "Falta justificável — Consulta veterinária",
      status: "AVAILABLE",
      grantedByUserId: createdStaffByEmail.get("dany@happydog-homolog.com.br")!.id,
    },
  });

  await prisma.replacementRequest.create({
    data: {
      id: "seed-repl-req-mel",
      tenantId: tenant.id,
      branchId: pauloFranco.id,
      creditId: melReplacementCredit.id,
      dogId: "seed-dog-mel",
      tutorId: "seed-tutor-04",
      requestedByUserId: "seed-user-tutor04",
      requestedDate: getSaoPauloToday(tomorrowDate),
      tutorNote: "Gostaria de repor a falta da Mel amanhã, se houver vaga.",
      status: "PENDING",
    },
  });

  // 9. Comunicação (1 Comunicado Geral + 1 Recado Interno + 1 Mensagem Direta Não Lida de Tutor)
  const danyUser = createdStaffByEmail.get("dany@happydog-homolog.com.br")!;
  const monitorUser = createdStaffByEmail.get("monitor@happydog-homolog.com.br")!;
  const banhoUser = createdStaffByEmail.get("banho@happydog-homolog.com.br")!;

  await prisma.message.createMany({
    data: [
      {
        id: "seed-msg-announcement-1",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        channel: MessageChannel.ANNOUNCEMENT,
        senderUserId: danyUser.id,
        senderName: danyUser.name,
        content:
          "Aviso de Funcionamento: Lembrete de atualização da carteira de vacinação e envio de avisos de retirada pelo portal.",
      },
      {
        id: "seed-msg-staff-internal-1",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        channel: MessageChannel.STAFF_INTERNAL,
        senderUserId: danyUser.id,
        senderName: danyUser.name,
        content:
          "Atenção equipe: conferir a mochila e o remédio do Thor no check-out de hoje e revisar os horários do banho.",
      },
      {
        id: "seed-msg-tutor-unread-1",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        channel: MessageChannel.TUTOR_DIRECT,
        tutorId: "seed-tutor-01",
        senderUserId: "seed-user-tutor01",
        senderName: "Mariana Costa",
        content:
          "Oi equipe! Hoje vou buscar a Pipoca e o Paçoca por volta das 17h40, já deixei o aviso na portaria. Obrigada!",
        readByStaffAt: null,
        readByTutorAt: now,
      },
    ],
  });

  // 9B. Financeiro, Despesas e Folha (Mês Atual para Livro-Caixa e RH vivos)
  await prisma.ledgerEntry.createMany({
    data: [
      {
        id: "seed-ledger-tutor01-monthly",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        tutorId: "seed-tutor-01",
        dogId: "seed-dog-pipoca",
        category: "MONTHLY",
        description: "Mensalidade 3x/semana — Pipoca & Paçoca (10% desc. irmãos)",
        amount: 1615,
        referenceMonth: currentMonthSP,
        status: "PAID",
        paidAt: now,
        itemsBreakdown: [
          {
            category: "MONTHLY",
            label: "Mensalidade 3x/semana (1º cão integral)",
            dogName: "Pipoca",
            amount: 850,
          },
          {
            category: "MONTHLY",
            label: "Mensalidade 3x/semana (10% desc. irmãos)",
            dogName: "Paçoca",
            amount: 765,
          },
        ],
      },
      {
        id: "seed-ledger-tutor01-open-services",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        tutorId: "seed-tutor-01",
        dogId: "seed-dog-pacoca",
        category: "BATH",
        description: "Serviços extras — Banho + Petisco Natural",
        amount: 165,
        referenceMonth: currentMonthSP,
        status: "OPEN",
        itemsBreakdown: [
          {
            category: "BATH",
            label: "Banho + Tosa Higiênica",
            dogName: "Paçoca",
            amount: 85,
          },
          {
            category: "STORE",
            label: "Petisco Natural Desidratado (Loja)",
            dogName: "Pipoca",
            amount: 80,
          },
        ],
      },
      {
        id: "seed-ledger-tutor02-monthly",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        tutorId: "seed-tutor-02",
        dogId: "seed-dog-thor",
        category: "MONTHLY",
        description: "Mensalidade 5x/semana — Thor & Maya (10% desc. irmãos)",
        amount: 2280,
        referenceMonth: currentMonthSP,
        status: "PAID",
        paidAt: now,
        itemsBreakdown: [
          {
            category: "MONTHLY",
            label: "Mensalidade 5x/semana (1º cão integral)",
            dogName: "Thor",
            amount: 1200,
          },
          {
            category: "MONTHLY",
            label: "Mensalidade 5x/semana (10% desc. irmãos)",
            dogName: "Maya",
            amount: 1080,
          },
        ],
      },
      {
        id: "seed-ledger-tutor03-hotel",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        tutorId: "seed-tutor-03",
        dogId: "seed-dog-amora",
        category: "HOTEL",
        description: "Hospedagem Hotel — Amora (3 diárias)",
        amount: 420,
        referenceMonth: currentMonthSP,
        status: "OPEN",
        itemsBreakdown: [
          {
            category: "HOTEL",
            label: "3 diárias de Hotel (R$ 140,00/diária)",
            dogName: "Amora",
            quantity: 3,
            amount: 420,
          },
        ],
      },
    ],
  });

  await prisma.expenseEntry.createMany({
    data: [
      {
        id: "seed-expense-racao-1",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        description: "Compra de Petiscos Naturais e Tapetes Higiênicos",
        category: "Insumos Operacionais",
        supplierName: "PetDistribuidora SP",
        amount: 640,
        expenseDate: now,
        paymentMethod: "PIX",
        status: "PAID",
        createdByUserId: danyUser.id,
      },
      {
        id: "seed-expense-energia-1",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        description: "Conta de Energia Elétrica — Unidade Paulo Franco",
        category: "Infraestrutura",
        supplierName: "Enel SP",
        amount: 485.5,
        expenseDate: now,
        paymentMethod: "BOLETO",
        status: "PAID",
        createdByUserId: danyUser.id,
      },
    ],
  });

  await prisma.staffPayrollRecord.createMany({
    data: [
      {
        id: "seed-payroll-monitor-1",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        userId: monitorUser.id,
        referenceMonth: currentMonthSP,
        baseSalary: 2600,
        bonus: 250,
        deductions: 180,
        netAmount: 2670,
        pixKey: "lucas.monitor@happydog-homolog.com.br",
        status: "PAID",
        paidAt: now,
      },
      {
        id: "seed-payroll-banho-1",
        tenantId: tenant.id,
        branchId: pauloFranco.id,
        userId: banhoUser.id,
        referenceMonth: currentMonthSP,
        baseSalary: 2400,
        bonus: 320,
        deductions: 160,
        netAmount: 2560,
        pixKey: "carla.banho@happydog-homolog.com.br",
        status: "PENDING",
      },
    ],
  });

  // 10. Base de Conhecimento da assistente nescAU
  await prisma.nescauKnowledge.createMany({
    data: [
      {
        id: "seed-nescau-horarios",
        tenantId: tenant.id,
        branchId: null,
        category: "Horários",
        title: "Horário de funcionamento, entrada e retirada",
        content:
          "Funcionamos de segunda a sexta-feira das 07h30 às 19h00. Após as 19h00, há 10 minutos de tolerância antes da aplicação de taxa por bloco configurada na filial.",
        isActive: true,
      },
      {
        id: "seed-nescau-regras",
        tenantId: tenant.id,
        branchId: null,
        category: "Regras",
        title: "Vacinas obrigatórias e política de reposição",
        content:
          "Todos os cães devem estar com V10, Antirrábica, Gripe Canina, vermífugo e antipulgas em dia. Faltas avisadas com 24h de antecedência podem ser repostas no mês vigente.",
        isActive: true,
      },
      {
        id: "seed-nescau-adaptacao",
        tenantId: tenant.id,
        branchId: null,
        category: "Adaptação",
        title: "Como funciona a avaliação de adaptação",
        content:
          "Antes da matrícula fixa ou hospedagem, realizamos um dia de adaptação monitorado para avaliar sociabilidade, conforto no pátio e rotina alimentar, com relatório aprovado pela veterinária ou gerência.",
        isActive: true,
      },
    ],
  });

  console.log(
    `Seed HappyDog Homolog (${todaySP}) concluído: 2 filiais, 6 equipe, 10 tutores, 20 cães, 10 presentes hoje (6 Paulo Franco + 4 Camândulas), 2 banhos, 2 mensagens.`
  );
}

main()
  .catch((error) => {
    console.error("Erro ao executar seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
