# Roadmap de Desenvolvimento — CLINBASE

**Versão:** 1.3 (Arquitetura de Referência — Cloudflare Workers + Hyperdrive + Neon PostgreSQL + Better Auth)  
**Princípio orientador `[Fundador]`:** Entregas pequenas, realistas, documentadas, testáveis e verificáveis — começando enxuto pelo núcleo clínico (biblioteca, farmacologia e prescrições) e evoluindo em seguida para o módulo dedicado de Documentos Médicos, sem comprometer segurança, qualidade nem capacidade de crescimento.

---

## Visão Macro das Fases

```mermaid
flowchart LR
    F0["Fase 0: Planejamento & Arquitetura v1.3"] --> F1A["Fase 1A: Núcleo MVP (Etapas 1.1–1.7)"]
    F1A --> F1B["Fase 1B: Módulo 08 — Documentos Médicos (Etapa 1.8)"]
    F1B --> F2["Fase 2: SUS Oficial, Protocolos Avançados e Fluxogramas"]
    F2 --> F3["Fase 3: Inteligência Econômica Regional"]
    F3 --> F4["Fase 4: Monitoramento Assistido por IA e Busca Semântica"]
```

---

## Fase 0 — Planejamento, Identidade e Revisão de Infraestrutura
- **Status:** Documentação consolidada em **v1.3** (Bloco 1.2.0 — Cloudflare Workers via OpenNext + Hyperdrive + Neon `aws-sa-east-1` + Better Auth + Drizzle + R2). Etapa 1.1 concluída, refinada editorialmente (Ondas 1–4) e sincronizada no GitHub. Aguardando aprovação para iniciar o **Bloco 1.2.1**.

---

## Fase 1 — MVP v0.1 (8 Etapas Incrementais e Verificáveis) `[Proposta Técnica]`

Cada etapa possui escopo fechado, testes automatizados e critérios objetivos de aceitação (ver [ACCEPTANCE_CRITERIA.md](../testing/ACCEPTANCE_CRITERIA.md)). O **Módulo 08 (Documentos Médicos)** já nasce previsto na taxonomia, navegação e schema de banco desde a Etapa 1.2, com implementação funcional dedicada na **Etapa 1.8**, logo após a consolidação das funcionalidades fundamentais de biblioteca, farmacologia e prescrições.

### Etapa 1.1 — Setup do Projeto, Identidade Visual (Proposta A), Modo Claro/Escuro, Refinamento Editorial e Shell Responsivo `[CONCLUÍDA]`
- Inicialização do projeto Next.js 15 (App Router) + React 19 + TypeScript estrito + Tailwind CSS 4 + `next-themes` + ESLint + Vitest.
- Aplicação dos tokens de cor e tipografia do **CLINBASE** para **tema claro e tema escuro** (WCAG AA em ambos), sem flash visual ao carregar.
- Implementação da direção conceitual **Proposta A**, shell responsivo, 4 especialidades-piloto (incluindo Urologia), rota `/documentos`, skill editorial `.agents/skills/clinbase-frontend-design` e refinamento anti-AI-design (Ondas 1–4), versionados no GitHub.

### Etapa 1.2 — Infraestrutura Cloudflare + Banco Neon (`v1.3`), Migrações, RLS, Acesso Híbrido e Better Auth
Executada em **5 blocos pequenos e verificáveis**:
- **Bloco 1.2.0 (Documentação v1.3 — CONCLUÍDO):** Alinhamento documental da arquitetura de referência Cloudflare Workers (`@opennextjs/cloudflare`) + Hyperdrive (`caching.disabled = true`) + Neon `aws-sa-east-1` + Drizzle + Better Auth + R2 + Expand/Contract.
- **Bloco 1.2.1 (Configuração Cloudflare + Dependências):** Instalação de `drizzle-orm`, `pg`, `zod`, `better-auth`, `drizzle-kit`, `@opennextjs/cloudflare` e `wrangler`; criação de `wrangler.jsonc` (`nodejs_compat`, `observability.enabled` + `traces.enabled`, placement próximo a `aws-sa-east-1`, binding Hyperdrive sem cache), `open-next.config.ts` e `.env.example`; validação de build local Next.js + OpenNext.
- **Bloco 1.2.2 (Schema Drizzle + Migrações SQL v1.3):** Schema completo dos 8 módulos + schema `auth` (Better Auth separado), função `immutable_unaccent`, roles `clinbase_migrator`/`clinbase_auth`/`clinbase_app`, triggers de imutabilidade em `content_versions` e proteção de `profiles.role`, `FORCE ROW LEVEL SECURITY` via `set_config(..., true)`, `CHECK` anti-ciclo e seed estrutural das 18 especialidades (sem dados médicos fictícios).
- **Bloco 1.2.3 (Better Auth, `ActorContext`, `withActorTransaction` e Telas):** Implementação do Better Auth com transações atômicas próprias, `getActorContext()`, `withActorTransaction()` (garantindo `set_config(..., true)` e queries protegidas na mesma transação), rotas de autenticação (`/entrar`, `/cadastro`, `/recuperar-senha`, `/redefinir-senha`, `/verificar-email`) e proteção server-side das rotas privadas (`/conta`, `/favoritos`, `/historico`). Configurações completas do perfil — incluindo autodeclaração (nunca apresentada como verificação), tema e localização configurável por **CEP, município e UF** (alterável a qualquer momento, via evolução Expand/Contract em `public.profiles`) — seguem na evolução incremental da conta.
- **Bloco 1.2.4 (Validação Real no Neon `dev` + Testes de Segurança, Pooling e Imutabilidade):** Execução das migrações via `DIRECT_DATABASE_URL` no ambiente independente `dev` (zero dados reais de produção), seed das 18 especialidades e bateria de testes reais validando: imutabilidade de `content_versions` sob `clinbase_app`, bloqueio de alteração de `profiles.role`, chamadas diretas negadas às APIs como `anon`/`reader`, isolamento concorrente de `set_config(..., true)` sob pooling transacional e login/cadastro no navegador.
- **Entregável verificável:** Infraestrutura Cloudflare + Neon + Better Auth + Drizzle validada ponta a ponta, com separação estrita de migrações vs. runtime e zero credencial administrativa no Worker.

### Etapa 1.3 — Painel Administrativo (Parte 1): Especialidades, Fontes, Doenças, Protocolos e Versionamento
- Painel `/admin` protegido por `ActorContext` + RBAC (`editor`, `clinical_reviewer`, `admin`).
- CRUD de Especialidades, Fontes/Referências, Doenças (árvore hierárquica com validação anti-ciclo), Seções modulares e Linhas Terapêuticas.
- Fluxo editorial completo (`draft` → `in_review` → `published` → `archived`), seleção de visibilidade (`public_selected` vs. `authenticated_only`), bloqueio de publicação sem referência vinculada, geração de **`published_snapshot` JSON imutável**, histórico de versões, **restauração controlada (rollback via nova revisão e publicação formal)** e gravação em `audit_logs`.
- **Entregável verificável:** Criação, edição sem afetar a versão no ar, publicação, snapshot imutável, rollback revisado e testes de acesso negado para `reader`/`editor`.

### Etapa 1.4 — Painel Administrativo (Parte 2): Farmacologia, Regras de Receituário, Prescrições e SUS Validado
- CRUD de Medicamentos, Apresentações, Posologias (com FKs opcionais para apresentação/doença e separação clara de dose por administração/diária/peso/máxima), Interações, **Requisitos de prescrição e dispensação (`medication_dispensing_rules`)** e Prescrições Estruturadas (vinculáveis a doenças e linhas terapêuticas).
- Cadastro de enquadramento SUS (habilitado apenas com fonte verificada) e alerta editorial de impacto cruzado quando um medicamento referenciado por doenças ou prescrições for atualizado.
- Integração da farmacologia, regras de receituário e prescrições ao motor de `published_snapshot` e versionamento.
- **Entregável verificável:** Fluxo editorial completo de medicamentos, regras de dispensação e prescrições com rastreabilidade, snapshot coerente sem alteração retroativa e detecção de dependências cruzadas.

### Etapa 1.5 — Experiência Clínica: Biblioteca, Navegação Hierárquica e Expansão Abrangente (29 Especialidades)
- Sumário lateral hierárquico dinâmico carregado do banco (diferenciando especialidades com conteúdo publicado de especialidades em preparação).
- Página completa de Doença lendo exclusivamente do `published_snapshot` (blocos copiáveis, índice interno, linhas terapêuticas, afirmações clínicas rastreáveis inline com fundamentação científica e aplicabilidade brasileira, selo editorial, histórico de alterações e referências).
- Regra de acesso híbrido em ação: consulta aberta para itens `public_selected` e convite limpo de cadastro gratuito para itens `authenticated_only`.
- **Expansão Editorial Abrangente e Consolidação Científica (Etapas 3 e 4):** catálogo unificado de **29 especialidades** sem privilégio permanente a especialidades-piloto, usando o capítulo publicado de *Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)* em Cardiologia (`v1`, preservado) como referência estrutural, 28 capítulos preparados em rascunho (`draft`, sem publicação automática), auditoria individual das fontes/afirmações/aplicabilidade brasileira (com atualização para diretrizes 2024–2026, promoção para `exact` apenas onde confirmado em texto integral e correção de alinhamentos brasileiros sem documento específico) e painel editorial de maturidade científica com 12 indicadores objetivos sem pontuação artificial.
- **Consolidação Clínica dos 5 Primeiros Capítulos Prioritários (Etapa 5 — em `draft` aguardando revisão humana):** aprofundamento clínico completo (6–7 seções estruturadas por capítulo, tabelas comparativas, alertas de segurança, blocos copiáveis, 3–4 linhas terapêuticas estruturadas e afirmações rastreáveis inline com aplicabilidade brasileira auditada) em **Diabetes Mellitus Tipo 2** (Clínica Médica), **Pneumonia Adquirida na Comunidade** (Infectologia), **Manejo de Via Aérea Difícil no Adulto** (Anestesiologia), **Transtorno Depressivo Maior** (Psiquiatria) e **DPOC** (Pneumologia) — preservando `ICFEr` (`v1`) intocado e sem publicação automática.
- **Atualização Documental e Clínica Direcionada — DPOC e PAC (Etapas 5.1 e 5.2 — em `draft` aguardando revisão humana):** atualização de **DPOC** para **GOLD 2027 Report (FINAL v1.1 — 20/11/2026)** (LAMA inicial no Grupo A `Figure 3.8`, Declaração Conjunta GOLD/GLI 2026 `Figure 2.8`, Grupo E `≥ 1` exacerbação `Figure 2.14`, pré-DPOC `Figure 1.3`, vacinação atualizada `Figure 3.6`, reabilitação/telerreabilitação `Figures 3.17–3.20`, novos propelentes de baixo GWP, risco cardiovascular expandido `Figures 4.5 e 5.3` e dados emergentes de biológicos no Apêndice 5) confrontado diretamente com o PDF oficial do **PCDT DPOC 2025 (Portaria Conjunta SAES/SCTIE nº 29/2025)** (mantendo cadeia auditável `GOLD 2023 → GOLD 2026 → GOLD 2027` via `markSourceSuperseded`), e auditoria de consistência da **PAC no adulto** nos 4 domínios da **ATS 2025 (`PMID: 40679934`)** com divergência institucional explícita **ATS vs. IDSA (`PMID: 41340493`)**, preservação da ATS/IDSA 2019 e SBPT 2018, critérios de estabilidade clínica para 3–4 dias, risco de hiperglicemia/contraindicação na influenza para corticoides e reconciliação completa de claims/avaliações por escopo (`drafts` vs. global vs. snapshots publicados).
- **Entregável verificável:** Leitura fluida em desktop/tablet/celular (claro e escuro), cópia limpa de blocos, controle de visibilidade verificado, rastreabilidade inline e cobertura equilibrada das 29 especialidades com revisão humana obrigatória antes da publicação.

### Etapa 1.6 — Experiência Clínica: Catálogo Farmacológico, Regras de Receituário e Prescrições Copiáveis
- Catálogo pesquisável/filtrável de medicamentos + Ficha Farmacológica completa (incluindo a seção **Requisitos de prescrição e dispensação** com tipo de receituário, vias, retenção, validade, limite de quantidade, notificação específica, tratamento prolongado e versão vigente do modelo oficial) + Drawer rápido a partir de doenças e prescrições.
- Visualização de prescrições por contexto com diferenciação de doses (administração/diária/peso/máxima) e botões de **Copiar item** e **Copiar prescrição completa**.
- Exibição estrita de SUS e dados econômicos **apenas quando existirem dados reais e fontes confiáveis** (caso contrário, estado transparente), respeitando a localização configurada pelo usuário (CEP/município/UF) ou uma localização temporária na consulta, sem região fixa e diferenciando preço regulatório (CMED), preço comercial encontrado e disponibilidade local.
- **Entregável verificável:** Integração bidirecional Doença ↔ Protocolo ↔ Prescrição ↔ Medicamento/Receituário testada de ponta a ponta.

### Etapa 1.7 — Busca Médica Global, Favoritos, Histórico e Prontidão do Núcleo MVP
- Busca Global unificada (`portuguese` + `simple` + `immutable_unaccent` + `exact_aliases` + `pg_trgm`) acessível no topo e por `Ctrl+K`:
  - Priorização de correspondência exata.
  - Agrupamento por categorias (Doenças, Medicamentos, Princípios ativos, Nomes comerciais, Protocolos, Prescrições e, na Etapa 1.8, Documentos Médicos).
  - Suporte a siglas ambíguas, sinônimos/termos populares e diferenciação explícita entre princípio ativo e nome comercial.
  - Filtragem automática de visibilidade (`anon` vs. autenticado).
- Favoritos e Histórico de consultas (exclusivos para usuários autenticados, com limpeza sob demanda).
- Auditoria de contraste WCAG AA (claro e escuro), testes de chamadas diretas às APIs/RLS, checklist de backups e deploy em ambiente de staging/piloto.
- **Entregável verificável:** Núcleo clínico do MVP pronto para validação com usuários-piloto reais.

### Etapa 1.8 — Módulo 08: Documentos e Formulários Médicos (Implementação Dedicada Pós-Núcleo)
- Painel editorial `/admin/documentos` para cadastrar, versionar (com vigência normativa e `published_snapshot`) e revisar guias de documentos oficiais vinculados a fontes verificáveis (ANVISA, CFM, Ministério da Saúde).
- Aba **`Documentos médicos`** (próxima de Prescrições) com busca própria e as 4 grandes áreas:
  1. Receituários e prescrições (integrado às regras de dispensação da farmacologia e versões vigentes ANVISA).
  2. Atestados e declarações médicas (Resolução CFM nº 2.381/2024).
  3. Laudos e solicitações de medicamentos (CEAF/PCDT/LME separados do Relatório Médico para Demanda Judicial).
  4. Declaração de Óbito (Manual do MS, sequência causal Parte I/II, IML/SVO e travas obrigatórias).
- Implementação dos dois modos obrigatórios em cada documento: **Modo de Aprendizagem** e **Modo de Preenchimento** (100% client-side na memória do navegador, comprovado por teste automatizado sem envio de dados de pacientes ao servidor).
- **Entregável verificável:** Módulo completo de Documentos Médicos funcionando com rastreabilidade normativa, modelos oficiais versionados e zero persistência de PHI.

---

## Fase 2 — Fontes Oficiais Brasileiras, Protocolos Avançados e Fluxogramas
- Ingestão assistida e estruturada de bases oficiais (após verificação técnica e legal de formato/licença): RENAME, CONITEC (PCDTs), CMED (**preço regulatório / teto PMC por alíquota de ICMS**, com fonte, data de referência e abrangência estadual/nacional claramente separadas de preço comercial) e referências ANVISA.
- Expansão progressiva das demais especialidades cadastradas.
- Comparador lado a lado de medicamentos e alternativas terapêuticas.
- Fluxogramas e algoritmos clínicos interativos + pastas/coleções de favoritos e notas privadas do usuário.

---

## Fase 3 — Inteligência Econômica Regional e Integração Progressiva com Redes de Farmácias (Módulo 06 Completo)
- **3.1 Descoberta comercial, técnica e jurídica das redes candidatas (sem scraping não autorizado):**
  - Validação direta junto às redes candidatas diferenciando **API pública aberta**, **integração B2B homologada**, **programa de afiliados** (não presumindo preços/estoque por CEP), **catálogo online** e **parceria ainda não confirmada**, conforme o registro datado de evidências em [TECHNICAL_DECISIONS.md](../architecture/TECHNICAL_DECISIONS.md).
  - **Prioridade inicial (Sul do Brasil — candidatas em avaliação):** *Farmácias São João*, *Panvel* e *Farmácias Associadas* (considerando possibilidade de preços/estoques individualizados por estabelecimento associado).
  - **Possíveis expansões nacionais (candidatas em avaliação):** *Pague Menos* e *Droga Raia* (sem considerar programas inativos ou registros históricos como integrações disponíveis).
- **3.2 Evolução de schema (Expand/Contract) e núcleo desacoplado de fornecedores:**
  - Evolução de `public.profiles` (`postal_code`/CEP) e do modelo de preços (`price_providers`, condições comerciais estruturadas, `geographic_scope` incluindo unidade associada quando aplicável, `postal_code`, `availability_status` com 4 estados negativos e `expires_at`), sem acoplar Biblioteca Clínica ou Farmacologia aos fornecedores.
  - Implementação da interface `PharmacyPriceProvider`, registro de adaptadores e camada `MedicationOfferNormalizer` separando **comparação direta de produtos comercialmente idênticos** (mesmo princípio ativo, concentração, forma farmacêutica, apresentação e fabricante) da **apresentação em grupos separados de alternativas farmacêuticas equivalentes** (genéricos e similares, com fabricante e categoria identificados).
- **3.3 Integração progressiva dos primeiros adaptadores autorizados e localização dinâmica:**
  - Consultas orientadas pelo CEP/município/UF padrão da conta (alterável a qualquer momento), com **seleção temporária de outra localização durante a consulta** sem modificar o padrão da conta e **geolocalização automática opt-in** (sempre mediante autorização expressa).
  - Diferenciação explícita entre **preço normal, promocional, fidelidade, convênio e outras condições comerciais**, além dos 4 estados negativos (**ausência de preço, produto não encontrado, indisponibilidade confirmada e ausência de cobertura da fonte**).
- **3.4 Comparador regional multi-redes e expansão nacional:**
  - Comparação lado a lado entre redes integradas com destaque para o **menor preço encontrado entre as fontes consultadas** (jamais afirmando ser o menor preço existente no mercado), mantendo **CMED (preço regulatório)** rigorosamente separado e exibindo origem, fornecedor, localização consultada, data/hora da coleta, condições comerciais e validade do dado.
  - Adição progressiva de novos adaptadores (expansão nacional candidata e outras redes/agregadores autorizados) sem alterações no núcleo clínico ou farmacológico.

---

## Fase 4 — Monitoramento Assistido por IA e Busca Semântica
- Busca híbrida (Full-Text + semântica via `pgvector` ou provedor dedicado acoplado à mesma interface `SearchProvider`, sem reconstruir o mecanismo de busca).
- Pipeline de monitoramento de atualizações de diretrizes, PCDTs, RENAME e bulas: IA identifica alterações e abre **proposta de revisão** na fila do `/admin`.
- **Barreira absoluta:** IA nunca publica alterações automaticamente; toda mudança exige revisão humana qualificada.
- Avaliação regulatória formal (ANVISA / RDC nº 657/2022) antes de qualquer recurso de suporte clínico individualizado.

### Etapa 6 — Inteligência Científica e Monitoramento Contínuo (v1 funcional concluída em `dev`)
- [x] Migração `0008_continuous_scientific_monitoring.sql` (`scientific_monitoring_runs` + evolução de `scientific_monitoring_events`, estados editoriais de triagem e `FORCE RLS`).
- [x] Descoberta científica controlada (Europe PMC, PubMed, Crossref + auditoria DOI de retratações, OpenAlex, ClinicalTrials.gov) com deduplicação idempotente, filtro temporal e resiliência (`timeout`, `retry`, SSRF).
- [x] Motor determinístico de correspondência explicável (organizações, especialidades, fontes anteriores, capítulos e claims), comparação de versões e diferenciação Brasil × Internacional.
- [x] Painel `/admin/monitoramento` com indicadores reais, filtros, detalhamento completo, triagem auditável e execução manual sob demanda.
- [ ] Agendamento recorrente futuro via Cloudflare Cron Triggers (`wrangler.jsonc` `triggers.crons` + ator de sistema dedicado) ao provisionar `staging`/`production`.

### Etapa 7 — Expansão da Inteligência Científica e Cobertura Nacional (concluída em `dev`)
- [x] Migração `0009_monitoring_precision_and_system_actor.sql` (`match_confidence`, `evidence_tier`, `national_stage`, `pharmacology_impact` e RLS de menor privilégio para `system_monitor`).
- [x] Matriz real das 29 especialidades e taxonomia clínica de 68 clusters estáveis com sinônimos PT/EN, intervenções/fármacos e termos de exclusão contra falsos positivos.
- [x] Conectores nacionais legítimos (`conitec_portal`, `ms_rss`, `anvisa_dados_abertos`, `br_societies_openalex`), classificação de estágios CONITEC/PCDT/ANVISA e sinalização de impacto farmacológico.
- [x] Correspondência precisa com 5 níveis de confiança, seleção seletiva de claims e eliminação de datas futuras corrompidas no Crossref.
- [x] Handler agendado `src/workers/scheduled-monitoring.ts` (ator `system_monitor`, rotação controlada por lote, travado por padrão até habilitação em `staging`/`production`).
- [x] Matriz de cobertura das 29 especialidades e Visão Nacional BR integradas em `/admin/monitoramento`.

### Etapa 8 — Validação Científica Integral das 29 Especialidades, Qualidade Clínica e Consolidação do Produto (concluída em `dev`)
- [x] Execução operacional real de monitoramento científico em todas as **29/29 especialidades** no Neon `clinbase_dev` (`0` falhas de provedor, `386` documentos descobertos e auditados, matriz honesta com 5 estados: `verified_active`, `configured_untested`, `partial_coverage`, `provider_failure`, `needs_editorial_review`).
- [x] Endurecimento de precisão documental e correspondência: bloqueio de estudos observacionais/diagnósticos/epidemiológicos/comentários/highlights como `new_guideline`, exigência de compatibilidade de cluster em `findPreviousSourceCandidate` (impedindo cruzamento de doenças distintas da mesma sociedade, ex.: ATS TB × PAC e ASCO Próstata × Mama), pareamento bilíngue de intervenções/fármacos em claims e rebaixamento de sinais puramente de metadados HTTP da ANVISA (`ETag`/`Last-Modified`/`Content-Length`) para não alegar mudança clínica sem diff.
- [x] Confiabilidade do agendamento (`system_monitor`): guarda contra execuções concorrentes na janela de 15 min, isolamento de falhas parciais por especialidade e garantia de fechamento de `scientific_monitoring_runs` como `failed` em caso de exceção inesperada (nunca presa em `running`).
- [x] Melhoria real de produto na Biblioteca Clínica: busca médica global (`Ctrl+K` / `GET /api/library/search`) conectada ao PostgreSQL publicado sob `FORCE RLS`, permitindo localizar capítulos publicados por nome, sigla ou CID-10 sem vazar rascunhos.
- [x] Auditoria técnica das fontes oficiais brasileiras para o Módulo 02 (Farmacologia — ANVISA `DADOS_ABERTOS_MEDICAMENTOS.csv`, `TA_RESTRICAO_MEDICAMENTO.csv`, `TA_PRECO_MEDICAMENTO.csv`, `VigiMed_Notificacoes.csv`, RENAME e bloqueio 403 do Bulário) e proposta comercial documentada separadamente em [`COMMERCIAL_STRATEGY.md`](./COMMERCIAL_STRATEGY.md).
- [x] **Etapa 9 — Farmacologia Brasileira, Prescrição Estruturada e Consolidação Clínica (`clinbase_dev`):**
  - Download real e ingestão oficial idempotente de ANVISA Registros/Restrições, CMED (PF/PMC/PMVG) e RENAME 2024 (2ª ed.): `172` princípios ativos, `899` apresentações (`892` confirmadas + `7` conflitantes isoladas por RLS), `587` entradas RENAME 2024 (`145` vinculadas), `19` rascunhos em `medications` (zero publicação automática) e `19` vínculos capítulo ↔ medicamento (`8` visíveis no capítulo publicado ICFEr v1; `11` isolados em rascunhos).
  - Catálogo `/medicamentos`, ficha `/medicamentos/[slug]`, APIs `/api/pharmacology/search` e `/api/pharmacology/[slug]`, integração bidirecional no capítulo publicado e busca global (`Ctrl+K`), e prescrição estruturada client-side zero-PHI em `/prescricoes`.
  - Auditoria científica e documental dos 5 capítulos aprofundados (`DPOC`, `PAC`, `DM2`, `TDM`, `Via Aérea Difícil`) com identificação objetiva de desatualizações (`ADA 2027`, `SBD 2026`, `PCDT DM2 2026`, `DAS 2025`) e inconsistência em `TDM`, mais refinamento de priorização/títulos repetidos em `/admin/monitoramento`.
- [x] **Etapa 10 — Expansão Farmacológica Nacional, Inteligência Terapêutica e Prescrição Clínica (`clinbase_dev`):**
  - Migration `0011` (`40/40` tabelas públicas com `ENABLE` + `FORCE RLS`, `0` funções `SECURITY DEFINER`), classificação explícita de identidade (`0` falsos `official_dcb_confirmed`, `235` `official_rename_name`, `1.982` `official_anvisa_name`, `40` `conflicting`), parser DCB pronto e quarentena explícita reforçada por RLS + painel de auditoria em `/admin/sus`.
  - Expansão nacional completa ANVISA + CMED + RENAME 2024 com prova de idempotência (`2.257` princípios ativos, `2.217` públicos confirmados; `26.634` apresentações, `26.497` confirmadas e `137` em quarentena; `5.979` nomes comerciais distintos; `9.033` registros ANVISA de 9 dígitos; `511 / 587` entradas RENAME 2024 vinculadas) e busca SQL otimizada com índices GIN `pg_trgm`.
  - Primeiro lote de `10` monografias estruturadas de ICFEr (`editorial_status = 'draft'`, `0` publicações automáticas), `19` esquemas terapêuticos por indicação/população (`draft_extracted`), `10` registros detalhados de acesso SUS/PCDT (`pending_verification`), `12` interações de alto risco (`draft`) e `10/10` vínculos no capítulo publicado `ICFEr v1`.
  - Evolução da prescrição zero-PHI (`/prescricoes`) com trava dupla para aplicação controlada apenas de esquemas `clinically_reviewed` publicados e aviso de cobertura parcial de interações.
  - Atualização documental dos 5 capítulos aprofundados (`DM2` devolvido a `draft` com `ADA 2027`, `SBD 2026`, `PCDT DM2 2026` e +3 claims; `TDM` corrigido na Claim #2 + claim de risco de suicídio/psicoterapia; `Via Aérea Difícil` com `DAS 2025` + 2 claims; `DPOC` e `PAC` auditados sem invenção de páginas).
- [ ] Pendências reais para próximas etapas: revisão clínica humana e publicação das 10 monografias prioritárias de ICFEr (e dos 28 capítulos em rascunho), importação manual da planilha oficial DCB consolidada (quando disponível sem bloqueio HTTP 403 da Biblioteca Digital ANVISA), auditoria humana dos `137` registros em quarentena, conferência documental dos 10 registros SUS/PCDT (`pending_verification` → `verified`), consolidação de sinônimos CMED/RENAME (ex.: `Valsartana + Sacubitril` vs. `Sacubitril Valsartana Sódica Hidratada`) e provisionamento de `staging`/`production`.
