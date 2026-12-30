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

- **Versão documental:** **v1.3** (consolidada — Bloco 1.2.0 concluído; aguardando aprovação para iniciar o Bloco 1.2.1)
- **Implementado:** Documentação v1.3 em `/docs`, casca visual da Etapa 1.1 com refinamento editorial (Ondas 1–4), 4 especialidades-piloto (Cardiologia, Clínica Médica, Emergência e Urologia), rota `/documentos` e skill editorial em `.agents/`
- **Simulado:** Nenhum
- **Planejado:** Etapa 1.2 (Blocos 1.2.1 a 1.2.4 — Cloudflare Workers/OpenNext, Neon PostgreSQL, Hyperdrive, Better Auth, RLS e migrações), Etapas 1.3 a 1.8 e Fases 2–4 (ver [ROADMAP.md](./product/ROADMAP.md))

## Convenção de Origem das Decisões

- **`[Fundador]`** — Requisito ou direcionamento definido pelo fundador.
- **`[Proposta Técnica]`** — Recomendação arquitetural, de produto, UX ou governança elaborada pela equipe técnica.
- **`[Pendente de Aprovação]`** — Decisão que depende de validação explícita do fundador (ou consultoria jurídica/médica) antes da implementação ou do lançamento.

---

## Mapa da Documentação

### 1. Produto (`/docs/product`)
- [PRODUCT_VISION.md](./product/PRODUCT_VISION.md) — Visão, posicionamento, público-alvo, diferenciais e mapa dos 8 módulos.
- [PRD.md](./product/PRD.md) — Documento de Requisitos do Produto (requisitos funcionais, não funcionais, escopo do MVP e exclusões explícitas).
- [ROADMAP.md](./product/ROADMAP.md) — Estratégia de entrega incremental por fases e blocos verificáveis.
- [USER_FLOWS.md](./product/USER_FLOWS.md) — Mapa de navegação, jornadas clínicas e fluxo editorial no painel administrativo.

### 2. Arquitetura e Engenharia (`/docs/architecture`)
- [SYSTEM_ARCHITECTURE.md](./architecture/SYSTEM_ARCHITECTURE.md) — Arquitetura de sistema (v1.3), Hyperdrive + transações, segurança, ambientes isolados, custos, backups e dependências.
- [DATABASE_SCHEMA.md](./architecture/DATABASE_SCHEMA.md) — Modelo relacional normalizado em Neon PostgreSQL (schema `auth` + 8 módulos clínicos, roles, `FORCE RLS` e imutabilidade).
- [TECHNICAL_DECISIONS.md](./architecture/TECHNICAL_DECISIONS.md) — Registro de Decisões Arquiteturais (ADRs), riscos técnicos, riscos regulatórios e pendências.

### 3. Design e Experiência (`/docs/design`)
- [DESIGN_SYSTEM.md](./design/DESIGN_SYSTEM.md) — Identidade visual (Proposta A), paleta claro/escuro WCAG AA, tipografia e componentes essenciais.
- [UI_GUIDELINES.md](./design/UI_GUIDELINES.md) — Diretrizes de layout, sumário hierárquico, busca global, prescrições e responsividade.

### 4. Governança Clínica e Conteúdo (`/docs/clinical`)
- [CONTENT_MODEL.md](./clinical/CONTENT_MODEL.md) — Taxonomia (18 especialidades / 4 piloto), estados de maturidade, farmacologia, regras de receituário e Módulo 08.
- [SOURCE_POLICY.md](./clinical/SOURCE_POLICY.md) — Política de fontes científicas, governamentais e normativas (ANVISA, CFM, MS), direitos autorais e restrições de IA.
- [EDITORIAL_POLICY.md](./clinical/EDITORIAL_POLICY.md) — Fluxo de revisão editorial, versionamento imutável, rollback formal e governança da Declaração de Óbito.

### 5. Qualidade e Testes (`/docs/testing`)
- [TEST_STRATEGY.md](./testing/TEST_STRATEGY.md) — Estratégia de testes v1.3 (autenticação, RBAC, `FORCE RLS`, IDOR, isolamento concorrente no Hyperdrive, imutabilidade, migrações e domínio clínico).
- [ACCEPTANCE_CRITERIA.md](./testing/ACCEPTANCE_CRITERIA.md) — Critérios objetivos de aceitação para cada etapa do MVP.
