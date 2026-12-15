import bcrypt from "bcryptjs";
import {
  AttendanceModality,
  AttendanceStatus,
  DogSize,
  HotelReservationStatus,
  PlanType,
  PrismaClient,
  UserRole,
} from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const superAdminHash = await bcrypt.hash("PetFlow@2026", 10);
  const staffDefaultHash = await bcrypt.hash("HappyDog@2026", 10);
  const tutorDefaultHash = await bcrypt.hash("Tutor@2026", 10);

  // 1. Super-Admin global (tenantId = null)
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
    },
  });

  // 2. Tenant HappyDog Homolog
  const tenant = await prisma.tenant.upsert({
    where: { slug: "happydog-homolog" },
    update: {
      name: "HappyDog Homolog",
      plan: PlanType.PRO,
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
    },
    create: {
      id: "seed-tenant-happydog",
      name: "HappyDog Homolog",
      slug: "happydog-homolog",
      plan: PlanType.PRO,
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
    },
  });

  // 3. Filiais HappyDog (Paulo Franco) e HappyDoguinhos (Camândulas)
  const branchPauloFranco = await prisma.branch.upsert({
    where: { id: "seed-branch-paulo-franco" },
    update: {
      tenantId: tenant.id,
      name: "HappyDog (Paulo Franco)",
      address: "Rua Paulo Franco, São Paulo - SP",
      closingTime: "19:00",
      breakfastTime: "08:30",
      lunchTime: "12:00",
      dinnerTime: "18:00",
      maxDaycareCapacity: 35,
      maxHotelCapacity: 18,
    },
    create: {
      id: "seed-branch-paulo-franco",
      tenantId: tenant.id,
      name: "HappyDog (Paulo Franco)",
      address: "Rua Paulo Franco, São Paulo - SP",
      closingTime: "19:00",
      breakfastTime: "08:30",
      lunchTime: "12:00",
      dinnerTime: "18:00",
      maxDaycareCapacity: 35,
      maxHotelCapacity: 18,
    },
  });

  const branchCamandulas = await prisma.branch.upsert({
    where: { id: "seed-branch-camandulas" },
    update: {
      tenantId: tenant.id,
      name: "HappyDoguinhos (Camândulas)",
      address: "Rua Camândulas, São Paulo - SP",
      closingTime: "19:00",
      breakfastTime: "08:30",
      lunchTime: "12:00",
      dinnerTime: "18:00",
      maxDaycareCapacity: 25,
      maxHotelCapacity: 12,
    },
    create: {
      id: "seed-branch-camandulas",
      tenantId: tenant.id,
      name: "HappyDoguinhos (Camândulas)",
      address: "Rua Camândulas, São Paulo - SP",
      closingTime: "19:00",
      breakfastTime: "08:30",
      lunchTime: "12:00",
      dinnerTime: "18:00",
      maxDaycareCapacity: 25,
      maxHotelCapacity: 12,
    },
  });

  const bothBranchIds = [branchPauloFranco.id, branchCamandulas.id];

  // 4. Sócias (Teila, Dany, Dra. Camila) e Funcionários (Lucas, Carla)
  const staffSeed = [
    {
      id: "seed-user-teila",
      name: "Teila",
      email: "teila@happydog.com.br",
      role: UserRole.TENANT_ADMIN,
      jobRoles: ["ADMIN", "MANAGER"],
      allowedBranchIds: bothBranchIds,
    },
    {
      id: "seed-user-dany",
      name: "Dany",
      email: "dany@happydog.com.br",
      role: UserRole.TENANT_ADMIN,
      jobRoles: ["ADMIN", "MANAGER"],
      allowedBranchIds: bothBranchIds,
    },
    {
      id: "seed-user-camila",
      name: "Dra. Camila",
      email: "camila@happydog.com.br",
      role: UserRole.TENANT_ADMIN,
      jobRoles: ["ADMIN", "VET"],
      allowedBranchIds: bothBranchIds,
    },
    {
      id: "seed-user-lucas",
      name: "Lucas",
      email: "lucas@happydog.com.br",
      role: UserRole.STAFF,
      jobRoles: ["MONITOR"],
      allowedBranchIds: [branchPauloFranco.id],
    },
    {
      id: "seed-user-carla",
      name: "Carla",
      email: "carla@happydog.com.br",
      role: UserRole.STAFF,
      jobRoles: ["BATHER"],
      allowedBranchIds: [branchCamandulas.id],
    },
  ];

  for (const member of staffSeed) {
    await prisma.user.upsert({
      where: { email: member.email },
      update: {
        tenantId: tenant.id,
        name: member.name,
        passwordHash: staffDefaultHash,
        role: member.role,
        jobRoles: member.jobRoles,
        allowedBranchIds: member.allowedBranchIds,
        isActive: true,
      },
      create: {
        id: member.id,
        tenantId: tenant.id,
        name: member.name,
        email: member.email,
        passwordHash: staffDefaultHash,
        role: member.role,
        jobRoles: member.jobRoles,
        allowedBranchIds: member.allowedBranchIds,
        isActive: true,
      },
    });
  }

  // 5. 4 Tutores com cães de exemplo
  const tutorConfigs = [
    {
      userId: "seed-user-tutor-1",
      tutorId: "seed-tutor-1",
      branchId: branchPauloFranco.id,
      name: "Mariana Costa",
      email: "mariana.costa@exemplo.com.br",
      phone: "(11) 99111-1001",
    },
    {
      userId: "seed-user-tutor-2",
      tutorId: "seed-tutor-2",
      branchId: branchPauloFranco.id,
      name: "Rafael Almeida",
      email: "rafael.almeida@exemplo.com.br",
      phone: "(11) 99222-2002",
    },
    {
      userId: "seed-user-tutor-3",
      tutorId: "seed-tutor-3",
      branchId: branchPauloFranco.id,
      name: "Juliana Ferreira",
      email: "juliana.ferreira@exemplo.com.br",
      phone: "(11) 99333-3003",
    },
    {
      userId: "seed-user-tutor-4",
      tutorId: "seed-tutor-4",
      branchId: branchCamandulas.id,
      name: "Bruno Oliveira",
      email: "bruno.oliveira@exemplo.com.br",
      phone: "(11) 99444-4004",
    },
  ];

  for (const t of tutorConfigs) {
    const tutorUser = await prisma.user.upsert({
      where: { email: t.email },
      update: {
        tenantId: tenant.id,
        name: t.name,
        passwordHash: tutorDefaultHash,
        phone: t.phone,
        role: UserRole.TUTOR,
        jobRoles: [],
        allowedBranchIds: [t.branchId],
        isActive: true,
      },
      create: {
        id: t.userId,
        tenantId: tenant.id,
        name: t.name,
        email: t.email,
        passwordHash: tutorDefaultHash,
        phone: t.phone,
        role: UserRole.TUTOR,
        jobRoles: [],
        allowedBranchIds: [t.branchId],
        isActive: true,
      },
    });

    await prisma.tutor.upsert({
      where: { id: t.tutorId },
      update: {
        tenantId: tenant.id,
        branchId: t.branchId,
        userId: tutorUser.id,
        name: t.name,
        email: t.email,
        phone: t.phone,
      },
      create: {
        id: t.tutorId,
        tenantId: tenant.id,
        branchId: t.branchId,
        userId: tutorUser.id,
        name: t.name,
        email: t.email,
        phone: t.phone,
      },
    });
  }

  // Cães: Pipoca & Paçoca (irmãos), Amora (Hotel), Thor (Creche), Mel (Camândulas)
  const dogsSeed = [
    {
      id: "seed-dog-pipoca",
      branchId: branchPauloFranco.id,
      tutorId: "seed-tutor-1",
      name: "Pipoca",
      breed: "Spitz Alemão",
      size: DogSize.SMALL,
      hasBreakfast: true,
      hasLunch: true,
      hasDinner: false,
      fixedWeekdays: [1, 3, 5],
      feedingInstructions: "Ração super premium grãos pequenos (80g).",
    },
    {
      id: "seed-dog-pacoca",
      branchId: branchPauloFranco.id,
      tutorId: "seed-tutor-1",
      name: "Paçoca",
      breed: "Dachshund",
      size: DogSize.SMALL,
      hasBreakfast: true,
      hasLunch: true,
      hasDinner: false,
      fixedWeekdays: [1, 3, 5],
      feedingInstructions: "Comer separado da Pipoca para controlar ritmo.",
    },
    {
      id: "seed-dog-amora",
      branchId: branchPauloFranco.id,
      tutorId: "seed-tutor-2",
      name: "Amora",
      breed: "Golden Retriever",
      size: DogSize.LARGE,
      hasBreakfast: true,
      hasLunch: true,
      hasDinner: true,
      fixedWeekdays: [],
      feedingInstructions: "Dieta normal, 200g por refeição.",
    },
    {
      id: "seed-dog-thor",
      branchId: branchPauloFranco.id,
      tutorId: "seed-tutor-3",
      name: "Thor",
      breed: "Bulldog Francês",
      size: DogSize.MEDIUM,
      hasBreakfast: false,
      hasLunch: true,
      hasDinner: false,
      fixedWeekdays: [2, 4],
      allergies: "Frango",
      feedingInstructions: "Somente ração hipoalergênica de salmão.",
    },
    {
      id: "seed-dog-mel",
      branchId: branchCamandulas.id,
      tutorId: "seed-tutor-4",
      name: "Mel",
      breed: "Poodle Toy",
      size: DogSize.SMALL,
      hasBreakfast: false,
      hasLunch: true,
      hasDinner: false,
      fixedWeekdays: [1, 2, 4, 5],
      feedingInstructions: "Água fresca sempre disponível.",
    },
  ];

  for (const d of dogsSeed) {
    await prisma.dog.upsert({
      where: { id: d.id },
      update: {
        tenantId: tenant.id,
        branchId: d.branchId,
        name: d.name,
        breed: d.breed,
        size: d.size,
        hasBreakfast: d.hasBreakfast,
        hasLunch: d.hasLunch,
        hasDinner: d.hasDinner,
        fixedWeekdays: d.fixedWeekdays,
        allergies: d.allergies ?? null,
        feedingInstructions: d.feedingInstructions ?? null,
        isActive: true,
      },
      create: {
        id: d.id,
        tenantId: tenant.id,
        branchId: d.branchId,
        name: d.name,
        breed: d.breed,
        size: d.size,
        hasBreakfast: d.hasBreakfast,
        hasLunch: d.hasLunch,
        hasDinner: d.hasDinner,
        fixedWeekdays: d.fixedWeekdays,
        allergies: d.allergies ?? null,
        feedingInstructions: d.feedingInstructions ?? null,
        isActive: true,
      },
    });

    await prisma.dogTutorLink.upsert({
      where: {
        dogId_tutorId: {
          dogId: d.id,
          tutorId: d.tutorId,
        },
      },
      update: {
        tenantId: tenant.id,
        isPrimary: true,
      },
      create: {
        tenantId: tenant.id,
        dogId: d.id,
        tutorId: d.tutorId,
        isPrimary: true,
      },
    });
  }

  // Reserva de Hotel ativa para Amora
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const inThreeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

  await prisma.hotelReservation.upsert({
    where: { id: "seed-hotel-amora" },
    update: {
      tenantId: tenant.id,
      branchId: branchPauloFranco.id,
      dogId: "seed-dog-amora",
      tutorId: "seed-tutor-2",
      checkInDate: now,
      checkOutDate: inThreeDays,
      dailyRate: 140.0,
      status: HotelReservationStatus.CHECKED_IN,
      notes: "Amora hospedada no Hotel com manta trazida pelo tutor.",
    },
    create: {
      id: "seed-hotel-amora",
      tenantId: tenant.id,
      branchId: branchPauloFranco.id,
      dogId: "seed-dog-amora",
      tutorId: "seed-tutor-2",
      checkInDate: now,
      checkOutDate: inThreeDays,
      dailyRate: 140.0,
      status: HotelReservationStatus.CHECKED_IN,
      notes: "Amora hospedada no Hotel com manta trazida pelo tutor.",
    },
  });

  // Presenças de hoje para Thor (Creche) e Amora (Hotel)
  const today = now.toISOString().slice(0, 10);

  await prisma.attendance.upsert({
    where: { id: "seed-attendance-thor-today" },
    update: {
      tenantId: tenant.id,
      branchId: branchPauloFranco.id,
      dogId: "seed-dog-thor",
      date: today,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.PRESENT,
      checkInAt: now,
      breakfastEnabled: false,
      lunchEnabled: true,
      dinnerEnabled: false,
    },
    create: {
      id: "seed-attendance-thor-today",
      tenantId: tenant.id,
      branchId: branchPauloFranco.id,
      dogId: "seed-dog-thor",
      date: today,
      modality: AttendanceModality.DAYCARE,
      status: AttendanceStatus.PRESENT,
      checkInAt: now,
      breakfastEnabled: false,
      lunchEnabled: true,
      dinnerEnabled: false,
    },
  });

  await prisma.attendance.upsert({
    where: { id: "seed-attendance-amora-today" },
    update: {
      tenantId: tenant.id,
      branchId: branchPauloFranco.id,
      dogId: "seed-dog-amora",
      date: today,
      modality: AttendanceModality.HOTEL,
      status: AttendanceStatus.PRESENT,
      checkInAt: now,
      breakfastEnabled: true,
      lunchEnabled: true,
      dinnerEnabled: true,
    },
    create: {
      id: "seed-attendance-amora-today",
      tenantId: tenant.id,
      branchId: branchPauloFranco.id,
      dogId: "seed-dog-amora",
      date: today,
      modality: AttendanceModality.HOTEL,
      status: AttendanceStatus.PRESENT,
      checkInAt: now,
      breakfastEnabled: true,
      lunchEnabled: true,
      dinnerEnabled: true,
    },
  });

  // Também garante uma reserva futura de referência sem duplicar
  await prisma.hotelReservation.upsert({
    where: { id: "seed-hotel-pipoca-future" },
    update: {
      tenantId: tenant.id,
      branchId: branchPauloFranco.id,
      dogId: "seed-dog-pipoca",
      tutorId: "seed-tutor-1",
      checkInDate: tomorrow,
      checkOutDate: inThreeDays,
      dailyRate: 120.0,
      status: HotelReservationStatus.CONFIRMED,
      notes: "Reserva confirmada para fim de semana.",
    },
    create: {
      id: "seed-hotel-pipoca-future",
      tenantId: tenant.id,
      branchId: branchPauloFranco.id,
      dogId: "seed-dog-pipoca",
      tutorId: "seed-tutor-1",
      checkInDate: tomorrow,
      checkOutDate: inThreeDays,
      dailyRate: 120.0,
      status: HotelReservationStatus.CONFIRMED,
      notes: "Reserva confirmada para fim de semana.",
    },
  });

  // Base de conhecimento inicial da nescAU
  const nescauSeedItems = [
    {
      id: "seed-nescau-horarios",
      category: "Horários",
      title: "Horário de funcionamento, entrada e retirada",
      content:
        "Funcionamos de segunda a sexta-feira das 07h30 às 19h00. Recomendamos a chegada até 09h30 para aproveitamento das atividades. Após as 19h00, aplica-se taxa de tolerância por bloco configurado na filial.",
    },
    {
      id: "seed-nescau-regras",
      category: "Regras",
      title: "Vacinas obrigatórias e política de faltas/reposição",
      content:
        "Todos os cães devem estar com V8/V10, Antirrábica, Gripe Canina, vermífugo e antipulgas em dia. Faltas comunicadas com pelo menos 24h de antecedência podem ser repostas dentro do mesmo mês mediante disponibilidade da filial.",
    },
    {
      id: "seed-nescau-adaptacao",
      category: "Adaptação",
      title: "Como funciona a avaliação de adaptação",
      content:
        "Antes da matrícula fixa ou hospedagem, realizamos um período de adaptação monitorado para avaliar sociabilidade, conforto no pátio e rotina alimentar, com relatório aprovado pela veterinária ou gerência.",
    },
  ];

  for (const item of nescauSeedItems) {
    await prisma.nescauKnowledge.upsert({
      where: { id: item.id },
      update: {
        tenantId: tenant.id,
        branchId: null,
        category: item.category,
        title: item.title,
        content: item.content,
        isActive: true,
      },
      create: {
        id: item.id,
        tenantId: tenant.id,
        branchId: null,
        category: item.category,
        title: item.title,
        content: item.content,
        isActive: true,
      },
    });
  }

  console.log("Seed HappyDog Homolog concluido com sucesso.");
}

main()
  .catch((error) => {
    console.error("Erro ao executar seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
