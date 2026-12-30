# CLINBASE — Central de Documentação do Projeto

> **"Conhecimento clínico. Decisões mais fundamentadas."**

Este diretório concentra toda a documentação estratégica, arquitetural, clínica, visual e de qualidade do projeto **CLINBASE** — plataforma brasileira de conhecimento clínico e terapêutico.

> *Nota de histórico:* **CLINBASE** é a identidade definitiva do projeto anteriormente denominado INSIGHTS (v1.1). Na **v1.2**, foram consolidados os ajustes técnicos da revisão crítica (versionamento por `published_snapshot` com imutabilidade no PostgreSQL, RLS + `ActorContext`, busca médica com siglas ambíguas, acesso público seletivo, tema claro/escuro e custos detalhados). Na **v1.2.1 (Revisão de Escopo)**, foram incorporadas **Urologia** na taxonomia/piloto, a expansão da Farmacologia com **Requisitos de prescrição e dispensação** e o **Módulo 08 — Documentos e Formulários Médicos**.

## Status Atual do Projeto

- **Fase atual:** Etapa 1.1 concluída + Revisão de Escopo Documental (**v1.2.1**) — aguardando aprovação para avançar
- **Implementado:** Documentação consolidada em `/docs` + Casca visual da Etapa 1.1 (aguardando sincronização da aba Documentos Médicos e Urologia quando aprovado)
- **Simulado:** Nenhum
- **Planejado:** Etapas 1.2 a 1.7 do núcleo MVP + Etapa 1.8 (Módulo 08 — Documentos e Formulários Médicos) e Fases 2–4 (ver [ROADMAP.md](./product/ROADMAP.md))

## Convenção de Origem das Decisões

Em toda a documentação, distinguimos explicitamente a autoria e o estado de cada definição:

- **`[Fundador]`** — Requisito ou direcionamento definido no documento mestre original.
- **`[Proposta Técnica]`** — Recomendação arquitetural, de produto, UX ou governança elaborada pela equipe técnica.
- **`[Pendente de Aprovação]`** — Decisão que depende de validação explícita do fundador (ou consultoria jurídica/médica) antes da implementação.

---

## Mapa da Documentação

### 1. Produto (`/docs/product`)
- [PRODUCT_VISION.md](./product/PRODUCT_VISION.md) — Visão, posicionamento, público-alvo, diferenciais e mapa dos 7 módulos.
- [PRD.md](./product/PRD.md) — Documento de Requisitos do Produto (requisitos funcionais, não funcionais, escopo detalhado do MVP e exclusões explícitas).
- [ROADMAP.md](./product/ROADMAP.md) — Estratégia de entrega incremental por fases e subetapas verificáveis.
- [USER_FLOWS.md](./product/USER_FLOWS.md) — Mapa de navegação, jornadas principais dos usuários clínicos e fluxo editorial no painel administrativo.

### 2. Arquitetura e Engenharia (`/docs/architecture`)
- [SYSTEM_ARCHITECTURE.md](./architecture/SYSTEM_ARCHITECTURE.md) — Arquitetura de sistema, stack recomendada com comparativo de alternativas, estrutura de diretórios, busca global, segurança, LGPD, custos potenciais e diagnóstico do ambiente.
- [DATABASE_SCHEMA.md](./architecture/DATABASE_SCHEMA.md) — Modelo relacional normalizado em PostgreSQL cobrindo os 7 módulos (com prontidão para evolução sem quebra estrutural).
- [TECHNICAL_DECISIONS.md](./architecture/TECHNICAL_DECISIONS.md) — Registro de Decisões Arquiteturais (ADRs), riscos técnicos, riscos regulatórios (ANVISA/LGPD/direitos autorais) e pontos que exigem validação humana.

### 3. Design e Experiência (`/docs/design`)
- [DESIGN_SYSTEM.md](./design/DESIGN_SYSTEM.md) — Identidade visual, paleta cromática, tipografia, tokens, componentes essenciais e acessibilidade.
- [UI_GUIDELINES.md](./design/UI_GUIDELINES.md) — Diretrizes de layout, sumário hierárquico, busca global, blocos copiáveis, prescrições e responsividade (desktop, tablet e celular).

### 4. Governança Clínica e Conteúdo (`/docs/clinical`)
- [CONTENT_MODEL.md](./clinical/CONTENT_MODEL.md) — Arquitetura de informação médica, taxonomia, modularização de blocos, farmacologia, prescrições, SUS e dados econômicos.
- [SOURCE_POLICY.md](./clinical/SOURCE_POLICY.md) — Política de fontes científicas e governamentais brasileiras, rastreabilidade, direitos autorais e restrições rigorosas de IA.
- [EDITORIAL_POLICY.md](./clinical/EDITORIAL_POLICY.md) — Fluxo de revisão editorial, papéis, versionamento imutável, histórico de alterações e protocolo de atualização.

### 5. Qualidade e Testes (`/docs/testing`)
- [TEST_STRATEGY.md](./testing/TEST_STRATEGY.md) — Estratégia de testes (unitários, integração, busca, segurança/RBAC, E2E e revisão clínica).
- [ACCEPTANCE_CRITERIA.md](./testing/ACCEPTANCE_CRITERIA.md) — Critérios objetivos de aceitação para cada entrega do MVP.
