-- ============================================================================
-- PetFlow V2 — Script 3: Prova Real (Validação RLS) & Rollback Emergencial
-- ============================================================================
-- Como usar no Neon SQL Editor:
--   - Execute os blocos de teste 1 a 7 separadamente (ou em sequência) usando
--     `BEGIN; SET LOCAL ROLE petflow_app; ... ROLLBACK;` para não deixar estado
--     sujo ou alterações persistidas no banco.
--   - Substitua `<TENANT_A_ID>`, `<TENANT_B_ID>`, `<BRANCH_A_ID>`, `<BRANCH_B_ID>`,
--     `<DOG_B_ID>` e `<USER_B_ID>` por IDs reais de teste (ex.: em uma branch
--     preview do Neon).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Confirmar atributos de segurança da role `petflow_app`
-- Esperado: rolsuper = false, rolbypassrls = false, rolcanlogin = true
-- ----------------------------------------------------------------------------
SELECT
  rolname,
  rolsuper,
  rolinherit,
  rolcreaterole,
  rolcreatedb,
  rolcanlogin,
  rolbypassrls
FROM pg_roles
WHERE rolname = 'petflow_app';

-- Confirmar que todas as 29 tabelas estão com RLS habilitado e forçado:
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname NOT LIKE '_prisma_%'
ORDER BY c.relname;

-- ----------------------------------------------------------------------------
-- 2. Fail-closed sem `set_config` (deve retornar 0 linhas em todas)
-- ----------------------------------------------------------------------------
-- BEGIN;
-- SET LOCAL ROLE petflow_app;
-- SELECT count(*) AS dogs_sem_contexto FROM "Dog";
-- SELECT count(*) AS users_sem_contexto FROM "User";
-- SELECT count(*) AS invoices_sem_contexto FROM "SaasInvoice";
-- SELECT count(*) AS saas_expenses_sem_contexto FROM "SaasExpense";
-- ROLLBACK;

-- ----------------------------------------------------------------------------
-- 3. Contexto da Creche A: leitura restrita apenas à Creche A
-- ----------------------------------------------------------------------------
-- BEGIN;
-- SET LOCAL ROLE petflow_app;
-- SELECT set_config('app.current_tenant_id', '<TENANT_A_ID>', true);
-- SELECT set_config('app.rls_bypass', 'off', true);
--
-- SELECT "id", "tenantId", "name" FROM "Dog";
-- SELECT DISTINCT "tenantId" FROM "Dog"; -- Deve retornar apenas <TENANT_A_ID>
-- ROLLBACK;

-- ----------------------------------------------------------------------------
-- 4. Tentativa de leitura/UPDATE de registro da Creche B sob contexto da Creche A
-- Esperado: 0 linhas retornadas / UPDATE 0
-- ----------------------------------------------------------------------------
-- BEGIN;
-- SET LOCAL ROLE petflow_app;
-- SELECT set_config('app.current_tenant_id', '<TENANT_A_ID>', true);
-- SELECT set_config('app.rls_bypass', 'off', true);
--
-- SELECT * FROM "Dog" WHERE "tenantId" = '<TENANT_B_ID>';
-- UPDATE "Dog" SET "name" = 'InvasaoTeste' WHERE "id" = '<DOG_B_ID>';
-- ROLLBACK;

-- ----------------------------------------------------------------------------
-- 5. Tentativa de INSERT em "Dog" com tenantId da Creche B sob contexto da Creche A
-- Esperado: ERRO `new row violates row-level security policy for table "Dog"`
-- ----------------------------------------------------------------------------
-- BEGIN;
-- SET LOCAL ROLE petflow_app;
-- SELECT set_config('app.current_tenant_id', '<TENANT_A_ID>', true);
-- SELECT set_config('app.rls_bypass', 'off', true);
--
-- INSERT INTO "Dog" ("id", "tenantId", "branchId", "name", "breed")
-- VALUES ('rls_test_dog_cross', '<TENANT_B_ID>', '<BRANCH_B_ID>', 'CrossTenantDog', 'SRD');
-- ROLLBACK;

-- ----------------------------------------------------------------------------
-- 6. Tentativa de INSERT em "SaasInvoice" e SELECT em "SaasExpense" sob Creche A
-- Esperado:
--   - INSERT em "SaasInvoice" -> ERRO de violação de policy (`WITH CHECK`)
--   - SELECT em "SaasExpense" -> 0 linhas
-- ----------------------------------------------------------------------------
-- BEGIN;
-- SET LOCAL ROLE petflow_app;
-- SELECT set_config('app.current_tenant_id', '<TENANT_A_ID>', true);
-- SELECT set_config('app.rls_bypass', 'off', true);
--
-- SELECT count(*) AS saas_expenses_visiveis FROM "SaasExpense";
--
-- INSERT INTO "SaasInvoice" ("id", "tenantId", "referenceMonth", "description", "amount", "dueDate", "updatedAt")
-- VALUES ('rls_test_inv', '<TENANT_A_ID>', '2026-12', 'Tentativa indevida', 100, now(), now());
-- ROLLBACK;

-- ----------------------------------------------------------------------------
-- 7. Confirmar que PasswordResetToken sem bypass não expõe tokens de outra creche
-- Esperado: 0 linhas para tokens de usuários da Creche B
-- ----------------------------------------------------------------------------
-- BEGIN;
-- SET LOCAL ROLE petflow_app;
-- SELECT set_config('app.current_tenant_id', '<TENANT_A_ID>', true);
-- SELECT set_config('app.rls_bypass', 'off', true);
--
-- SELECT prt.*
-- FROM "PasswordResetToken" prt
-- WHERE prt."userId" = '<USER_B_ID>';
-- ROLLBACK;

-- ============================================================================
-- 8. ROLLBACK EMERGENCIAL (DESATIVAR RLS NAS 29 TABELAS)
-- ============================================================================
-- Execute apenas como role dona (neondb_owner) em caso de emergência operacional.
--
-- ALTER TABLE "Branch" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "User" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "Tutor" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "CoTutor" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "CoTutorRequest" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "Dog" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "DogTutorLink" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "VaccineRecord" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "Attendance" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "StayMedicationItem" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "StayMedicationDoseLog" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "HotelReservation" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "BathAppointment" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "PickupNotice" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "Contract" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "LedgerEntry" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "ExpenseEntry" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "StaffPayrollRecord" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "StoreProduct" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "Message" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "NescauKnowledge" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "NescauInsight" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "ReplacementCredit" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "ReplacementRequest" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "SaasInvoice" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "PasswordResetToken" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "Tenant" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "PlatformBillingSettings" DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE "SaasExpense" DISABLE ROW LEVEL SECURITY;
