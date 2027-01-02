---
name: clinbase-security-audit
description: Auditoria técnica de segurança da CLINBASE cobrindo autenticação Better Auth, RBAC, FORCE RLS, isolamento multi-usuário, IDOR, SSRF, zero-PHI na prescrição e proteção de endpoints. Usar antes de aprovar mudanças em auth, APIs, RLS ou dados sensíveis.
---

# CLINBASE — Security Audit & Review Runbook

Referências canônicas: `docs/architecture/SYSTEM_ARCHITECTURE.md`, `docs/testing/TEST_STRATEGY.md` e `docs/architecture/TECHNICAL_DECISIONS.md`.

## Checklist Objetivo de Revisão

1. **Identidade e Sessão (`src/auth/**`):**
   - `getServerActorContext()` / `getActorContext()` resolve papel exclusivamente de `public.profiles` no servidor; nenhum header/body/query do cliente pode definir `actor_id` ou `role`.
   - `createServerVerifiedActorContext` bloqueado fora de `src/auth/**` e allowlist restrita de `eslint.config.mjs`.
2. **RLS e Isolamento de Dados:**
   - Rodar `npm run qa:db-static` e `npm run qa:db-live` (comprova `ENABLE/FORCE RLS` em 100% das tabelas `public`, default-deny com role inválida, `anon` sem acesso a rascunhos, quarentena ou logs internos).
   - Endpoints `POST`/`PATCH`/`DELETE` validam papel no servidor **e** executam sob `withActorTransaction(actor, ...)` (defesa em profundidade).
3. **IDOR, Mass Assignment e Open Redirect:**
   - Validar payloads com Zod (allowlist explícita de campos; nunca espalhar `req.json()` em `.set()`/`.values()`).
   - Redirecionamentos pós-login restritos a caminhos relativos internos seguros.
4. **Zero-PHI e Privacidade:**
   - `/prescricoes` permanece 100% client-side; nenhuma chamada `POST`/`PUT`/`PATCH` pode enviar nome de paciente, dados clínicos individuais ou identificadores de paciente ao servidor.
   - Nunca gravar segredos, tokens, cookies ou connection strings em logs, respostas HTTP ou Git.
5. **SSRF e Fontes Externas:**
   - URLs externas consultadas em monitoramento/verificação devem passar pelos guardas SSRF existentes (bloqueio de IPs privados, loopback, link-local, protocolos não HTTP/HTTPS).
   - Respeitar respostas `HTTP 403`/anti-bot de órgãos oficiais sem contorno.

## Verificações Obrigatórias

- `npm run qa:db-static`
- `npm run qa:docs-env` (varredura de segredos e coerência de `.env.example`)
- `npm run qa:db-live` (quando houver mudança em RLS, policies ou queries públicas)
- `npm run test -- tests/unit/auth-core.test.ts tests/unit/db-layer.test.ts`

## O que NÃO fazer

- Não aprovar bypass de RLS ou `SECURITY DEFINER` por conveniência.
- Não considerar teste unitário com mock como comprovação de comportamento real do PostgreSQL.
