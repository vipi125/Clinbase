# CLINBASE — ETAPA 10.5: AUDITORIA GLOBAL DE CONTINUIDADE, ESCOPO E RECONCILIAÇÃO DO PRODUTO

**Data:** `02/01/2027` (`America/Sao_Paulo`, UTC-3)  
**Natureza da etapa:** Auditoria global independente e **read-only** de código, documentação, Git e banco de dados (nenhuma linha de código alterada, nenhuma migration criada, nenhum dado do banco modificado, nenhuma ingestão ou publicação executada, sem `git push` e sem deploy).  
**Base inspecionada:**
- Repositório: `C:\Projetos\clinbase`, branch `main`, commit `5b0e7cc7b0bdaaea2904d4f5ffd740ac969cab89` (`5b0e7cc`, `main...origin/main [ahead 14]`, árvore limpa antes da criação destes documentos de auditoria).
- Banco de dados: Neon PostgreSQL `clinbase_dev` (`PostgreSQL 18.7`, role `clinbase_app`, inspecionado exclusivamente via `BEGIN TRANSACTION READ ONLY ... ROLLBACK`).
- Preservação integral: Etapas `12A` (`cd6565d`) e `12B` (`5b0e7cc`) consideradas parte do estado real vigente.

---

## 1. Resumo Executivo e Diagnóstico Geral

A CLINBASE construiu uma **fundação técnica, de segurança e de governança científica acima da média** para um produto em desenvolvimento, mas apresenta hoje um **descompasso marcante entre a sofisticação da infraestrutura/backend e a entrega de valor clínico publicado e de módulos centrais prometidos na visão original**.

### Fatos comprovados por evidência direta
1. **Arquitetura e segurança sólidas em `dev`:** Next.js 15 + React 19 + Tailwind CSS 4 + Cloudflare Workers/OpenNext + Hyperdrive (`clinbase-dev-app` e `clinbase-dev-auth`) + Neon PostgreSQL (`aws-sa-east-1`) + Drizzle + Better Auth (`auth.*` isolado) + `40/40` tabelas `public` com `ENABLE` e `FORCE ROW LEVEL SECURITY` + `0` funções `SECURITY DEFINER` + `27` arquivos de teste (`191/191` aprovados) + `F-01`, `F-02`, `F-03`, `F-04`, `F-08` e `F-16` remediados nas Etapas `12A` e `12B`.
2. **Descompasso entre catálogo regulatório e conteúdo clínico publicado:**
   - **Biblioteca Clínica:** apenas **`1` de `29`** capítulos está efetivamente publicado (`Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr) v1`, `published_snapshot` `20.072 B`); **`28` capítulos estão em `draft`** (`5` aprofundados e `23` esboços iniciais de 3 seções e 2 claims; `0` em `in_review`).
   - **Farmacologia Clínica:** o catálogo regulatório ANVISA/CMED/RENAME tem grande volume (`2.257` princípios ativos, `26.634` apresentações, `587` entradas RENAME 2024), mas **`0` de `21` monografias estão publicadas**, **`0` de `19` esquemas posológicos estão `clinically_reviewed`**, **`0` de `12` interações estão publicadas**, **`0` de `10` registros SUS detalhados estão `verified`**, **`0` princípios ativos têm confirmação oficial independente da DCB**, e **`0` registros existem em `medication_dispensing_rules`**.
3. **12 de 40 tabelas `public` (30%) estão com `0` registros em `clinbase_dev`**, evidenciando módulos inteiros ou recursos do MVP apenas modelados no schema:
   - `medical_document_guides` (`0`), `medical_document_fields` (`0`) — **Módulo 08 (Documentos Médicos)** é página estática.
   - `user_favorites` (`0`), `user_history` (`0`) — **`/favoritos` e `/historico`** são placeholders sem serviço nem API.
   - `prescription_templates` (`0`), `prescription_items` (`0`) — **Modelos de prescrição por doença/contexto** não foram implementados.
   - `medication_dispensing_rules` (`0`) — **Requisitos estruturados de prescrição/dispensação ANVISA** não foram implementados.
   - `medication_presentations` (`0`) — substituída de fato por `anvisa_regulatory_products` sem consolidação arquitetural.
   - `medication_price_quotes` (`0`) — **Módulo 06 (Inteligência Econômica regional)** ainda não iniciado.
   - `therapeutic_line_medications` (`0`) — substituído apenas no nível da doença por `disease_active_ingredient_links` (`21`).
   - `guideline_algorithms` (`0`) — motor/UI existem, mas nenhum algoritmo cadastrado.
   - `editorial_impact_alerts` (`0`) — tabela criada na `0000`, sem serviço ou UI.
4. **Lacunas operacionais no `/admin` que bloqueiam o fluxo humano de publicação farmacológica:** não existe CRUD administrativo para editar/revisar/publicar **monografias (`medications`), posologias, interações, regras de dispensação ou acesso SUS**, nem botão/API para um revisor humano **resolver ou rejeitar os `137` itens em quarentena** exibidos apenas em modo leitura em `/admin/sus`.
5. **Ausência de `staging` e `production`:** `wrangler.jsonc` possui apenas os bindings Hyperdrive de desenvolvimento; e-mail transacional real (Resend/domínio verificado), Cloudflare R2, Cron Triggers de monitoramento, exclusão/anonimização LGPD de conta, Termos de Uso/Privacidade e verificação jurídica da marca `CLINBASE` ainda não estão prontos.

---

## 2. Método Objetivo de Medição de Conclusão (Sem Percentuais Artificiais)

Para evitar um número único enganoso, esta auditoria adota **dois denominadores explícitos e independentes**:

### 2.1. Maturidade Funcional da Plataforma (32 Capacidades Centrais dos Domínios A–H)
Critério de pontuação transparente: `COMPLETED = 1,0` · `PARTIAL = 0,5` · `OPEN / DEFERRED / BLOCKED = 0,0`.
- **`COMPLETED`:** `10 / 32` (`31,25%`)
- **`PARTIAL`:** `11 / 32` (`34,38%`)
- **`OPEN` / `DEFERRED`:** `11 / 32` (`34,38%`)
- **Índice ponderado de capacidades de software/plataforma:** `(10 × 1,0 + 11 × 0,5) / 32 = 15,5 / 32 = 48,4%`.

### 2.2. Prontidão de Conteúdo Clínico Publicado (Denominadores Reais em `clinbase_dev`)
- Capítulos clínicos publicados sobre as 29 especialidades cadastradas: **`1 / 29` (`3,4%`)**.
- Monografias clínicas publicadas sobre as 21 criadas: **`0 / 21` (`0,0%`)**.
- Esquemas posológicos revisados (`clinically_reviewed`): **`0 / 19` (`0,0%`)**.
- Interações medicamentosas publicadas: **`0 / 12` (`0,0%`)**.
- Guias de Documentos Médicos (Módulo 08) publicados: **`0 / 4 áreas` (`0,0%`)**.
- Modelos estruturados de prescrição (`prescription_templates`) publicados: **`0` (`0,0%`)**.

> **Conclusão objetiva:** a CLINBASE está em **~48% de maturidade estrutural de engenharia/produto** (com segurança e governança em nível maduro em `dev`), mas em **estágio inicial de acervo clínico publicado (`3,4%` de capítulos e `0%` de monografias/documentos)** — portanto **ainda não pronta para abertura comercial ou monetização**, mas com base sólida para virar rapidamente produto utilizável se focar nos gargalos certos.

---

## 3. Inventário Real do Estado Atual (Git, Código, Banco e Ambiente)

### 3.1. Git, Migrations e Qualidade
- **Branch/HEAD:** `main` → `5b0e7cc` (`main...origin/main [ahead 14]`).
- **Migrations (`drizzle/migrations/`):** `13` arquivos (`0000_initial_schema.sql` a `0012_harden_pharmacology_child_rls.sql`), todos sincronizados com `_journal.json` e aplicados em `clinbase_dev`.
- **Qualidade automatizada (evidência da Etapa 12B):** `qa:gate` `5/5`, `27/27` suítes Vitest (`191/191` testes), `typecheck` `0`, `lint` `0`, `next build` `0`, `qa:db-live` `8/8`.
- **Skills e Rules (`.agents/`):** `2` rules (`clinbase-governance.md` `always_on`; `frontend-design.md` `model_decision`) e `7` Agent Skills especializadas (`clinbase-frontend-design`, `clinbase-database-engineering`, `clinbase-security-audit`, `clinbase-clinical-evidence`, `clinbase-pharmacology`, `clinbase-quality-assurance`, `clinbase-release-validation`).

### 3.2. Inventário Completo das 40 Tabelas `public` em `clinbase_dev` (Read-Only)

| Grupo | Tabela `public` | Linhas | Situação Real |
| --- | --- | ---: | --- |
| **Biblioteca Clínica** | `specialties` | `29` | 29 ativas (`4` com `is_pilot = true`) |
| | `diseases` | `29` | `1` `published` (`ICFEr v1`), `0` `in_review`, `28` `draft` |
| | `disease_sections` | `106` | `3` em ICFEr; `6–7` nos 5 drafts aprofundados; `3` nos 23 esboços |
| | `therapeutic_lines` | `23` | `2` em ICFEr; `3–4` nos 5 aprofundados; `0–1` nos 23 esboços |
| | `therapeutic_line_medications` | `0` | **Vazia** (substituída parcialmente por `disease_active_ingredient_links`) |
| | `guideline_algorithms` | `0` | **Vazia** (UI `AlgorithmViewer` e API existem, 0 algoritmos cadastrados) |
| **Farmacologia Oficial** | `active_ingredients` | `2.257` | `1.982` ANVISA, `235` RENAME, `40` `conflicting`, **`0` DCB confirmada** |
| | `anvisa_regulatory_products` | `26.634` | `26.497` confirmados + `137` em `quarantined` (`0` resolvidos) |
| | `pharmacology_ingestion_runs` | `6` | Histórico de ingestões (`dev`) |
| | `disease_active_ingredient_links` | `21` | `10` em ICFEr publicado; `11` em drafts |
| **Farmacologia Clínica** | `medications` | `21` | **`21/21` em `draft` (`0` publicadas)** |
| | `medication_presentations` | `0` | **Vazia / sobreposta por `anvisa_regulatory_products`** |
| | `medication_dosages` | `19` | **`19/19` em `draft_extracted` (`0` revisadas)** |
| | `medication_interactions` | `12` | **`12/12` em `draft` (`0` publicadas)** |
| | `medication_dispensing_rules` | `0` | **Vazia** (regras estruturadas de receituário não implementadas) |
| **SUS e Economia** | `rename_entries` | `587` | `587/587` `verified` (base **RENAME 2024 2ª ed.**, superada pela 2026) |
| | `medication_sus_status` | `10` | **`10/10` em `pending_verification` (`0` verificadas)** |
| | `medication_price_quotes` | `0` | **Vazia** (Módulo 06 comercial não iniciado) |
| **Prescrição & Docs** | `prescription_templates` | `0` | **Vazia** (sem modelos pré-estruturados por doença) |
| | `prescription_items` | `0` | **Vazia** |
| | `medical_document_guides` | `0` | **Vazia** (Módulo 08 não implementado) |
| | `medical_document_fields` | `0` | **Vazia** |
| **Evidência & Monitoramento** | `source_organizations` | `166` | `103` `verified`, `62` `in_review`, `1` `verification_failed` |
| | `source_organization_specialties` | `211` | Cobertura das 29 especialidades (`2` a `30` orgs/esp.) |
| | `sources` | `64` | `56` `verified`, `8` `superseded` |
| | `content_sources` | `63` | Vínculos capítulo ↔ fonte |
| | `clinical_claims` | `85` | Afirmações rastreadas nas 29 especialidades |
| | `claim_source_links` | `87` | Localizações documentais (`16` ainda `exact` com `page=null`) |
| | `brazilian_applicability_assessments` | `85` | Avaliações Brasil × Internacional |
| | `source_verification_logs` | `228` | Trilha append-only de verificação HTTP/documental |
| | `scientific_monitoring_runs` | `34` | Execuções reais em `dev` |
| | `scientific_monitoring_events` | `148` | `125` `alert_opened`, `20` `detected`, `2` `dismissed`, `1` `resolved` |
| **Governança & Busca** | `content_versions` | `1` | Snapshot imutável `ICFEr v1` (`20.072 B`) |
| | `search_documents` | `1` | Apenas `ICFEr` indexado |
| | `audit_logs` | `860` | Trilha append-only ativa |
| | `editorial_impact_alerts` | `0` | **Vazia** (sem motor ou UI) |
| **Usuários & Produtividade** | `profiles` | `1` | Conta admin dev |
| | `profile_specialty_interests` | `4` | Interesses do perfil dev |
| | `user_favorites` | `0` | **Vazia** (`/favoritos` é placeholder) |
| | `user_history` | `0` | **Vazia** (`/historico` é placeholder) |

---

## 4. Reconstrução da Visão Original × Estado Real (Domínios A–H)

Legenda de estágio máximo efetivamente atingido: `Planejado` → `Documentado` → `Implementado` → `Integrado` → `Testado` → `Validado` → `Disponível para uso` → `Publicado`.

| Domínio | Capacidade da Visão Original | Status | Estágio Máximo Real | Evidência Concreta e Lacunas |
| --- | --- | :---: | --- | --- |
| **A. Biblioteca Clínica** | A1. Taxonomia dinâmica de especialidades + leitura `/biblioteca` e `/biblioteca/[slug]` | `COMPLETED` | **Validado / Disponível (`dev`)** | 29 especialidades no PostgreSQL (`library-service.ts`, `FORCE RLS`), mas `HomePage` (`src/app/page.tsx`) e `ClinicalSidebar.tsx` ainda leem lista estática `INITIAL_SPECIALTIES` com `"Frentes iniciais (4)"` e `maturity` fixo. |
| | A2. Leitor de capítulo via `published_snapshot` imutável (`/biblioteca/[slug]/[diseaseSlug]`) | `COMPLETED` | **Publicado (`dev`: 1 cap.)** | Motor completo (`chapter-service.ts`, `snapshot.ts`, seções copiáveis, linhas terapêuticas, claims inline, histórico, referências). `1/29` capítulo publicado (`ICFEr v1`). |
| | A3. Acervo clínico abrangente (diagnóstico, condutas, diferenciais, procedimentos, protocolos) | `PARTIAL` | **Em rascunho (`draft`)** | `1` publicado (`ICFEr`), `5` aprofundados em `draft` (`DM2`, `PAC`, `DPOC`, `TDM`, `Via Aérea Difícil`) e `23` esboços mínimos (3 seções, 0–1 linhas terapêuticas, 2 claims). Procedimentos práticos e algoritmos visuais (`guideline_algorithms = 0`) ainda ausentes. |
| | A4. Diagnósticos diferenciais, fluxogramas e algoritmos clínicos | `PARTIAL` | **Implementado (sem dados)** | `AlgorithmViewer.tsx` e `/api/admin/evidence/algorithms` implementados e testados, mas `guideline_algorithms` tem **`0` registros** no banco. |
| **B. Farmacologia** | B1. Catálogo nacional oficial (princípios ativos, comerciais, apresentações ANVISA/CMED) | `COMPLETED` | **Validado / Disponível (`dev`)** | `/medicamentos` e `/medicamentos/[slug]` conectados ao PostgreSQL (`2.257` ingredientes, `26.634` apresentações, `5.979` nomes comerciais), com busca `pg_trgm` e quarentena RLS (`137`). Sem confirmação oficial DCB (`0`). |
| | B2. Monografias clínicas (posologias, ajustes, contraindicações, PK/PD, populações especiais) | `PARTIAL` | **Em rascunho (`draft`, sem admin)** | `21` monografias (`10` ICFEr detalhadas, sem `pharmacokinetics`), `19` posologias (`draft_extracted`, `7/19` com `source_id` incorreto — `F-07`). **`0` publicadas** e **nenhum CRUD `/admin/medicamentos`**. |
| | B3. Interações medicamentosas estruturadas | `PARTIAL` | **Em rascunho (`draft`, bugs UI)** | `12` interações cardiovasculares em `draft` (RLS blindado em `12A`). Bug `split(" ")[0]` e `?medicamento=` em `PrescriptionBuilderClient.tsx` (`F-14`); IECA+ARNI só para enalapril (`F-17`). |
| | B4. Requisitos estruturados de prescrição e dispensação (receituário, vias, retenção, validade, modelos ANVISA 18/05/2026) | `OPEN` | **Documentado + Schema vazio** | Tabela `medication_dispensing_rules` criada na `0000`, mas tem **`0` linhas**, sem serviço, sem admin e sem UI dedicada (apenas texto bruto de tarja/restrição da CMED/ANVISA). |
| **C. SUS e Acesso** | C1. Elenco RENAME e diferenciação CBAF/CESAF/CEAF/Hospitalar | `PARTIAL` | **Integrado (defasado/com lacunas)** | `587` entradas de `rename_entries` (RENAME 2024 2ª ed.), mas **RENAME 2026** já vigente (`F-05`) e parser omitiu `dapagliflozina` e errou componente de `furosemida` inj. (`F-06`). |
| | C2. Critérios de acesso, PCDT, medicamentos especializados/alto custo (`medication_sus_status`) | `PARTIAL` | **Em verificação (`pending`)** | `10` registros detalhados para ICFEr em `pending_verification` (bloqueados ao público pela Etapa 12A). Sem fluxo admin de revisão/verificação. |
| | C3. Solicitações, LME/CEAF e Relatório para Demanda Judicial | `OPEN` | **Documentado apenas** | Previsto no Módulo 08 (`medical_document_guides = 0`); ainda sem conteúdo ou interface funcional. |
| **D. Preços e Mercado** | D1. Tetos regulatórios CMED (PF/PMC/PMVG/CAP) separados de preço comercial | `PARTIAL` | **Integrado (competência defasada)** | Exibidos em `/medicamentos/[slug]` com aviso claro de teto regulatório, mas competência `09/10/2026` defasada (`F-05`) e `cmedCompetence` não exibida diretamente na tabela (`F-19`). |
| | D2. Localização configurável (CEP/município/UF) + localização temporária na consulta | `PARTIAL` | **Integrado na conta; ausente na consulta** | CEP/UF/município funcionais no perfil (`/conta`, `/api/location/cep/[cep]`), mas **ainda não conectados** a nenhuma tela de consulta de preços nem há seletor temporário por consulta. |
| | D3. Integração desacoplada com redes de farmácias (Sul + expansão nacional) e comparador de alternativas | `DEFERRED` | **Documentado (Fase 3)** | `medication_price_quotes = 0`; matriz de evidências das 5 redes candidatas documentada (`TECHNICAL_DECISIONS.md`); aguarda validação comercial/jurídica e Fase 3 (corretamente adiado). |
| **E. Prescrição e Documentos** | E1. Construtor de prescrição estruturada Zero-PHI (`/prescricoes`) | `PARTIAL` | **Validado (`dev`) com bugs pontuais** | Funcional, 100% client-side zero-PHI, trava dupla para esquemas revisados, impressão limpa. Pendente corrigir `F-14` (interações) e `F-19` (estado residual ao editar). |
| | E2. Modelos prontos de prescrição por doença/contexto (`prescription_templates` / `prescription_items`) | `OPEN` | **Documentado + Schema vazio** | **`0` linhas**, sem admin, sem exibição em capítulos e sem importação em `/prescricoes`. |
| | E3. Módulo 08 — Documentos Médicos (Receituários, Atestados CFM 2.381/2024, LME/Judicial, Declaração de Óbito) com Modos Aprendizagem + Preenchimento | `OPEN` | **Placeholder estático** | `/documentos` exibe apenas 4 cards descritivos estáticos (`"Sem formulários ativos nesta versão"`); `medical_document_guides = 0`, `medical_document_fields = 0`, sem `/admin/documentos`. |
| **F. Experiência e Aprendizagem** | F1. Busca médica global (`Ctrl+K`) nas 6 categorias + siglas ambíguas + sinônimos | `PARTIAL` | **Integrado parcialmente** | `GlobalSearchDialog.tsx` busca capítulos publicados (`/api/library/search`) e farmacologia (`/api/pharmacology/search`), mas **não** busca protocolos/prescrições/documentos, `search_documents` tem só `1` linha (sem pipeline de indexação multi-entidade nem `exact_aliases` populados), e duplica o bloco `matchedMedications` (`F-19`). |
| | F2. Favoritos e Histórico autenticados + limpeza LGPD (`/favoritos`, `/historico`) | `OPEN` | **Placeholder estático** | Páginas protegidas por auth, mas usam `ModulePlaceholderPage`; `user_favorites = 0`, `user_history = 0`, sem botões de favoritar nem registro de histórico. |
| | F3. Experiência no internato / resumos copiáveis / responsividade / tema claro e escuro | `COMPLETED` | **Validado (`dev`)** | Tema claro/escuro WCAG AA, blocos copiáveis nos capítulos, prescrição responsiva/imprimível, navegação mobile testada. |
| | F4. Home e Sumário Lateral dinâmicos conectados ao banco | `OPEN` | **Estático (desalinhado)** | `src/app/page.tsx` e `ClinicalSidebar.tsx` ainda exibem dados fixos de `INITIAL_SPECIALTIES` (`Frentes iniciais (4)`, `Em curadoria`, `Em breve`) ignorando `ICFEr` publicado e o catálogo de `2.257` princípios ativos. |
| **G. Governança Científica** | G1. Catálogo de fontes e organizações (nacionais e internacionais) + verificação HTTP | `COMPLETED` | **Validado / Disponível (`dev`)** | `166` organizações (`103` verificadas, `62` em revisão, `1` falha), `64` fontes (`56` verificadas, `8` `superseded`), `/evidencias` e `/admin/fontes`. |
| | G2. Rastreabilidade por afirmação clínica (`clinical_claims`) + citações ABNT/Vancouver + aplicabilidade BR | `COMPLETED` | **Validado / Disponível (`dev`)** | `85` claims, `87` vínculos, `85` avaliações BR, exibição inline nos capítulos e workbench em `/admin/evidencias`. Pendências qualitativas em `F-09`, `F-10`, `F-11`, `F-15`. |
| | G3. Fluxo editorial humano, `published_snapshot` imutável e versionamento de capítulos | `COMPLETED` | **Validado / Disponível (`dev`)** | `/admin/biblioteca/doencas/*` e `/admin/revisoes` operacionais, `content_versions` imutável, rollback via nova revisão. |
| | G4. Monitoramento científico e regulatório contínuo (29 especialidades + conectores BR) | `COMPLETED` | **Validado (`dev`)** | `34` runs reais, `148` eventos (`125` alertas abertos), `/admin/monitoramento`, handler `scheduled-monitoring.ts` pronto (Cron ainda desabilitado em `dev`). |
| | G5. Pipeline de ingestão farmacológica idempotente, reconciliação segura, históricos e quarentena | `COMPLETED` | **Endurecido e testado (`dev`)** | Endurecido integralmente na Etapa 12B (`F-02`, `F-04`, `F-08`, `F-16`), validado por `26` testes unitários + `ROLLBACK` em `clinbase_dev` (ingestão nacional real ainda não executada com novo pipeline). |
| | G6. Administração editorial de farmacologia, quarentena e alertas de impacto cruzado | `OPEN` | **Inexistente / Read-only** | `/admin/sus` apenas lista 20 itens da quarentena (sem ação de resolver/rejeitar); não há `/admin/medicamentos`; `editorial_impact_alerts = 0`. |
| **H. Plataforma e Negócio** | H1. Autenticação Better Auth, sessões, perfil expandido e RBAC (`4` papéis) | `COMPLETED` | **Validado (`dev`)** | Cadastro atômico (`0003`), login, logout, reset, perfil em 4 seções, `/admin/usuarios`. |
| | H2. Segurança de banco (`FORCE RLS`, `ActorContext`, roles separadas, zero-PHI) | `COMPLETED` | **Validado (`dev`)** | `40/40` `FORCE RLS`, `0` `SECURITY DEFINER`, `12A` remediou `F-01`/`F-03`, isolamento `clinbase_auth` × `clinbase_app` comprovado. |
| | H3. Conformidade LGPD completa (exclusão/anonimização de conta, limpeza de histórico, Termos e Privacidade) | `PARTIAL` | **Parcial (schema pronto, sem fluxo)** | Zero-PHI comprovado e `profiles.anonymized_at` existe, mas **não há endpoint/UI de exclusão/anonimização de conta**, nem limpeza de histórico, nem páginas de Termos de Uso / Política de Privacidade. |
| | H4. Prontidão de produção (e-mail transacional Resend, `staging`/`production`, R2, backups, Cron) | `OPEN` | **Apenas `dev` operacional** | E-mail em `dev` usa captura local (`/api/dev/mail-outbox`); `wrangler.jsonc` só tem bindings `dev`; `staging`/`production`, R2 e backups automatizados não provisionados. |
| | H5. Marca (`CLINBASE` / INPI / domínios) e monetização/planos | `DEFERRED` | **Documentado (`COMMERCIAL_STRATEGY.md`)** | Corretamente adiado até haver massa crítica de conteúdo publicado; verificação jurídica de marca segue pendente. |

---

## 5. Reconciliação do Histórico: Desvios, Esquecimentos e Duplicações

1. **Funcionalidades originalmente planejadas no MVP que ficaram para trás:**
   - **Módulo 08 (Documentos Médicos — Etapa 1.8):** previsto desde a v1.2.1 com 4 áreas e Modos de Aprendizagem/Preenchimento; permanece placeholder estático (`0` linhas no banco).
   - **Requisitos estruturados de prescrição/dispensação (`medication_dispensing_rules`):** exigência explícita da v1.2.1 (incluindo modelos físicos ANVISA vigentes desde 18/05/2026); hoje `0` linhas e substituído apenas por campos textuais brutos da CMED/ANVISA.
   - **Modelos de prescrição por doença (`prescription_templates`/`prescription_items`):** previstos no Módulo 03; quando a Etapa 9/10 construiu o excelente construtor interativo `/prescricoes`, os modelos pré-estruturados por doença/contexto não foram ligados.
   - **Favoritos e Histórico (`/favoritos`, `/historico` — Etapa 1.7):** placeholders desde a Etapa 1.2.3B (`0` linhas, sem serviço/API).
   - **Admin de Farmacologia e Quarentena (Etapa 1.4):** o painel `/admin` evoluiu fortemente para capítulos/fontes/evidências/monitoramento, mas deixou de fora CRUD de monografias/posologias/interações/SUS e a ação de resolver quarentena em `/admin/sus`.
   - **Alertas de impacto cruzado (`editorial_impact_alerts`):** modelado na `0000`, nunca implementado.
   - **Exclusão/anonimização LGPD de conta e documentos legais públicos (Termos/Privacidade):** previstos no PRD/ADR, sem rota ou API.
2. **Duplicações e desalinhamentos estruturais detectados:**
   - **`medication_presentations` (`0` linhas) × `anvisa_regulatory_products` (`26.634` linhas):** o catálogo oficial adotou `anvisa_regulatory_products` como fonte de apresentações reais, deixando `medication_presentations` órfã (embora referenciada por FKs opcionais em `medication_dosages`, `medication_dispensing_rules`, `medication_sus_status`, `medication_price_quotes` e `prescription_items`). Precisa de decisão formal de unificação/depreciação em `TECHNICAL_DECISIONS.md`.
   - **`therapeutic_line_medications` (`0` linhas) × `disease_active_ingredient_links` (`21` linhas):** o vínculo atual liga doença → princípio ativo, não linha terapêutica específica → medicamento.
   - **Desatualização documental pontual:** `docs/README.md` ainda cita `migrações 0000–0011` (já está em `0012`) e rotas inexistentes (`/farmacologia`, `/admin/farmacologia`, `/admin/farmacologia/quarentena`) em vez das rotas reais (`/medicamentos`, `/medicamentos/[slug]`, `/admin/sus`); `TECHNICAL_DECISIONS.md` possui dois blocos numerados como `ADR-019`; `PRODUCT_VISION.md` e `PRD.md` ainda mencionam "18 especialidades" em trechos antigos (o banco e `CONTENT_MODEL.md` têm 29); `HomePage` e `ClinicalSidebar` ainda usam `INITIAL_SPECIALTIES` estático.
3. **Decisões técnicas legitimamente evoluídas (não são defeitos):**
   - Migração v1.2.1 → v1.3: Supabase → Neon + Hyperdrive + Cloudflare Workers/OpenNext + Drizzle + Better Auth (formalizada e implementada).
   - Expansão de 18 → 20 → 29 especialidades sem privilégio permanente a pilotos (formalizada na Etapa 3; apenas restou `is_pilot = true` em 4 linhas e copy antiga na Home/Sidebar).
   - Antecipação de Inteligência Científica e Monitoramento Contínuo (Etapas 6–8, originalmente Fase 4 no roadmap): agregou diferencial real e rastreabilidade forte, mas consumiu ciclos que atrasaram Favoritos/Histórico, Admin de Farmacologia e Documentos Médicos.

---

## 6. Cobertura Real das 29 Especialidades Médicas (`clinbase_dev`)

> **Regra de honestidade:** uma especialidade **não** está "coberta para uso clínico" apenas por possuir 1 rascunho ou organizações cadastradas. Apenas **1 de 29 especialidades (`Cardiologia`)** possui capítulo publicado hoje (`3,4%`).

| # | Especialidade | Status Real de Cobertura | Pub. | Draft | Seções | Linhas Terap. | Claims / Aval. BR | Orgs. Cient. | Fontes Cap. | Eventos Monit. | Capítulo Existente |
| :-: | --- | --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | --- |
| 1 | **Cardiologia** | **1 publicado (`v1`)** | **1** | 0 | 3 | 2 | 3 / 3 | 11 | 4 | 8 | ICFEr *(publicado)* |
| 2 | **Clínica Médica** | Draft aprofundado | 0 | 1 | 7 | 4 | 7 / 7 | 30 | 8 | 7 | Diabetes Mellitus Tipo 2 *(draft)* |
| 3 | **Infectologia** | Draft aprofundado | 0 | 1 | 7 | 4 | 10 / 10 | 11 | 4 | 9 | PAC no Adulto *(draft)* |
| 4 | **Pneumologia** | Draft aprofundado | 0 | 1 | 7 | 4 | 6 / 6 | 7 | 5 | 4 | DPOC *(draft — GOLD 2027)* |
| 5 | **Psiquiatria** | Draft aprofundado | 0 | 1 | 7 | 4 | 6 / 6 | 7 | 2 | 6 | Transtorno Depressivo Maior *(draft)* |
| 6 | **Anestesiologia** | Draft aprofundado | 0 | 1 | 6 | 3 | 7 / 7 | 8 | 3 | 3 | Manejo de Via Aérea Difícil *(draft)* |
| 7 | **Emergência** | Esboço inicial (`draft`) | 0 | 1 | 3 | 1 | 2 / 2 | 10 | 1 | 3 | Sepse e Choque Séptico *(draft)* |
| 8 | **Urologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 1 | 2 / 2 | 5 | 1 | 7 | HPB e LUTS Masculino *(draft)* |
| 9 | **Terapia Intensiva** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 9 | 1 | 6 | SDRA / ARDS *(draft)* |
| 10 | **Ginecologia e Obstetrícia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 6 | 2 | 6 | Pré-eclâmpsia *(draft)* |
| 11 | **Pediatria** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 4 | 1 | 6 | Bronquiolite Viral Aguda *(draft)* |
| 12 | **Oftalmologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 6 | 2 | 7 | Glaucoma Primário Ângulo Aberto *(draft)* |
| 13 | **Cirurgia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 7 | 1 | 7 | Apendicite Aguda no Adulto *(draft)* |
| 14 | **Reumatologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 6 | 3 | 5 | Artrite Reumatoide *(draft)* |
| 15 | **Neurologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 8 | 3 | 5 | AVC Isquêmico Agudo *(draft)* |
| 16 | **Gastroenterologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 3 | 1 | 4 | DRGE *(draft)* |
| 17 | **Nefrologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 5 | 2 | 6 | Doença Renal Crônica *(draft)* |
| 18 | **Endocrinologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 7 | 2 | 1 | Hipotireoidismo Primário *(draft)* |
| 19 | **Dermatologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 5 | 3 | 7 | Dermatite Atópica *(draft)* |
| 20 | **Hematologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 4 | 1 | 1 | TVP e TEP *(draft)* |
| 21 | **Oncologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 14 | 2 | 3 | Câncer de Mama Inicial *(draft)* |
| 22 | **Neurocirurgia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 2 | 1 | 2 | TCE Grave *(draft)* |
| 23 | **Ortopedia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 2 | 1 | 4 | Fratura Fêmur Proximal Idoso *(draft)* |
| 24 | **Otorrinolaringologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 2 | 1 | 3 | Rinossinusite Aguda e Crônica *(draft)* |
| 25 | **Radiologia e Diag. Imagem** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 6 | 1 | 1 | Nódulo Pulmonar Solitário *(draft)* |
| 26 | **Patologia** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 6 | 1 | 4 | Biomarcadores HER2 Mama *(draft)* |
| 27 | **Medicina de Família e Com.** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 7 | 3 | 8 | HAS na Atenção Primária *(draft)* |
| 28 | **Geriatria** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 2 | 1 | 3 | Delirium no Idoso Hospitalizado *(draft)* |
| 29 | **Medicina Preventiva** | Esboço inicial (`draft`) | 0 | 1 | 3 | 0 | 2 / 2 | 11 | 2 | 2 | Rastreamento CA Colo Útero *(draft)* |

**Diagnóstico de cobertura:** a modelagem dinâmica permite escalar indefinidamente e todas as 29 especialidades têm monitoramento ativo + organizações cadastradas (`2` a `30`, com menor densidade em Neurocirurgia, Ortopedia, Otorrinolaringologia e Geriatria: apenas `2` organizações cada). Contudo, **23 especialidades possuem apenas esboços estruturais (3 seções, 0–1 linhas terapêuticas, 2 claims)** e **`28/29` especialidades exibem `0` capítulos publicados ao usuário final**. Além disso, `62` organizações científicas permanecem `in_review` e `125` eventos de monitoramento seguem com `alert_opened` aguardando triagem editorial.

---

## 7. Reconciliação Regulatória e Científica (Achados Abertos da Etapa 11)

- **Já encerrados com evidência direta (`7`):** `F-01` (`12A`), `F-02` (`12B`), `F-03` (`12A`), `F-04` (`12B`), `F-08` (`12B`), `F-16` (`12B`), `F-18` (`Etapa 11`).
- **Abertos (`13` achados + `4` escopos `UNVERIFIED`):**

| ID | Grav. | Resumo Objetivo | Dependências Necessárias |
| --- | :---: | --- | --- |
| **`F-05`** | `HIGH` | RENAME 2026 (Portaria GM/MS nº 12.741/2026) vigente; CMED `09/10/2026` defasada | **Fonte oficial + Atualização de dados + Validação regulatória + Revisão humana** |
| **`F-06`** | `HIGH` | `dapagliflozina` e `hidralazina` inj. ausentes de `rename_entries`; `furosemida` inj. como `cbaf` | **Implementação de software (`rename-pdf-parser.ts`) + Fonte oficial (RENAME 2026) + Validação regulatória** |
| **`F-07`** | `HIGH` | `7/19` esquemas em `medication_dosages` com `source_id` incorreto/inadequado | **Fonte oficial (HAS, DM2, DRC, FA, Gestação) + Validação clínica + Revisão humana** |
| **`F-09`** | `MEDIUM` | `DM2 Claims #1–#2` ligadas a ADA 2026 (`superseded`) e `Section 2` em vez de `11` | **Documento integral (ADA 2027) + Revisão humana** |
| **`F-10`** | `MEDIUM` | Sobreposição não conciliada entre `PAC Claim #5` (ATS/IDSA 2019) e `#9` (ATS 2025) | **Validação clínica + Decisão editorial humana** |
| **`F-11`** | `MEDIUM` | `16` vínculos `claim_source_links` marcados `exact` com `document_page = null` | **Documento integral (PDFs) ou rebaixamento honesto para `partial` + Revisão humana** |
| **`F-12`** | `MEDIUM` | `6` associações duplicadas por ordem invertida, `77` grupos de sal, `30` reg9 multi-ingrediente | **Implementação de software (ordenação na chave) + Validação farmacêutica/humana** |
| **`F-13`** | `MEDIUM` | `19/21` `medications` com `dcb_name` sem DCB oficial; `visibility` inconsistente em 2 drafts | **Implementação de software/dados + Decisão editorial humana** |
| **`F-14`** | `MEDIUM` | Bugs em `PrescriptionBuilderClient.tsx`: `split(" ")[0]` (omite washout 36h!) e `?medicamento=` | **Implementação de software + Testes unitários** *(sem dependência externa)* |
| **`F-15`** | `MEDIUM` | `ADA 2027` e `DAS 2025` sem DOI/PMID; `DM2 Claim #7` omite insulinas análogas (Portaria SCTIE 13/2026) | **Fonte oficial + Documento integral (PCDT DM2 2026) + Revisão humana** |
| **`F-17`** | `MEDIUM` | Interação IECA+ARNI só para enalapril; `4` pares sem `active_ingredient_b_id` | **Validação clínica + Atualização de dados + Implementação de software (match por classe/ID)** |
| **`F-19`** | `LOW` | `cmedCompetence` ausente na tabela UI; estado residual em `/prescricoes`; bloco duplicado em `GlobalSearchDialog`; quarentena editorial | **Implementação de software** *(sem dependência externa)* |
| **`F-20`** | `LOW` | `TDM Claim #6` composta; `pharmacokinetics = null` nas 10 ICFEr; salto `10 → 10.3` em `SYSTEM_ARCHITECTURE.md` | **Revisão humana + Documentação** |
| **`UV-01`–`UV-04`** | `UNVERIFIED` | PDFs integrais sob paywall (`UV-01`), Lista DCB RDC 955/2024 + RENAME 2026 integral (`UV-02`), bulas oficiais ANVISA (`UV-03`), estoques REMUME/varejo (`UV-04`) | **Documento integral / Fonte oficial / Revisão humana / Parceria externa futura** |

---

## 8. Limitações desta Auditoria (`UNVERIFIED`)

1. **Runtime Cloudflare Workers (`workerd` / `opennextjs-cloudflare preview`):** não foi executado nesta etapa read-only (`UNVERIFIED` desde a última validação em etapas anteriores; recomenda-se revalidar via `npm run build:cf` em etapas com alteração de runtime).
2. **Qualidade clínica linha a linha dos 23 capítulos-esboço (`draft`):** verificou-se a estrutura real no banco (`3` seções, `0–1` linhas, `2` claims cada), mas a validação científica individual de seu conteúdo textual não foi escopo desta etapa (`UNVERIFIED` — exige revisão clínica humana).
3. **Contagem de tabelas do schema `auth` (`auth.auth_users`, `auth.auth_sessions`):** intencionalmente inacessíveis à role `clinbase_app` (isolamento comprovado); não foi aberta conexão privilegiada nesta etapa (`UNVERIFIED`, apenas `public.profiles = 1` confirmado).
4. **Disponibilidade jurídica de marca (`CLINBASE` / INPI / domínios) e termos comerciais das 5 redes de farmácias candidatas:** permanecem sem validação externa (`UNVERIFIED`).
