# Auditoria Completa de Isolamento Multi-Tenant (`tenantId` / `branchId`) — PetFlow

**Data da auditoria:** 17/12/2026  
**Escopo:** App Router Next.js 15, Server Actions (`"use server"`), Route Handlers (`/api/**`), Server Components (`/dashboard/**`, `/tutor/**`, `/super-admin/**`), Auth.js v5 (`src/auth.ts`, `src/auth.config.ts`) e camada de domínio (`src/lib/**`).  
**Regra de integridade:** Nenhuma alteração realizada em `prisma/schema.prisma` ou em dados de homologação/produção.

---

## 1. Resumo Executivo & Volume Auditado

| Camada | Quantidade | Status |
| :--- | :---: | :--- |
| Rotas de API (`src/app/api/**/route.ts`) | **56** | Auditadas integralmente (headers de cache reforçados em 9 rotas) |
| Módulos de Server Actions (`src/app/actions/*.ts`) | **17** | Auditados integralmente (`requireScopedAuthContext()` / `requireAuthContext()` / `requireSuperAdminContext()`) |
| Páginas Dashboard (`src/app/dashboard/**/page.tsx`) | **24** | Auditadas integralmente |
| Páginas Portal do Tutor (`src/app/tutor/**/page.tsx`) | **2** | Auditadas integralmente |
| Páginas Super-Admin (`src/app/super-admin/**/page.tsx`) | **6** | Auditadas integralmente |
| Helpers & Domínio (`src/lib/*.ts`) | **31** | Auditados integralmente |
| **Total de arquivos auditados** | **136** | **Isolamento multi-tenant validado** |

### Principais conclusões
1. **Zero vazamento cross-tenant em queries Prisma:** Todas as consultas a dados de negócio em `prisma.*` filtram explicitamente por `tenantId` (e `branchId` onde aplicável) resolvido no servidor a partir da sessão autenticada via `resolveAuthContextOrNull()`, `requireAuthContext()`, `requireScopedAuthContext()` ou `requireSuperAdminContext()` (`src/lib/auth-context.ts`).
2. **Proteção anti-IDOR no Portal do Tutor e Operação:** Rotas `/api/tutor/**`, `tutor-portal-actions.ts`, `message-actions.ts` e `checkin-sheet.ts` derivam `tutorIds` e `dogIds` exclusivamente do `ctx.userId` + `ctx.tenantId` da sessão no banco (`Tutor` + `CoTutor` + `DogTutorLink`), ignorando ou validando qualquer ID vindo do cliente.
3. **Blindagem `nescAU` e LGPD:**
   - `src/app/api/nescau/chat/route.ts` e `src/app/api/inteligencia/executive-analysis/route.ts` filtram `Branch`, `NescauKnowledge` e `getNescauExecutiveSummary` estritamente por `ctx.tenantId` e `branch.id`, enviando ao modelo apenas indicadores agregados/anonimizados (sem CPF, e-mail, telefone ou faturas individuais).
   - `src/lib/nescau-proactive.ts` processa cada filial isoladamente por `(tenantId, branchId)` e usa `getFirstName` para saudações sem expor dados sensíveis em prompts.
4. **Blindagem `SUPER_ADMIN`:** Todas as rotas `/api/super-admin/**` e `src/app/actions/super-admin-actions.ts` validam `ctx.isSuperAdmin` / `role === "SUPER_ADMIN"` (e `requireSuperAdminContext()`).

---

## 2. Melhorias e Correções Aplicadas nesta Auditoria

Não foram encontradas queries de negócio sem escopo de `tenantId` em rotas autenticadas. Foram aplicadas **correções cirúrgicas de endurecimento (hardening)** de cache HTTP e renderização dinâmica em rotas sensíveis:

| Arquivo | Linha(s) | Achado | Correção Aplicada |
| :--- | :---: | :--- | :--- |
| `src/app/api/co-tutor-requests/[id]/cpf/route.ts` | L64-L70 | Resposta com CPF descriptografado possuía `force-dynamic`, mas sem header explícito `Cache-Control: private, no-store` | Adicionado `{ headers: { "Cache-Control": "private, no-store" } }` na resposta `NextResponse.json` |
| `src/app/api/co-tutors/[id]/cpf/route.ts` | L64-L70 | Resposta com CPF descriptografado possuía `force-dynamic`, mas sem header explícito `Cache-Control: private, no-store` | Adicionado `{ headers: { "Cache-Control": "private, no-store" } }` na resposta `NextResponse.json` |
| `src/app/api/finance/invoices/[id]/proof/route.ts` | L52-L65 | Resposta com `paymentProofUrl` de tutor não enviava `Cache-Control: private, no-store` | Adicionado `{ headers: { "Cache-Control": "private, no-store" } }` |
| `src/app/api/super-admin/billing/invoices/[id]/proof/route.ts` | L40-L48 | Resposta com `paymentProofUrl` SaaS não enviava `Cache-Control: private, no-store` | Adicionado `{ headers: { "Cache-Control": "private, no-store" } }` |
| `src/app/api/attendance/[attendanceId]/checkin-sheet/route.ts` | L110-L119 | Ficha operacional com dados médicos/emergência sem `Cache-Control: private, no-store` | Adicionado `headers: { "Cache-Control": "private, no-store" }` |
| `src/app/api/tutor/stays/[attendanceId]/checkin-sheet/route.ts` | L50-L53 | Ficha de hospedagem do tutor sem `Cache-Control: private, no-store` | Adicionado `headers: { "Cache-Control": "private, no-store" }` |
| `src/app/api/super-admin/users/route.ts` | L7 | Rota `GET`/`POST` de Super-Admins sem `export const dynamic = "force-dynamic"` explícito | Adicionado `export const dynamic = "force-dynamic";` |
| `src/app/api/tutor/invoices/[id]/proof/route.ts` | L12 | Rota de upload de comprovante sem `export const dynamic = "force-dynamic"` explícito | Adicionado `export const dynamic = "force-dynamic";` |
| `src/app/api/tutor/replacement-requests/route.ts` | L12 | Rota de solicitação de reposição sem `export const dynamic = "force-dynamic"` explícito | Adicionado `export const dynamic = "force-dynamic";` |

---

## 3. Rotas de Exceção Documentadas (Sem `tenantId` Fixo na Sessão)

| Fluxo / Rota | Motivo Legítimo | Controle de Segurança |
| :--- | :--- | :--- |
| `/login`, `/login/[slug]`, `/api/manifest`, `/api/manifest/[slug]` | Pré-autenticação e branding PWA por `slug` da unidade | Expõe apenas `name`, `slug` e `logoUrl` públicos de tenants ativos (`isActive: true`). |
| `/api/auth/[...nextauth]` e `loginAction` | Autenticação Auth.js v5 por e-mail/senha + validação opcional de `tenantSlug` | Senha validada com `bcrypt.compare`, bloqueio de contas/tenants inativos e rate-limit por IP. |
| `/redefinir-senha` e `resetPasswordWithTokenAction` | Redefinição de senha via token único de uso único | Token aleatório de 32 bytes, expiração de 24h, claim atômico com `updateMany` (`usedAt: null`) e rate-limit por IP. |
| `/apresentacao`, `/privacidade`, `/termos`, `/api/health` | Páginas institucionais públicas e healthcheck (`SELECT 1`) | Sem acesso a dados de negócio ou PII. |
| `/api/cron/nescau-daily` e `/api/cron/nescau-proactive` | Tarefas agendadas que iteram filiais ativas | Protegidas por header `Authorization: Bearer ${CRON_SECRET}`; cada filial é processada isoladamente por `(tenantId, branchId)`. |
| `/super-admin/**`, `/api/super-admin/**`, `super-admin-actions.ts` | Operação SaaS global da plataforma PetFlow | Exigem `role === "SUPER_ADMIN"` validado em sessão JWT + banco (`isSuperAdmin`). Modo Suporte exige cookies `HttpOnly` validados no servidor. |

---

## 4. Classificação das 29 Tabelas Prisma para Futuro RLS (PostgreSQL / Neon)

### (A) Tabelas com `tenantId` direto — **25 tabelas** (candidatas diretas a RLS por coluna `tenantId = current_setting('app.tenant_id', true)`)

| Tabela Prisma | Escopo Adicional | Observações para RLS |
| :--- | :--- | :--- |
| `Branch` | `id` (filial) | Policy direta por `tenantId`. |
| `User` | `tenantId String?` | **Atenção:** `tenantId` é `NULL` para usuários `SUPER_ADMIN`; policy deve permitir acesso próprio (`id = app.user_id`) ou bypass de `SUPER_ADMIN` no login/auth. |
| `Tutor` | `tenantId`, `branchId` | Policy direta por `tenantId`. |
| `CoTutor` | `tenantId`, `tutorId` | Policy direta por `tenantId`. |
| `CoTutorRequest` | `tenantId`, `branchId` | Policy direta por `tenantId`. |
| `Dog` | `tenantId`, `branchId` | Policy direta por `tenantId`. |
| `DogTutorLink` | `tenantId`, `dogId`, `tutorId` | Policy direta por `tenantId`. |
| `VaccineRecord` | `tenantId`, `dogId` | Policy direta por `tenantId`. |
| `Attendance` | `tenantId`, `branchId`, `dogId` | Policy direta por `tenantId`. |
| `StayMedicationItem` | `tenantId`, `branchId`, `attendanceId` | Policy direta por `tenantId`. |
| `StayMedicationDoseLog` | `tenantId`, `branchId`, `medicationItemId` | Policy direta por `tenantId`. |
| `HotelReservation` | `tenantId`, `branchId`, `dogId`, `tutorId` | Policy direta por `tenantId`. |
| `BathAppointment` | `tenantId`, `branchId`, `dogId`, `tutorId` | Policy direta por `tenantId`. |
| `PickupNotice` | `tenantId`, `branchId`, `tutorId` | Policy direta por `tenantId`. |
| `Contract` | `tenantId`, `branchId`, `tutorId` | Policy direta por `tenantId`. |
| `LedgerEntry` | `tenantId`, `branchId`, `tutorId` | Policy direta por `tenantId`. |
| `ExpenseEntry` | `tenantId`, `branchId` | Policy direta por `tenantId`. |
| `StaffPayrollRecord` | `tenantId`, `branchId`, `userId` | Policy direta por `tenantId`. |
| `StoreProduct` | `tenantId`, `branchId` | Policy direta por `tenantId`. |
| `Message` | `tenantId`, `branchId`, `tutorId?` | Policy direta por `tenantId`. |
| `NescauKnowledge` | `tenantId`, `branchId?` | Policy direta por `tenantId` (`branchId` opcional para regras globais da creche). |
| `NescauInsight` | `tenantId`, `branchId` | Policy direta por `tenantId`. |
| `ReplacementCredit` | `tenantId`, `branchId`, `dogId`, `tutorId` | Policy direta por `tenantId`. |
| `ReplacementRequest` | `tenantId`, `branchId`, `dogId`, `tutorId` | Policy direta por `tenantId`. |
| `SaasInvoice` | `tenantId` | Policy deve permitir leitura/upload pelo `TENANT_ADMIN` do mesmo `tenantId` e gestão total por `SUPER_ADMIN`. |

### (B) Tabelas filhas sem `tenantId` direto — **1 tabela**

| Tabela Prisma | Relação com Pai | Estratégia Recomendada para RLS |
| :--- | :--- | :--- |
| `PasswordResetToken` | `userId` -> `User.id` (`User.tenantId`) | Criar policy via `EXISTS (SELECT 1 FROM "User" u WHERE u.id = "PasswordResetToken"."userId" AND u."tenantId" = ...)` ou adicionar coluna `tenantId` denormalizada futuramente (lembrando que o fluxo público `/redefinir-senha` consulta por `token` antes do login). |

### (C) Tabelas Globais / SaaS / Auth — **3 tabelas**

| Tabela Prisma | Finalidade | Estratégia Recomendada para RLS |
| :--- | :--- | :--- |
| `Tenant` | Cadastro raiz das creches | Leitura restrita a `id = app.tenant_id` (ou busca pública mínima por `slug` no login/manifest) e gestão total por `SUPER_ADMIN`. |
| `PlatformBillingSettings` | Configurações PIX e cobrança SaaS do PetFlow | Acesso exclusivo `SUPER_ADMIN` (e leitura de PIX apenas quando exibido para pagamento de fatura SaaS do tenant). |
| `SaasExpense` | Despesas internas da operação PetFlow SaaS | Acesso 100% restrito a `SUPER_ADMIN`. |

---

## 5. Recomendações Pendentes de Atenção Manual

1. **Execução da suíte cross-tenant em homologação:** Rodar `ALLOW_ISOLATION_TEST=true npm run test:isolation` contra o servidor local/homologação (`TEST_BASE_URL=http://127.0.0.1:3000`) sempre que novas rotas `/api/**` forem adicionadas.
2. **Padronização de `ctx.isSuperAdmin`:** Em futuras revisões das rotas `/api/super-admin/billing/**` e `/api/super-admin/tenants/**`, manter apenas `if (!ctx.isSuperAdmin)` (que já exige `session.user.role === "SUPER_ADMIN"` e `user.role === "SUPER_ADMIN"` no banco).
3. **Ativação de RLS no Neon/PostgreSQL:** Quando for habilitar Row-Level Security no banco, utilizar `SET LOCAL app.tenant_id = ...` dentro de transações Prisma (`prisma.$transaction`) utilizando uma role de aplicação sem `BYPASSRLS`, mantendo uma role separada apenas para migrations e jobs cron.
