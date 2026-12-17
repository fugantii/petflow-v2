#!/usr/bin/env node
/**
 * Suíte automatizada de testes de isolamento cross-tenant (PetFlow).
 *
 * Uso:
 *   ALLOW_ISOLATION_TEST=true TEST_BASE_URL=http://127.0.0.1:3000 npm run test:isolation
 *
 * Trava de segurança: recusa executar sem ALLOW_ISOLATION_TEST=true.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  dim: "\x1b[2m",
};

if (process.env.ALLOW_ISOLATION_TEST !== "true") {
  console.error(
    `${ANSI.red}${ANSI.bold}[ABORTADO]${ANSI.reset} Trava de segurança ativa: defina ${ANSI.cyan}ALLOW_ISOLATION_TEST=true${ANSI.reset} para executar a suíte cross-tenant.`
  );
  process.exit(1);
}

const BASE_URL = (process.env.TEST_BASE_URL || "http://127.0.0.1:3000").replace(
  /\/+$/,
  ""
);
const adminDatasourceUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
const prisma = new PrismaClient(
  adminDatasourceUrl ? { datasourceUrl: adminDatasourceUrl } : undefined
);

const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }

  ingest(headers) {
    const setCookies =
      typeof headers.getSetCookie === "function"
        ? headers.getSetCookie()
        : headers.get("set-cookie")
          ? [headers.get("set-cookie")]
          : [];

    for (const raw of setCookies) {
      if (!raw) continue;
      const firstPart = raw.split(";")[0];
      const eqIdx = firstPart.indexOf("=");
      if (eqIdx <= 0) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      if (val === "" || val === "deleted") {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
    }
  }

  headerValue() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
}

async function loginAs(email, password, tenantSlug) {
  const jar = new CookieJar();

  const csrfRes = await fetch(`${BASE_URL}/api/auth/csrf`, {
    method: "GET",
    redirect: "manual",
  });
  jar.ingest(csrfRes.headers);

  if (!csrfRes.ok) {
    throw new Error(
      `Falha ao obter CSRF token (${csrfRes.status}) em ${BASE_URL}/api/auth/csrf`
    );
  }
  const { csrfToken } = await csrfRes.json();

  const form = new URLSearchParams({
    csrfToken,
    email,
    password,
    tenantSlug,
    json: "true",
  });

  const loginRes = await fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: jar.headerValue(),
    },
    body: form.toString(),
    redirect: "manual",
  });
  jar.ingest(loginRes.headers);

  const sessionRes = await fetch(`${BASE_URL}/api/auth/session`, {
    method: "GET",
    headers: {
      Cookie: jar.headerValue(),
    },
  });
  const sessionData = await sessionRes.json().catch(() => null);
  if (!sessionData?.user?.email) {
    throw new Error(
      `Login falhou para ${email} (tenant=${tenantSlug}, status=${loginRes.status})`
    );
  }

  return jar;
}

async function createIsolatedTenantFixture(label, runId, passwordHash) {
  const suffix = `${label}-${runId}`;
  const slug = `audit-tenant-${suffix}`;
  const secretMarker = `SECRET_${label.toUpperCase()}_${runId}`;

  const tenant = await prisma.tenant.create({
    data: {
      name: `Audit Creche ${secretMarker}`,
      slug,
      plan: "PRO",
      isActive: true,
    },
  });

  const branch = await prisma.branch.create({
    data: {
      tenantId: tenant.id,
      name: `Filial ${secretMarker}`,
    },
  });

  const adminUser = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      name: `Admin ${secretMarker}`,
      email: `audit-admin-${suffix}@petflow.test`,
      passwordHash,
      role: "TENANT_ADMIN",
      jobRoles: ["ADMIN", "MANAGER"],
      allowedBranchIds: [branch.id],
      isActive: true,
    },
  });

  const tutorUser = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      name: `Tutor ${secretMarker}`,
      email: `audit-tutor-${suffix}@petflow.test`,
      passwordHash,
      role: "TUTOR",
      jobRoles: [],
      allowedBranchIds: [branch.id],
      isActive: true,
    },
  });

  const tutor = await prisma.tutor.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      userId: tutorUser.id,
      name: `Tutor ${secretMarker}`,
      email: tutorUser.email,
      phone: "11999990000",
    },
  });

  const coTutor = await prisma.coTutor.create({
    data: {
      tenantId: tenant.id,
      tutorId: tutor.id,
      name: `CoTutor ${secretMarker}`,
      email: `audit-cotutor-${suffix}@petflow.test`,
      phone: "11988880000",
      relationship: "Familiar",
      cpfMasked: "***.***.***-00",
    },
  });

  const dog = await prisma.dog.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      name: `Dog_${secretMarker}`,
      breed: "SRD",
      size: "MEDIUM",
      isActive: true,
    },
  });

  await prisma.dogTutorLink.create({
    data: {
      tenantId: tenant.id,
      dogId: dog.id,
      tutorId: tutor.id,
      isPrimary: true,
    },
  });

  const contract = await prisma.contract.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      tutorId: tutor.id,
      type: "INITIAL",
      title: `Contrato ${secretMarker}`,
      contentHtml: `<p>Contrato privado ${secretMarker}</p>`,
      monthlyAmount: 500,
      status: "PENDING_SIGNATURE",
    },
  });

  const invoice = await prisma.ledgerEntry.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      tutorId: tutor.id,
      dogId: dog.id,
      category: "MONTHLY",
      description: `Mensalidade ${secretMarker}`,
      amount: 500,
      referenceMonth: "2026-12",
      status: "OPEN",
      paymentProofUrl: TINY_PNG_DATA_URL,
      paymentProofStatus: "PENDING_REVIEW",
    },
  });

  const bath = await prisma.bathAppointment.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      dogId: dog.id,
      tutorId: tutor.id,
      scheduledDate: "2026-12-20",
      scheduledTime: "10:00",
      serviceType: "Banho Completo",
      price: 80,
      status: "SCHEDULED",
    },
  });

  const hotelReservation = await prisma.hotelReservation.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      dogId: dog.id,
      tutorId: tutor.id,
      checkInDate: new Date("2026-12-22T12:00:00Z"),
      checkOutDate: new Date("2026-12-24T12:00:00Z"),
      dailyRate: 140,
      status: "CONFIRMED",
    },
  });

  const attendance = await prisma.attendance.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      dogId: dog.id,
      date: "2026-12-17",
      modality: "DAYCARE",
      status: "PRESENT",
      checkInAt: new Date(),
    },
  });

  const insight = await prisma.nescauInsight.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      dedupeKey: `AUDIT_INSIGHT_${suffix}`,
      category: "BATH_RECURRENCE",
      severity: "OPPORTUNITY",
      title: `Insight ${secretMarker}`,
      summary: `Resumo privado ${secretMarker}`,
      suggestedMessage: `Mensagem ${secretMarker}`,
      actionType: "SEND_TUTOR_MESSAGE",
      dogId: dog.id,
      tutorId: tutor.id,
      status: "PENDING",
    },
  });

  const message = await prisma.message.create({
    data: {
      tenantId: tenant.id,
      branchId: branch.id,
      channel: "TUTOR_DIRECT",
      tutorId: tutor.id,
      senderUserId: tutorUser.id,
      senderName: tutor.name,
      content: `Mensagem privada ${secretMarker}`,
    },
  });

  return {
    slug,
    secretMarker,
    tenant,
    branch,
    adminUser,
    tutorUser,
    tutor,
    coTutor,
    dog,
    contract,
    invoice,
    bath,
    hotelReservation,
    attendance,
    insight,
    message,
  };
}

async function runTests() {
  const runId = crypto.randomBytes(4).toString("hex");
  const testPassword = `Audit@${runId}`;
  const passwordHash = await bcrypt.hash(testPassword, 10);

  let fixtureA = null;
  let fixtureB = null;
  const results = [];

  try {
    console.log(
      `${ANSI.cyan}${ANSI.bold}=== PetFlow Cross-Tenant Isolation Suite ===${ANSI.reset}`
    );
    console.log(`${ANSI.dim}Target: ${BASE_URL} | RunId: ${runId}${ANSI.reset}\n`);

    fixtureA = await createIsolatedTenantFixture("a", runId, passwordHash);
    fixtureB = await createIsolatedTenantFixture("b", runId, passwordHash);

    const adminJarA = await loginAs(
      fixtureA.adminUser.email,
      testPassword,
      fixtureA.slug
    );
    const tutorJarA = await loginAs(
      fixtureA.tutorUser.email,
      testPassword,
      fixtureA.slug
    );

    const bMarkers = [
      fixtureB.secretMarker,
      fixtureB.tenant.id,
      fixtureB.dog.id,
      fixtureB.tutor.id,
      fixtureB.contract.id,
      fixtureB.invoice.id,
      fixtureB.bath.id,
    ];

    async function assertBlocked(name, jar, path, init = {}) {
      const res = await fetch(`${BASE_URL}${path}`, {
        ...init,
        headers: {
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          ...(init.headers || {}),
          Cookie: jar.headerValue(),
        },
      });
      const text = await res.text();
      const statusOk = [401, 403, 404].includes(res.status);
      const leakedMarker = bMarkers.find((m) => text.includes(m));
      const passed = statusOk && !leakedMarker;

      results.push({
        name,
        status: res.status,
        passed,
        reason: !statusOk
          ? `Status inesperado ${res.status} (esperado 401/403/404)`
          : leakedMarker
            ? `Vazamento detectado: contém "${leakedMarker}"`
            : "Bloqueado sem vazamento",
      });
    }

    await assertBlocked(
      "Admin A -> Saudação aniversário cão B",
      adminJarA,
      `/api/dogs/${fixtureB.dog.id}/birthday-greeting`,
      { method: "POST" }
    );

    await assertBlocked(
      "Admin A -> Comprovante fatura B",
      adminJarA,
      `/api/finance/invoices/${fixtureB.invoice.id}/proof`,
      { method: "GET" }
    );

    await assertBlocked(
      "Tutor A -> Upload comprovante fatura B",
      tutorJarA,
      `/api/tutor/invoices/${fixtureB.invoice.id}/proof`,
      {
        method: "POST",
        body: JSON.stringify({ proofDataUrl: TINY_PNG_DATA_URL }),
      }
    );

    await assertBlocked(
      "Tutor A -> Assinar contrato B",
      tutorJarA,
      `/api/tutor/contracts/${fixtureB.contract.id}/sign`,
      {
        method: "POST",
        body: JSON.stringify({ accepted: true }),
      }
    );

    await assertBlocked(
      "Admin A -> Agendar banho para cão B",
      adminJarA,
      "/api/bath-appointments",
      {
        method: "POST",
        body: JSON.stringify({
          dogId: fixtureB.dog.id,
          scheduledDate: "2026-12-21",
          scheduledTime: "11:00",
          serviceName: "Banho Teste",
          price: 90,
        }),
      }
    );

    await assertBlocked(
      "Admin A -> Criar reserva hotel para tutor/cão B",
      adminJarA,
      "/api/hotel-reservations",
      {
        method: "POST",
        body: JSON.stringify({
          tutorId: fixtureB.tutor.id,
          dogIds: [fixtureB.dog.id],
          checkInDate: "2026-12-26",
          checkOutDate: "2026-12-28",
        }),
      }
    );

    await assertBlocked(
      "Admin A -> Revelar CPF co-tutor B",
      adminJarA,
      `/api/co-tutors/${fixtureB.coTutor.id}/cpf`,
      { method: "GET" }
    );

    await assertBlocked(
      "Admin A -> Dispensar insight nescAU B",
      adminJarA,
      `/api/nescau/insights/${fixtureB.insight.id}/dismiss`,
      { method: "POST" }
    );

    await assertBlocked(
      "Admin A -> Enviar insight nescAU B",
      adminJarA,
      `/api/nescau/insights/${fixtureB.insight.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ action: "dismiss" }),
      }
    );

    await assertBlocked(
      "Admin A -> Ficha check-in B",
      adminJarA,
      `/api/attendance/${fixtureB.attendance.id}/checkin-sheet`,
      { method: "GET" }
    );

    await assertBlocked(
      "Tutor A -> Ficha estadia B",
      tutorJarA,
      `/api/tutor/stays/${fixtureB.attendance.id}/checkin-sheet`,
      { method: "GET" }
    );

    await assertBlocked(
      "Admin A -> Rota Super-Admin overview",
      adminJarA,
      "/api/super-admin/billing/overview",
      { method: "GET" }
    );

    await assertBlocked(
      "Admin A -> Rota Super-Admin users",
      adminJarA,
      "/api/super-admin/users",
      { method: "GET" }
    );

    let failedCount = 0;
    for (const r of results) {
      const badge = r.passed
        ? `${ANSI.green}${ANSI.bold}PASS${ANSI.reset}`
        : `${ANSI.red}${ANSI.bold}FAIL${ANSI.reset}`;
      if (!r.passed) failedCount += 1;
      console.log(`  [${badge}] ${r.name} -> HTTP ${r.status} (${r.reason})`);
    }

    console.log(
      `\n${ANSI.bold}Resultado:${ANSI.reset} ${results.length - failedCount}/${results.length} passaram.`
    );

    if (failedCount > 0) {
      process.exitCode = 1;
    }
  } finally {
    const tenantIds = [fixtureA?.tenant?.id, fixtureB?.tenant?.id].filter(
      Boolean
    );
    if (tenantIds.length > 0) {
      await prisma.tenant
        .deleteMany({ where: { id: { in: tenantIds } } })
        .catch((err) => {
          console.error("Aviso ao limpar tenants temporários:", err);
        });
    }
    await prisma.$disconnect();
  }
}

runTests().catch((err) => {
  console.error(`${ANSI.red}[ERRO FATAL]${ANSI.reset}`, err);
  process.exit(1);
});
