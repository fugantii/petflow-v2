# AGENTS.md — Constituição Anti-Alucinação do PetFlow V2

Este arquivo define regras obrigatórias e inegociáveis para qualquer pessoa ou agente de IA que alterar este repositório.

---

## 1. Marca Oficial Única
- A marca oficial do sistema é **PetFlow**.
- A assistente virtual oficial é **nescAU**.
- **Nunca** utilizar nomes antigos, apelidos legados ou variações de marca em textos, comentários, metadados ou componentes.

---

## 2. Isolamento Multi-Tenant e Filiais (`tenantId` / `branchId`)
- Todas as queries de dados de negócio no banco (`prisma.*`) **devem** filtrar explicitamente por `tenantId` e `branchId` obtidos no servidor via helper central `requireAuthContext()` (`src/lib/auth-context.ts`).
- **Nunca** confiar em `tenantId`, `branchId`, `userId` ou `tutorId` enviados pelo frontend sem validar o pertencimento ao contexto autenticado da sessão.
- Apenas usuários com role `SUPER_ADMIN` podem operar sem `tenantId` fixo (com auditoria explícita).
- **Row-Level Security (RLS no Neon/PostgreSQL):** Após a ativação da role `petflow_app` e das policies em `prisma/rls/`, todas as queries de negócio com `tenantId` devem ser executadas via `withTenantRls(tenantId, fn)` (`src/lib/db-rls.ts`), e fluxos globais/pré-login/Super-Admin estritamente autorizados via `withPlatformRls(reason, fn)`. Toda nova tabela criada no `prisma/schema.prisma` deve incluir `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY` e suas policies na própria migration.

---

## 3. Proibido Duplicar Componentes
- **Nunca** criar arquivos paralelos como `*-v2.tsx`, `*-new.tsx`, `*-old.tsx`, `*-copy.tsx`.
- Sempre editar diretamente o componente real importado pela rota (`page.tsx`).

---

## 4. Rotas Públicas Explícitas no Auth.js
- No callback `authorized` de `src/auth.config.ts`, as rotas abaixo devem **SEMPRE** retornar `true` sem exigir autenticação:
  - `/login` e `/login/*`
  - `/redefinir-senha` e `/redefinir-senha/*`
  - `/apresentacao` e `/apresentacao/*`
  - `/privacidade`
  - `/termos`
  - `/api/health`
  - `/api/auth/*` (rotas internas do Auth.js)

---

## 5. Renderização de Logos (`logoUrl`)
- Logos podem ser verticais ou horizontais (ex.: HappyDog possui proporção vertical `278x492px`).
- **Sempre** renderizar `logoUrl` usando `object-contain` (por exemplo: `className="h-24 w-auto max-w-[180px] object-contain"`).
- **Nunca** usar `object-cover` em caixas quadradas para logos de tenant, sob risco de cortar a identidade visual.

---

## 6. Saudação de Usuário
- Sempre utilizar o helper `formatDisplayGreetingName(name)` (`src/lib/format.ts`) para exibir saudações ao usuário logado.
- A função preserva pronomes de tratamento (`Dra. Camila`, `Dr. João`, `Sr.`, `Sra.`) e **nunca** utiliza emoji de mãozinha (`👋`).

---

## 7. Tema Padrão Sépia Acolhedor
- Fundo principal: `#FAF6F0`
- Superfície de cards: `#FFFFFF`
- Destaque primário: `#7C4A21`
- Texto principal: `#3E2723`
- Bordas suaves / tons secundários coerentes com a paleta sépia (ex.: `#E8DDD0`, `#6D4C41`).

---

## 8. Validação Obrigatória Antes de Finalizar Qualquer Tarefa
- Antes de concluir qualquer alteração neste repositório, executar obrigatoriamente:
  ```bash
  npx tsc --noEmit && npm run build
  ```
- Não finalizar com erros de tipagem ou de build.
