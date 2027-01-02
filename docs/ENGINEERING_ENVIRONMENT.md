# CLINBASE — Ambiente de Engenharia, Skills, Delegação e Eficiência

> Documento operacional complementar a [PROJECT_GOVERNANCE.md](./PROJECT_GOVERNANCE.md) e [AGENTS.md](../AGENTS.md). Define como o ambiente do Antigravity está estruturado na CLINBASE para maximizar qualidade técnica, científica e visual com menor consumo de contexto e retrabalho.

---

## 1. Matriz Real de Recursos do Antigravity Instalado

Esta arquitetura usa **exclusivamente recursos comprovadamente suportados** pela versão instalada do Antigravity:

| Recurso | Status Real | Como é Usado na CLINBASE |
| --- | --- | --- |
| **Rules (`AGENTS.md`, `.agents/rules/*.md`)** | Suportado nativamente (`always_on` e `model_decision`; limite `24 KB` / arquivo) | `AGENTS.md` + `clinbase-governance.md` (`always_on`, compactos) e `frontend-design.md` (`model_decision`, carregada apenas em tarefas de UI/CSS/layout). |
| **Skills (`.agents/skills/<nome>/SKILL.md`)** | Suportado nativamente com *progressive disclosure* e slash command `/<nome>` | 7 skills especializadas carregadas somente quando pertinentes ao domínio da tarefa. |
| **Subagentes especializados (`define_subagent` / `invoke_subagent`)** | Suportado nativamente em runtime (`Model`: `flash`, `flash_lite`, `inherit`, `pro`; `EnableWriteTools`: `true`/`false`) + nativos `research` e `browser` | Delegação sob demanda para pesquisa extensa e auditorias **somente-leitura**, mantendo o agente principal como único editor padrão. |
| **Workflows legados (`.agents/workflows/*.md`)** | **Oficialmente depreciado** (substituído por Skills com slash commands) | Não utilizados. Runbooks recorrentes ficam integrados às skills (incluindo `/clinbase-release-validation`), evitando duplicação. |
| **Arquivos declarativos `.agents/agents/*.md`** | Não há descoberta automática documentada no Antigravity atual | Não simulados. Templates de `define_subagent` estão documentados na Seção 4 abaixo. |
| **Hooks (`.agents/hooks.json`)** | Suportado nativamente (`PreToolUse`, `PostToolUse`, etc.) | Deliberadamente não ativados para rodar checks pesados a cada turn (evita latência no Windows PowerShell 5.1); validações rodam sob demanda via `npm run qa:gate` e `npm run qa:full`. |
| **Telemetria exata de tokens/créditos por tarefa** | Não exposta por API/CLI ao agente no workspace | Avaliada honestamente por **indicadores indiretos mensuráveis** (Seção 6), sem alegar reduções percentuais não medidas. |

---

## 2. Arquitetura de Contexto (Progressive Disclosure)

1. **Camada Sempre-Ativa (mínima e estável):**
   - [`AGENTS.md`](../AGENTS.md): mapa operacional curto (governança, índice de skills, comandos de QA e regras de delegação).
   - [`.agents/rules/clinbase-governance.md`](../.agents/rules/clinbase-governance.md): constituição operacional + política de eficiência (Seção 5) + limites de autonomia (Seção 6).
2. **Camada Condicional (`trigger: model_decision`):**
   - [`.agents/rules/frontend-design.md`](../.agents/rules/frontend-design.md): carregada apenas quando a tarefa envolve interface, componentes, rotas visuais ou design system.
3. **Camada Especializada sob Demanda (7 Skills):**

| Skill | Gatilho de Ativação | O que Cobre |
| --- | --- | --- |
| `clinbase-frontend-design` | UI, layout, CSS, páginas, componentes | Identidade visual editorial, paleta claro/escuro, revisão anti-AI-design e padrões clínicos (`references/`). |
| `clinbase-database-engineering` | Schema Drizzle, migrations, RLS, triggers, Hyperdrive | Separação `auth`/`public`, roles `clinbase_*`, `ENABLE/FORCE RLS`, zero `SECURITY DEFINER`, runbook de migration segura. |
| `clinbase-security-audit` | Auth, RBAC, RLS, SSRF, rotas `/api` e `/admin`, LGPD | Revisão de vazamento, `ActorContext`, IDOR, zero PHI em prescrições/documentos e auditoria pré-commit. |
| `clinbase-clinical-evidence` | Capítulos clínicos, diretrizes, claims, aplicabilidade BR | Verificação documental, ABNT/Vancouver, localização exata, monitoramento científico e fluxo humano. |
| `clinbase-pharmacology` | ANVISA, DCB, CMED, RENAME, quarentena, monografias, prescrição | Identidade farmacológica, quarentena, monografias `draft`, esquemas posológicos, interações e prescrição zero-PHI. |
| `clinbase-quality-assurance` | Validação técnica, testes, builds e browser E2E | Execução proporcional de `qa:gate` / `qa:full`, `dev:check`, `build:cf` e uso econômico do subagente `browser`. |
| `clinbase-release-validation` | Pré-commit, fechamento de etapa ou `/clinbase-release-validation` | Checklist transversal de prontidão, integridade Git, ausência de segredos e escopo de entrega. |

---

## 3. Automações Determinísticas (Scripts QA)

Em vez de consumir múltiplas chamadas ao modelo para revisar checklists repetitivos, execute os scripts locais (zero dependências externas adicionais):

| Comando | Script | O que Valida Determinísticamente |
| --- | --- | --- |
| `npm run qa:db-static` | [`scripts/qa/audit-migrations-and-rls.mjs`](../scripts/qa/audit-migrations-and-rls.mjs) | Sincronismo `_journal.json` vs. `.sql`, ordem/unicidade de prefixos, `0` `SECURITY DEFINER`, cobertura estática `ENABLE + FORCE RLS` em tabelas `public`, ausência de `TO PUBLIC` em policies e varredura de segredos literais. |
| `npm run qa:db-live` | [`scripts/qa/audit-live-rls.mjs`](../scripts/qa/audit-live-rls.mjs) | Conexão 100% `READ ONLY` em `clinbase_dev` via `clinbase_app`: `40/40` tabelas `ENABLE/FORCE RLS`, `0` `SECURITY DEFINER`, default-deny (`invalid_role`), `0` vazamentos para `anon` (quarentena, rascunhos, monografias, ingestão, monitoramento) e integridade de snapshots publicados. |
| `npm run qa:docs-env` | [`scripts/qa/audit-docs-and-env.mjs`](../scripts/qa/audit-docs-and-env.mjs) | Presença dos documentos centrais, sincronismo da última migration com `DATABASE_SCHEMA.md`, validade e orçamento de bytes das rules e skills, `.gitignore` de `.env.local`/`.dev.vars`, índice Git limpo e `.env.example` sanitizado. |
| `npm run qa:gate` | [`scripts/qa/gate.mjs --mode=gate`](../scripts/qa/gate.mjs) | Gate rápido em um único comando: `qa:db-static` → `qa:docs-env` → `typecheck` → `lint` → `test`. |
| `npm run qa:full` | [`scripts/qa/gate.mjs --mode=full`](../scripts/qa/gate.mjs) | Gate completo pré-entrega: `qa:gate` + `qa:db-live` + `build` + `build:cf`. |
| `npm run dev:check` | [`scripts/dev/doctor.mjs`](../scripts/dev/doctor.mjs) | Diagnóstico de Node.js, `.env.local`, `.dev.vars`, Hyperdrive local e conectividade real (`clinbase_app` + `clinbase_auth`). |

---

## 4. Estratégia de Agente Principal e Subagentes sob Demanda

### Regra de Ouro
- **Padrão (80%+ das tarefas):** resolver diretamente com o **agente principal** (baixo overhead, menor consumo de tokens, contexto único).
- **Delegar somente quando houver ganho claro:** pesquisa ampla em dezenas de arquivos/fontes, auditoria independente read-only, ou verificação visual no navegador (`browser`).
- **Proibição de edição concorrente:** subagentes especialistas rodam com `EnableWriteTools: false` (exceto quando o usuário aprovar explicitamente divisão em workspaces isolados). O agente principal consolida todas as edições de código e documentação.

### Catálogo de Subagentes Especialistas (Templates `define_subagent`)

1. **`clinbase-research-agent`** (ou subagente nativo `research`)
   - **Quando usar:** mapear impacto em múltiplos módulos do repositório antes de refatorações maiores.
   - **Configuração:** `EnableWriteTools: false`, `Model: "flash"` (ou `"flash_lite"` para buscas mecânicas).
   - **Saída esperada:** lista objetiva de arquivos, símbolos, dependências e riscos.

2. **`clinbase-security-auditor`**
   - **Quando usar:** auditoria independente após mudanças em auth, RBAC, RLS, migrations, `/api/*`, `/admin/*` ou scripts de ingestão/QA.
   - **Configuração:** `EnableWriteTools: false`, `Model: "flash"` (ou `"inherit"` para auditorias críticas de RLS/transações).
   - **Saída esperada:** achados classificados por severidade (`crítico`, `alto`, `médio`, `informativo`) com arquivo, linha e evidência verificada.

3. **`clinbase-clinical-researcher`**
   - **Quando usar:** levantar e confrontar diretrizes oficiais, datas/versões, PCDTs, RENAME/CONITEC ou divergências entre recomendações internacionais e brasileiras.
   - **Configuração:** `EnableWriteTools: false`, `Model: "flash"` (ou `"inherit"` em sínteses clínicas complexas).
   - **Saída esperada:** tabela de fontes primárias com URL/DOI, versão, ano, localização documental e lacunas explícitas.

4. **`clinbase-qa-auditor`** (e subagente nativo `browser` para UI real)
   - **Quando usar:** validação E2E visual no navegador (`browser`, sempre com `Model: "flash"` por padrão) ou revisão cruzada de cobertura de testes e critérios de aceitação.
   - **Configuração:** `EnableWriteTools: false`, `Model: "flash"`.
   - **Saída esperada:** lista objetiva de rotas/estados verificados, defeitos reproduzíveis e evidências.

---

## 5. Política de Escolha de Modelo e Eficiência

| Perfil de Tarefa | Modelo Recomendado | Justificativa |
| --- | --- | --- |
| Inspeção mecânica, busca em arquivos, auditoria de checklist read-only, verificação `browser` | `flash` (ou `flash_lite` para triagem trivial) | Menor custo e latência sem perder objetividade quando o prompt define critérios exatos. |
| Implementação padrão, SQL/RLS, integração Next.js/Drizzle/Workers, revisão clínica rigorosa | `inherit` (modelo principal da sessão) | Mantém rigor arquitetural e consistência sem retrabalho. |
| Decisões arquiteturais raras e de alto risco (ex.: desenho de locks concorrentes de banco) | `inherit` / `pro` | Evita bugs sutis que custariam muito mais caro para corrigir depois. |

### Regras Práticas para Evitar Desperdício
1. **Ler apenas o necessário:** evitar reler integralmente toda a pasta `docs/` a cada prompt quando o escopo for localizado; consultar `AGENTS.md` e apenas os documentos/trechos afetados.
2. **Agrupar operações:** fazer leituras paralelas no mesmo turn e rodar `npm run qa:gate` em vez de 5 comandos manuais separados.
3. **Sem scripts descartáveis sem propósito:** não criar testes/auditorias paralelas quando `qa:db-static`, `qa:db-live` ou `qa:docs-env` já cobrem a verificação.
4. **Validação proporcional:** alterações puras de documentação ou copy não precisam disparar `build:cf` nem sessão completa de `browser`; alterações em rotas, schema, auth ou UI passam pelo gate adequado.
5. **Relatórios concisos:** relatar evidências, comandos executados, arquivos alterados e pendências reais — sem repetir o conteúdo inteiro de arquivos já escritos.

---

## 6. Indicadores Indiretos de Eficiência (Limitação Transparente)

O ambiente atual não expõe contador nativo de tokens/créditos por ferramenta ou subagente ao agente de código. Por isso, a CLINBASE acompanha eficiência por **indicadores objetivos e auditáveis**:

1. **Orçamento de contexto sempre-ativo (`qa:docs-env`):** total de bytes de `AGENTS.md` + rules `always_on` (mantido abaixo de `8 KB`, muito abaixo do teto de `24 KB` por arquivo) e migração de `frontend-design.md` para `model_decision`.
2. **Consolidado de validação (`qa:gate` / `qa:full`):** redução de 5–8 chamadas manuais de terminal para **1 comando determinístico** com saída tabular e falha rápida.
3. **Zero regressões e menor retrabalho:** `qa:db-static` e `qa:docs-env` detectam problemas de migration, RLS, segredos ou docs antes de chegar a builds demorados (`build` / `build:cf`).
4. **Cobertura de conhecimento reutilizável:** 7 skills concisas (`<= 12 KB` cada) eliminam a necessidade de reexplicar padrões de banco, segurança, evidência científica e farmacologia em cada novo prompt.
