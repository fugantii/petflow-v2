-- ============================================================================
-- PetFlow V2 — Script 2: Ativação de Row-Level Security (RLS) Fail-Closed
-- ============================================================================
-- Escopo: Todas as 29 tabelas físicas do schema Prisma (nomes exatos sem @@map;
--         colunas "id", "tenantId" e "userId" são do tipo TEXT / CUID).
--
-- Modelo de segurança (fail-closed):
--   - Sem `set_config('app.current_tenant_id', ..., true)` nem
--     `set_config('app.rls_bypass', 'on', true)`, `NULLIF(..., '')` retorna NULL
--     e todas as comparações retornam 0 linhas (e bloqueiam INSERT/UPDATE/DELETE).
--   - Compatível com PgBouncer / Neon Transaction Pooling usando `set_config(..., true)`.
-- ============================================================================

-- ============================================================================
-- 1. 24 TABELAS TENANT-SCOPED PADRÃO (FOR ALL: USING + WITH CHECK)
-- ============================================================================

-- 1.1 Branch
ALTER TABLE "Branch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Branch" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_branch ON "Branch";
CREATE POLICY tenant_isolation_branch ON "Branch"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.2 User
-- Observação: "User"."tenantId" é anulável para contas SUPER_ADMIN.
-- Em SQL, `NULL = '...'` resulta em UNKNOWN (falso), impedindo naturalmente
-- que qualquer tenant leia, altere ou exclua contas SUPER_ADMIN sem bypass.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_user ON "User";
CREATE POLICY tenant_isolation_user ON "User"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.3 Tutor
ALTER TABLE "Tutor" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Tutor" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_tutor ON "Tutor";
CREATE POLICY tenant_isolation_tutor ON "Tutor"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.4 CoTutor
ALTER TABLE "CoTutor" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CoTutor" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_co_tutor ON "CoTutor";
CREATE POLICY tenant_isolation_co_tutor ON "CoTutor"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.5 CoTutorRequest
ALTER TABLE "CoTutorRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CoTutorRequest" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_co_tutor_request ON "CoTutorRequest";
CREATE POLICY tenant_isolation_co_tutor_request ON "CoTutorRequest"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.6 Dog
ALTER TABLE "Dog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Dog" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_dog ON "Dog";
CREATE POLICY tenant_isolation_dog ON "Dog"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.7 DogTutorLink
ALTER TABLE "DogTutorLink" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DogTutorLink" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_dog_tutor_link ON "DogTutorLink";
CREATE POLICY tenant_isolation_dog_tutor_link ON "DogTutorLink"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.8 VaccineRecord
ALTER TABLE "VaccineRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "VaccineRecord" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_vaccine_record ON "VaccineRecord";
CREATE POLICY tenant_isolation_vaccine_record ON "VaccineRecord"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.9 Attendance
ALTER TABLE "Attendance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Attendance" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_attendance ON "Attendance";
CREATE POLICY tenant_isolation_attendance ON "Attendance"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.10 StayMedicationItem
ALTER TABLE "StayMedicationItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StayMedicationItem" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_stay_medication_item ON "StayMedicationItem";
CREATE POLICY tenant_isolation_stay_medication_item ON "StayMedicationItem"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.11 StayMedicationDoseLog
ALTER TABLE "StayMedicationDoseLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StayMedicationDoseLog" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_stay_medication_dose_log ON "StayMedicationDoseLog";
CREATE POLICY tenant_isolation_stay_medication_dose_log ON "StayMedicationDoseLog"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.12 HotelReservation
ALTER TABLE "HotelReservation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HotelReservation" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_hotel_reservation ON "HotelReservation";
CREATE POLICY tenant_isolation_hotel_reservation ON "HotelReservation"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.13 BathAppointment
ALTER TABLE "BathAppointment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BathAppointment" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_bath_appointment ON "BathAppointment";
CREATE POLICY tenant_isolation_bath_appointment ON "BathAppointment"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.14 PickupNotice
ALTER TABLE "PickupNotice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickupNotice" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_pickup_notice ON "PickupNotice";
CREATE POLICY tenant_isolation_pickup_notice ON "PickupNotice"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.15 Contract
ALTER TABLE "Contract" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Contract" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_contract ON "Contract";
CREATE POLICY tenant_isolation_contract ON "Contract"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.16 LedgerEntry
ALTER TABLE "LedgerEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LedgerEntry" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_ledger_entry ON "LedgerEntry";
CREATE POLICY tenant_isolation_ledger_entry ON "LedgerEntry"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.17 ExpenseEntry
ALTER TABLE "ExpenseEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExpenseEntry" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_expense_entry ON "ExpenseEntry";
CREATE POLICY tenant_isolation_expense_entry ON "ExpenseEntry"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.18 StaffPayrollRecord
ALTER TABLE "StaffPayrollRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StaffPayrollRecord" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_staff_payroll_record ON "StaffPayrollRecord";
CREATE POLICY tenant_isolation_staff_payroll_record ON "StaffPayrollRecord"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.19 StoreProduct
ALTER TABLE "StoreProduct" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StoreProduct" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_store_product ON "StoreProduct";
CREATE POLICY tenant_isolation_store_product ON "StoreProduct"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.20 Message
ALTER TABLE "Message" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Message" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_message ON "Message";
CREATE POLICY tenant_isolation_message ON "Message"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.21 NescauKnowledge
ALTER TABLE "NescauKnowledge" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NescauKnowledge" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_nescau_knowledge ON "NescauKnowledge";
CREATE POLICY tenant_isolation_nescau_knowledge ON "NescauKnowledge"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.22 NescauInsight
ALTER TABLE "NescauInsight" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NescauInsight" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_nescau_insight ON "NescauInsight";
CREATE POLICY tenant_isolation_nescau_insight ON "NescauInsight"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.23 ReplacementCredit
ALTER TABLE "ReplacementCredit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReplacementCredit" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_replacement_credit ON "ReplacementCredit";
CREATE POLICY tenant_isolation_replacement_credit ON "ReplacementCredit"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 1.24 ReplacementRequest
ALTER TABLE "ReplacementRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReplacementRequest" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_replacement_request ON "ReplacementRequest";
CREATE POLICY tenant_isolation_replacement_request ON "ReplacementRequest"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- ============================================================================
-- 2. SaasInvoice (POLICY DIVIDIDA — TENANT SÓ LÊ E ATUALIZA PRÓPRIA FATURA)
-- ============================================================================

ALTER TABLE "SaasInvoice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SaasInvoice" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saas_invoice_select ON "SaasInvoice";
CREATE POLICY saas_invoice_select ON "SaasInvoice"
  FOR SELECT
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

DROP POLICY IF EXISTS saas_invoice_update ON "SaasInvoice";
CREATE POLICY saas_invoice_update ON "SaasInvoice"
  FOR UPDATE
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

DROP POLICY IF EXISTS saas_invoice_insert ON "SaasInvoice";
CREATE POLICY saas_invoice_insert ON "SaasInvoice"
  FOR INSERT
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
  );

DROP POLICY IF EXISTS saas_invoice_delete ON "SaasInvoice";
CREATE POLICY saas_invoice_delete ON "SaasInvoice"
  FOR DELETE
  USING (
    current_setting('app.rls_bypass', true) = 'on'
  );

-- ============================================================================
-- 3. PasswordResetToken (ÚNICA FILHA SEM tenantId DIRETO — EXISTS NO PAI User)
-- ============================================================================

ALTER TABLE "PasswordResetToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PasswordResetToken" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_password_reset_token ON "PasswordResetToken";
CREATE POLICY tenant_isolation_password_reset_token ON "PasswordResetToken"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR EXISTS (
      SELECT 1 FROM "User" u
      WHERE u."id" = "PasswordResetToken"."userId"
        AND u."tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
    )
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR EXISTS (
      SELECT 1 FROM "User" u
      WHERE u."id" = "PasswordResetToken"."userId"
        AND u."tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
    )
  );

-- ============================================================================
-- 4. Tenant (TABELA DE TENANTS — SELECT/UPDATE DO PRÓPRIO TENANT; INSERT/DELETE SÓ BYPASS)
-- ============================================================================

ALTER TABLE "Tenant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Tenant" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_select ON "Tenant";
CREATE POLICY tenant_select ON "Tenant"
  FOR SELECT
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "id" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

DROP POLICY IF EXISTS tenant_update ON "Tenant";
CREATE POLICY tenant_update ON "Tenant"
  FOR UPDATE
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "id" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "id" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

DROP POLICY IF EXISTS tenant_insert ON "Tenant";
CREATE POLICY tenant_insert ON "Tenant"
  FOR INSERT
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
  );

DROP POLICY IF EXISTS tenant_delete ON "Tenant";
CREATE POLICY tenant_delete ON "Tenant"
  FOR DELETE
  USING (
    current_setting('app.rls_bypass', true) = 'on'
  );

-- ============================================================================
-- 5. PlatformBillingSettings e SaasExpense (EXCLUSIVAS DO SUPER-ADMIN)
-- ============================================================================

ALTER TABLE "PlatformBillingSettings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PlatformBillingSettings" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS super_admin_only_platform_billing_settings ON "PlatformBillingSettings";
CREATE POLICY super_admin_only_platform_billing_settings ON "PlatformBillingSettings"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
  );

ALTER TABLE "SaasExpense" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SaasExpense" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS super_admin_only_saas_expense ON "SaasExpense";
CREATE POLICY super_admin_only_saas_expense ON "SaasExpense"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
  );

-- ============================================================================
-- 6. LgpdAcceptanceLog e SaasCommercialDocument (LGPD & COMERCIAL SAAS)
-- ============================================================================

-- 6.1 LgpdAcceptanceLog (tenantId anulável apenas para SUPER_ADMIN)
ALTER TABLE "LgpdAcceptanceLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LgpdAcceptanceLog" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_lgpd_acceptance_log ON "LgpdAcceptanceLog";
CREATE POLICY tenant_isolation_lgpd_acceptance_log ON "LgpdAcceptanceLog"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR "tenantId" = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

-- 6.2 SaasCommercialDocument (exclusivo Super-Admin e rotas públicas com bypass controlado)
ALTER TABLE "SaasCommercialDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SaasCommercialDocument" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS super_admin_only_saas_commercial_document ON "SaasCommercialDocument";
CREATE POLICY super_admin_only_saas_commercial_document ON "SaasCommercialDocument"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
  );
