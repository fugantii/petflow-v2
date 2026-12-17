-- ============================================================================
-- PetFlow V2 — Script 1: Criação da Role Restrita da Aplicação (petflow_app)
-- ============================================================================
-- ATENÇÃO / AVISO CRÍTICO PARA FUTURAS MIGRATIONS:
--   1. Este script deve ser executado manualmente pela role dona do banco
--      (ex.: neondb_owner) no Neon, ANTES de virar a DATABASE_URL na Vercel.
--   2. Toda NOVA tabela criada no futuro em migrations (Prisma Migrate / SQL)
--      NÃO terá Row-Level Security ativo por padrão. É OBRIGATÓRIO incluir
--      `ALTER TABLE "NovaTabela" ENABLE ROW LEVEL SECURITY;`,
--      `ALTER TABLE "NovaTabela" FORCE ROW LEVEL SECURITY;` e suas respectivas
--      policies na própria migration de criação da tabela.
--   3. Substitua o placeholder `TROQUE_POR_SENHA_FORTE_ALFANUMERICA` por uma
--      senha forte gerada aleatoriamente antes de executar este script.
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petflow_app') THEN
    CREATE ROLE petflow_app
      WITH LOGIN
      NOINHERIT
      NOBYPASSRLS
      NOCREATEDB
      NOCREATEROLE
      PASSWORD 'TROQUE_POR_SENHA_FORTE_ALFANUMERICA';
  END IF;
END
$$;

-- Garante que a role não tenha superuser nem bypassrls mesmo se já existia
ALTER ROLE petflow_app
  WITH LOGIN NOINHERIT NOBYPASSRLS NOCREATEDB NOCREATEROLE;

-- Concede acesso mínimo necessário ao schema public (sem CREATE / DDL)
GRANT USAGE ON SCHEMA public TO petflow_app;

-- Permissões DML nas tabelas existentes (sem TRUNCATE, REFERENCES ou TRIGGER)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO petflow_app;

-- Permissões nas sequences existentes (ex.: caso alguma tabela futura use serial/identity)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO petflow_app;

-- Privilégios padrão para futuras tabelas e sequences criadas pela role executora
-- (ex.: neondb_owner ao rodar `prisma migrate deploy` via DIRECT_URL)
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO petflow_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO petflow_app;
