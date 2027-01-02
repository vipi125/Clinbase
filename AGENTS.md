# CLINBASE — Mapa Operacional do Ambiente de Engenharia

Este arquivo é o ponto de entrada conciso do repositório. **Não duplique manuais aqui** — carregue cada referência ou skill somente quando pertinente à tarefa.

## 1. Governança e Regras

- **Constituição única do projeto:** [`docs/PROJECT_GOVERNANCE.md`](./docs/PROJECT_GOVERNANCE.md)
- **Regra sempre ativa (`always_on`):** [`.agents/rules/clinbase-governance.md`](./.agents/rules/clinbase-governance.md)
- **Regra visual sob demanda (`model_decision`):** [`.agents/rules/frontend-design.md`](./.agents/rules/frontend-design.md)
- **Mapa da documentação:** [`docs/README.md`](./docs/README.md)
- **Arquitetura de eficiência, skills e delegação:** [`docs/ENGINEERING_ENVIRONMENT.md`](./docs/ENGINEERING_ENVIRONMENT.md)

## 2. Skills Especializadas (Progressive Disclosure — `/<nome>`)

Carregue **somente** a(s) skill(s) correspondente(s) ao escopo da tarefa:

| Skill | Quando acionar |
| --- | --- |
| `clinbase-frontend-design` | Auditoria visual, páginas, componentes e CSS em `src/`. |
| `clinbase-database-engineering` | Schema Drizzle, migrations SQL, RLS/FORCE RLS, `ActorContext`, Hyperdrive. |
| `clinbase-security-audit` | Revisão de segurança, RBAC, RLS, IDOR, SSRF, auth, zero-PHI. |
| `clinbase-clinical-evidence` | Pesquisa científica, diretrizes BR/internacionais, claims, aplicabilidade SUS. |
| `clinbase-pharmacology` | ANVISA, DCB, CMED, RENAME, quarentena, monografias, esquemas e prescrição. |
| `clinbase-quality-assurance` | Execução de gates, regressões, builds Next.js/Cloudflare e validação visual. |
| `clinbase-release-validation` | Checklist completo pré-commit/entrega (`npm run qa:full` + auditoria final). |

## 3. Comandos Determinísticos Principais

Prefira rodar os scripts abaixo em vez de reconstruir comandos manualmente:

- `npm run qa:gate` — gate rápido (auditoria estática de migrations/RLS + docs/env/secrets + `typecheck` + `lint` + `vitest`).
- `npm run qa:full` — gate completo (`qa:gate` + auditoria RLS somente-leitura no Neon `dev` + `build` Next.js + `build:cf` OpenNext).
- `npm run dev:check` — diagnóstico de variáveis e conectividade local.

## 4. Agente Principal e Delegação Sob Demanda

- O **agente principal** coordena planejamento, implementação, integração e validação final.
- **Não** delegar tarefas pequenas ou localizadas. Acionar subagentes nativos (`define_subagent` / `invoke_subagent`) apenas quando houver ganho real de isolamento ou pesquisa extensa (critérios e templates em [`docs/ENGINEERING_ENVIRONMENT.md`](./docs/ENGINEERING_ENVIRONMENT.md)).
- Em caso de conflito, prevalece a **Hierarquia de Decisões** em `docs/PROJECT_GOVERNANCE.md`.
