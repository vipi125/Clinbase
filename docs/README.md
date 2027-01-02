# CLINBASE — Central de Documentação do Projeto

> **"Conhecimento clínico. Decisões mais fundamentadas."**

Este diretório concentra a documentação estratégica, arquitetural, clínica, visual e de qualidade do projeto **CLINBASE** — plataforma brasileira de conhecimento clínico e terapêutico.

> *Histórico documental:* **CLINBASE** é a identidade definitiva do projeto anteriormente denominado INSIGHTS (v1.1). Na **v1.2**, foram consolidados os ajustes técnicos de versionamento por `published_snapshot`, RLS, `ActorContext`, busca médica com siglas ambíguas, acesso público seletivo e tema claro/escuro. Na **v1.2.1**, foram incorporadas **Urologia** na taxonomia/piloto, **Requisitos de prescrição e dispensação** na farmacologia e o **Módulo 08 — Documentos e Formulários Médicos**. Na **v1.3**, foi consolidada a arquitetura oficial de infraestrutura.

## Infraestrutura de Referência (v1.3)

- **Aplicação:** Next.js 15 + React 19 + TypeScript (`strict`) + Tailwind CSS 4.
- **Hospedagem e Borda:** Cloudflare Workers via `@opennextjs/cloudflare` (OpenNext), com armazenamento futuro em Cloudflare R2.
- **Banco de Dados e Conexão:** Neon PostgreSQL na região São Paulo (`aws-sa-east-1`), conectado via Cloudflare Hyperdrive (`caching.disabled = true` no binding principal).
- **ORM, Migrações e Autenticação:** Drizzle ORM, Drizzle Kit com SQL explícito (fora do Worker, via `DIRECT_DATABASE_URL`) e Better Auth + Drizzle em schema `auth` separado, com `ActorContext` e `FORCE RLS`.
- **Repositório:** GitHub (`vipi125/Clinbase`).

## Status Atual do Projeto

> **Transparência de ambiente:** Todo o estado operacional abaixo refere-se exclusivamente ao ambiente de desenvolvimento (`clinbase_dev` no Neon + execução local/`workerd` preview). **Nenhum ambiente de produção foi provisionado ou lançado.**

- **Governança permanente:** consolidada em [PROJECT_GOVERNANCE.md](./PROJECT_GOVERNANCE.md), com regra operacional ativa em [`.agents/rules/clinbase-governance.md`](../.agents/rules/clinbase-governance.md) e ponto de entrada em [`AGENTS.md`](../AGENTS.md).
- **Versão documental:** **v1.3** (infraestrutura Cloudflare Workers/OpenNext + Neon PostgreSQL + Hyperdrive + Drizzle + Better Auth + `FORCE RLS` + Inteligência Científica/SUS + Farmacologia Brasileira).
- **Implementado e validado em desenvolvimento (`clinbase_dev`):**
  - Identidade visual editorial (Proposta A), tema claro/escuro e **29 especialidades ativas** na taxonomia, carregadas dinamicamente do PostgreSQL na Home (`/`), na Sidebar e na Biblioteca.
  - Camada de banco PostgreSQL (migrações `0000`–`0012`, **40/40** tabelas `public` com `ENABLE/FORCE RLS` e `0` `SECURITY DEFINER`), `ActorContext`, proteção RLS em tabelas filhas farmacológicas (`0012`) e imutabilidade de `content_versions`, `audit_logs` e `source_verification_logs`.
  - Autenticação Better Auth, perfil expandido com localização por CEP e fluxo de verificação de e-mail em desenvolvimento.
  - Biblioteca Clínica conectada ao Neon (`/biblioteca`, `/biblioteca/[slug]`), busca global unificada (`Ctrl+K`) com proteção contra siglas ambíguas e leitura de capítulos via `published_snapshot` imutável (`/biblioteca/[slug]/[diseaseSlug]`, com ICFEr publicado v1 e 28 capítulos em rascunho em maturação).
  - Núcleo Editorial (`/admin`, `/admin/biblioteca/*`, `/admin/medicamentos`, `/admin/medicamentos/[id]`, `/admin/revisoes`, `/admin/fontes`, `/admin/evidencias`, `/admin/sus`, `/admin/monitoramento`, `/admin/usuarios`) com fluxo formal `Rascunho → Em revisão → Aprovado → Publicado`, revisão clínica de monografias/posologias `F-07`/interações `IECA + ARNI` e resolução auditável de quarentena ANVISA/CMED.
  - Inteligência Científica, Citações ABNT/Vancouver, Aplicabilidade Brasileira, Algoritmos, RENAME/SUS e Monitoramento Contínuo (`/evidencias` e `/admin/*`), com catálogo real de 166 organizações científicas cobrindo as 29 especialidades.
  - Catálogo Farmacológico Brasileiro e Prescrição Estruturada Zero-PHI (`/medicamentos`, `/medicamentos/[slug]`, `/prescricoes`, `/admin/sus`) conectados a dados regulatórios oficiais (ANVISA, CMED com competência exibida, RENAME 2024), quarentena regulatória, 21 monografias estruturadas em `draft` e matcher estruturado de interações/IECA+ARNI.
  - Ambiente de Engenharia Otimizado: `AGENTS.md` enxuto, rules com *progressive disclosure*, 7 Agent Skills especializadas e scripts determinísticos (`npm run qa:gate`, `npm run qa:db-live`, `npm run qa:full`).
- **Parcialmente implementado / em curadoria editorial:**
  - Conteúdo clínico publicado: atualmente apenas 1 capítulo publicado (ICFEr v1 em Cardiologia) e 28 rascunhos distribuídos pelas demais especialidades aguardando revisão clínica humana.
  - Monografias (`21`), posologias (`19`, incluindo `7` pendências `F-07`), interações (`12`, incluindo `IECA + ARNI`) e quarentena (`137`): painel editorial e console de resolução já operacionais em `/admin/medicamentos` e `/admin/sus`, aguardando revisão clínica humana real (0 publicados ao público).
  - Confirmação oficial DCB: parser pronto, pendente importação da Lista Consolidada Oficial das DCBs (RDC nº 955/2024).
- **Planejado / ainda não implementado (sem conteúdo fictício):**
  - Documentos Médicos funcionais (`/documentos` — Módulo 08 em preparação editorial).
  - Favoritos e Histórico persistentes (`/favoritos`, `/historico`).
  - Integração progressiva de preços regionais de farmácias (Módulo 06).
  - Provisionamento e validação em `staging` e `production` (Cloudflare Workers Paid, Neon Launch/Scale, Resend). (Ver [ROADMAP.md](./product/ROADMAP.md), [PROJECT_BACKLOG_MASTER.md](./audits/PROJECT_BACKLOG_MASTER.md), [DEVELOPMENT_GUIDE.md](./DEVELOPMENT_GUIDE.md) e [ENGINEERING_ENVIRONMENT.md](./ENGINEERING_ENVIRONMENT.md).)

## Convenção de Origem das Decisões

- **`[Fundador]`** — Requisito ou direcionamento definido pelo fundador.
- **`[Proposta Técnica]`** — Recomendação arquitetural, de produto, UX ou governança elaborada pela equipe técnica.
- **`[Pendente de Aprovação]`** — Decisão que depende de validação explícita do fundador (ou consultoria jurídica/médica) antes da implementação ou do lançamento.

---

## Mapa da Documentação

### 0. Governança e Desenvolvimento (`/docs`)
- [PROJECT_GOVERNANCE.md](./PROJECT_GOVERNANCE.md) — Constituição e governança permanente da CLINBASE (identidade inalterável, hierarquia de decisões, controle de escopo, qualidade e limites de autonomia).
- [DEVELOPMENT_GUIDE.md](./DEVELOPMENT_GUIDE.md) — Guia prático de execução local, verificação de ambiente (`dev:check`) e testes.
- [ENGINEERING_ENVIRONMENT.md](./ENGINEERING_ENVIRONMENT.md) — Arquitetura do ambiente Antigravity, rules com *progressive disclosure*, 7 Agent Skills, estratégia de subagentes sob demanda e scripts determinísticos (`qa:gate` / `qa:full`).

### 1. Produto (`/docs/product`)
- [PRODUCT_VISION.md](./product/PRODUCT_VISION.md) — Visão, posicionamento, público-alvo, diferenciais e mapa dos 8 módulos.
- [PRD.md](./product/PRD.md) — Documento de Requisitos do Produto (requisitos funcionais, não funcionais, escopo do MVP e exclusões explícitas).
- [ROADMAP.md](./product/ROADMAP.md) — Estratégia de entrega incremental por fases e blocos verificáveis.
- [USER_FLOWS.md](./product/USER_FLOWS.md) — Mapa de navegação, jornadas clínicas e fluxo editorial no painel administrativo.
- [COMMERCIAL_STRATEGY.md](./product/COMMERCIAL_STRATEGY.md) — Proposta inicial de estratégia comercial e modelo de receita (hipóteses separadas da visão de produto, sem promessas não comprovadas).

### 2. Arquitetura e Engenharia (`/docs/architecture`)
- [SYSTEM_ARCHITECTURE.md](./architecture/SYSTEM_ARCHITECTURE.md) — Arquitetura de sistema (v1.3), Hyperdrive + transações, segurança, ambientes isolados, custos, backups e dependências.
- [DATABASE_SCHEMA.md](./architecture/DATABASE_SCHEMA.md) — Modelo relacional normalizado em Neon PostgreSQL (schema `auth` + 8 módulos clínicos, roles, `FORCE RLS` e imutabilidade).
- [TECHNICAL_DECISIONS.md](./architecture/TECHNICAL_DECISIONS.md) — Registro de Decisões Arquiteturais (ADRs), riscos técnicos, riscos regulatórios e pendências.

### 3. Design e Experiência (`/docs/design`)
- [DESIGN_SYSTEM.md](./design/DESIGN_SYSTEM.md) — Identidade visual (Proposta A), paleta claro/escuro WCAG AA, tipografia e componentes essenciais.
- [UI_GUIDELINES.md](./design/UI_GUIDELINES.md) — Diretrizes de layout, sumário hierárquico, busca global, prescrições e responsividade.

### 4. Governança Clínica e Conteúdo (`/docs/clinical`)
- [CONTENT_MODEL.md](./clinical/CONTENT_MODEL.md) — Taxonomia (29 especialidades / 4 frentes iniciais), estados de maturidade, farmacologia, regras de receituário e Módulo 08.
- [SOURCE_POLICY.md](./clinical/SOURCE_POLICY.md) — Política de fontes científicas, governamentais e normativas (ANVISA, CFM, MS), direitos autorais e restrições de IA.
- [EDITORIAL_POLICY.md](./clinical/EDITORIAL_POLICY.md) — Fluxo de revisão editorial, versionamento imutável, rollback formal e governança da Declaração de Óbito.

### 5. Qualidade e Testes (`/docs/testing`)
- [TEST_STRATEGY.md](./testing/TEST_STRATEGY.md) — Estratégia de testes v1.3 (autenticação, RBAC, `FORCE RLS`, IDOR, isolamento concorrente no Hyperdrive, imutabilidade, migrações e domínio clínico).
- [ACCEPTANCE_CRITERIA.md](./testing/ACCEPTANCE_CRITERIA.md) — Critérios objetivos de aceitação para cada etapa do MVP.
