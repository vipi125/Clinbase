---
name: clinbase-database-engineering
description: Engenharia de banco de dados PostgreSQL, Drizzle ORM, migrations SQL incrementais, ENABLE/FORCE RLS, ActorContext, transações e Cloudflare Hyperdrive na CLINBASE. Usar ao alterar src/db/**, drizzle/migrations/** ou scripts de banco.
---

# CLINBASE — Database Engineering & Migration Runbook

Referências canônicas (ler apenas as seções pertinentes):
- `docs/architecture/DATABASE_SCHEMA.md`
- `docs/architecture/SYSTEM_ARCHITECTURE.md`
- `docs/architecture/TECHNICAL_DECISIONS.md` (ADRs de RLS, A1, Hyperdrive e roles)

## Regras Arquiteturais Inegociáveis

1. **Roles separadas:** `clinbase_migrator` (CLI/migrations), `clinbase_auth` (schema `auth` + acesso mínimo em `profiles`), `clinbase_app` (runtime da aplicação via Hyperdrive, `NOBYPASSRLS`). **Nunca** usar `DIRECT_DATABASE_URL` ou role privilegiada no Worker/runtime.
2. **RLS total e default-deny:** toda tabela criada em `public` deve ter `ENABLE ROW LEVEL SECURITY` e `FORCE ROW LEVEL SECURITY`, com políticas explicitando `TO clinbase_app` (ou `TO clinbase_auth` / `TO CURRENT_USER` quando documentado) — nunca `TO PUBLIC`.
3. **Zero `SECURITY DEFINER`:** proibido introduzir funções `SECURITY DEFINER` sem aprovação explícita e auditoria formal.
4. **ActorContext + transação:** todo acesso clínico passa por `withActorTransaction(actor, ...)` usando `set_config('app.actor_role', ..., true)` e `set_config('app.actor_id', ..., true)` dentro da mesma transação (compatível com Hyperdrive `caching.disabled = true`).
5. **Imutabilidade:** nunca enfraquecer triggers de imutabilidade em `content_versions` (`published_snapshot`), `audit_logs` ou `source_verification_logs`.
6. **Restrições do mecanismo A1 (`public.profiles`):** mutações de administradores usam `READ COMMITTED`; nunca fazer `SELECT ... FOR UPDATE` em `public.profiles` antes do advisory lock do A1.

## Runbook de Migration Segura

1. Verificar o próximo índice sequencial em `drizzle/migrations/meta/_journal.json` (nunca reutilizar prefixo numérico).
2. Atualizar `src/db/schema/*.ts` e escrever SQL incremental e idempotente (`IF NOT EXISTS`, `--> statement-breakpoint`) em `drizzle/migrations/NNNN_<descricao>.sql`.
3. Registrar o tag exato em `drizzle/migrations/meta/_journal.json` e na lista de verificação de `tests/unit/db-layer.test.ts`.
4. Executar validação estática imediata: `npm run qa:db-static`.
5. Aplicar somente em `dev`: `npm run db:migrate:dev` (nunca em `staging`/`production` sem autorização explícita).
6. Validar em banco real: `npm run qa:db-live` e `npm run test -- tests/unit/db-layer.test.ts`.
7. Atualizar apenas a seção correspondente em `docs/architecture/DATABASE_SCHEMA.md`.

## O que NÃO fazer

- Não desabilitar ou enfraquecer RLS para facilitar seeds ou ingestões.
- Não editar migrations já aplicadas em `clinbase_dev`; crie sempre uma nova migration incremental.
- Não importar `createServerVerifiedActorContext` fora da allowlist de `eslint.config.mjs`.
