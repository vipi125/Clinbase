# CLINBASE — ETAPA 12C-B: RELATÓRIO DE IMPLEMENTAÇÃO
## Consolidação da Experiência, Busca Global e Padronização Editorial

**Data:** `02/01/2027` (`America/Sao_Paulo`, UTC-3)  
**Branch:** `main`  
**Commit base preservado:** `0582e181c3a760b6b57ef1f6aba11ee5092a3c01` (`0582e18`, `main...origin/main [ahead 17]`)  
**Banco conectado e verificado:** `clinbase_dev` (Neon PostgreSQL, role `clinbase_app`, 13 migrations `0000`–`0012`)  
**Operações externas/remotas:** Nenhuma (`git push`, `merge`, `deploy` e ingestão nacional **não executados**).

---

## 1. Resumo Executivo

A Etapa 12C-B reduziu a distância entre a infraestrutura real da CLINBASE e a experiência efetivamente entregue ao usuário, sem alterar a identidade editorial (Proposta A), sem criar migrations desnecessárias e sem enfraquecer `FORCE RLS` ou a governança clínica.

Foram concluídas e validadas as quatro frentes autorizadas:
1. **`F-13` (Padronização farmacológica com trilha auditável):** padronização de `visibility = 'authenticated_only'` nos `2` drafts divergentes (`losartana-potassica` e `cloridrato-de-hidralazina`) e alinhamento de `medications.dcb_name = NULL` nos `19` drafts cujo `active_ingredient` não possui `identity_classification = 'official_dcb_confirmed'`, com registro imutável em `public.audit_logs` (`stage12cb_f13_medication_metadata_standardized`) e correção estrutural em `scripts/pharmacology/seed-icfer-monographs.ts`. Nenhum registro em `active_ingredients` foi apagado ou fundido por semelhança textual; todas as `21` monografias permanecem em `draft`.
2. **`F-19` (Higiene de UX e segurança de exibição):** eliminação da duplicação do bloco `matchedMedications` em `GlobalSearchDialog.tsx`, exibição explícita de `cmedCompetence` (Competência CMED) em `/medicamentos/[slug]`, e filtro explícito de quarentena/confiança (`quarantine_status IN ('none', 'resolved_confirmed')` e `match_confidence IN ('official_id_confirmed', 'strong_documentary_match')`) em `loadLinkedMedicationsForPublishedChapter`.
3. **Busca Global Extensível + Siglas Ambíguas + Home & Sidebar Dinâmicas:** criação do dicionário auditável de siglas ambíguas brasileiras (`src/services/library/ambiguous-acronyms.ts`), refinamento do matcher de busca para tokens curtos (`<= 3` chars), endpoint `GET /api/library/overview` sob `FORCE RLS`, evolução de `GlobalSearchDialog.tsx` (debounce, controle anti-race via `requestSeqRef` + `AbortController`, deduplicação, 6 escopos da visão do produto com transparência de cobertura sem resultados fictícios, estados `loading`/`empty`/`error` e navegação por teclado), e conexão real da Home (`src/app/page.tsx` + `HomePageView.tsx`) e `ClinicalSidebar.tsx` às especialidades ativas do PostgreSQL (eliminando a divisão artificial `"Frentes iniciais (4)"`).
4. **Consistência Documental:** correções em `docs/README.md` (migrations `0000`–`0012`, rotas reais `/medicamentos` e `/admin/sus`, distinção honesta entre `dev`, em curadoria e planejado), `docs/architecture/TECHNICAL_DECISIONS.md` (eliminação da duplicação de `ADR-019` → `ADR-16`, `ADR-17`, `ADR-18` com preservação histórica), `docs/architecture/SYSTEM_ARCHITECTURE.md` (salto `10 → 10.3/10.4` corrigido para `10.1/10.2`), `docs/product/PRODUCT_VISION.md` e `docs/product/PRD.md` (`18 → 29` especialidades ativas com nota histórica preservada).

---

## 2. Evidência da Padronização Farmacológica (`F-13`) em `clinbase_dev`

- **Verificação prévia (leitura direta em `clinbase_dev`):**
  - `21/21` registros de `public.medications` em `editorial_status = 'draft'`, `21/21` com `active_ingredient_id` válido (`0` órfãos).
  - `21/21` `active_ingredients` vinculados tinham `dcb_name IS NULL` e `identity_classification IN ('official_anvisa_name', 'official_rename_name')` (`0` `official_dcb_confirmed`).
  - `19/21` `medications` tinham `dcb_name` preenchido sem confirmação DCB oficial.
  - `2/21` (`losartana-potassica` e `cloridrato-de-hidralazina`) tinham `visibility = 'public_selected'` vs. `'authenticated_only'` nos demais `19/21` (causa raiz: `scripts/pharmacology/seed-icfer-monographs.ts:1690`).
- **Remediação auditada aplicada sob `clinbase_app` + `withActorTransaction` + guardas `F-16`:**
  - `visibilityUpdatedCount = 2` (`losartana-potassica`, `cloridrato-de-hidralazina` → `authenticated_only`).
  - `dcbAlignedCount = 19` (`dcb_name` alinhado para `NULL` até importação real da Lista Consolidada DCB RDC nº 955/2024).
  - `audit_logs`: gravada ação imutável `stage12cb_f13_medication_metadata_standardized` com `previousVisibility`/`newVisibility` e `previousDcbName`/`newDcbName` de cada registro.
  - **Estado pós-remediação verificado no PostgreSQL:** `total_meds = 21`, `draft_meds = 21`, `auth_only_meds = 21`, `public_selected_meds = 0`, `unconfirmed_dcb_leaks = 0`, `orphan_meds = 0`.
  - **Preservado sem alteração:** `2.257` `active_ingredients` (os `6` pares de associações invertidas e `77` grupos de sais seguem documentados para tratamento controlado na Etapa 12D, sem exclusão ou fusão automática), `26.634` apresentações ANVISA/CMED, `137` itens em quarentena e `0` publicações automáticas.

---

## 3. Alterações de Código, Busca Global, Navegação e Documentação

### Arquivos criados
- `src/services/library/ambiguous-acronyms.ts` — dicionário explícito e auditável de siglas clínicas ambíguas brasileiras (`IRA`, `IC`, `FA`, `DM`, `BAV`, `TV`, `PAC`, `EA`) e helper `resolveAmbiguousAcronym`.
- `src/app/api/library/overview/route.ts` — endpoint `GET /api/library/overview` (`force-dynamic`, `Cache-Control: no-store`, `FORCE RLS`) retornando apenas especialidades ativas e contagens reais de capítulos publicados visíveis ao ator atual.
- `src/components/home/HomePageView.tsx` — apresentação editorial pura da página inicial (Proposta A) conectada a dados dinâmicos, diferenciando especialidades com conteúdo publicado das demais especialidades cadastradas em curadoria, com degradação limpa quando o banco está indisponível.
- `tests/unit/stage12c-b-search-navigation-consistency.test.tsx` — 8 testes automatizados cobrindo `F-19`, siglas ambíguas, race conditions, erro 503, estado vazio, navegação por teclado, Home/Sidebar dinâmicas e verificações estruturais `F-13`/`F-19`.
- `docs/audits/STAGE_12C_B_IMPLEMENTATION_REPORT.md` — este relatório.

### Arquivos modificados
- `scripts/pharmacology/seed-icfer-monographs.ts` — corrige `visibility` para `"authenticated_only"` e restringe gravação de `dcbName`/`dcbCode` a `identityClassification === "official_dcb_confirmed"`.
- `src/services/pharmacology/pharmacology-service.ts` — adiciona filtros explícitos de `quarantineStatus` e `matchConfidence` em `loadLinkedMedicationsForPublishedChapter`.
- `src/app/medicamentos/[slug]/page.tsx` — exibe `cmedCompetence` no texto de contexto e em coluna dedicada `"Competência CMED"` na tabela de tetos regulatórios CMED.
- `src/services/library/library-service.ts` e `src/services/library/index.ts` — adiciona `matchesSearchToken` (proteção de fronteira de palavra para consultas curtas `<= 3` caracteres) e exporta utilitários de siglas ambíguas.
- `src/app/api/library/search/route.ts` — retorna `ambiguousAcronym` junto aos capítulos estritamente publicados.
- `src/domain/navigation.ts` — adiciona tipo `DynamicSpecialtyNavItem` e atualiza status/links honestos em `PLATFORM_MODULES`.
- `src/components/layout/GlobalSearchDialog.tsx` — corrige duplicação `F-19` de `matchedMedications`, implementa abas extensíveis para as 6 categorias da visão do produto, aviso de desambiguação de siglas ambíguas, proteção anti-respostas obsoletas (`requestSeqRef` + `AbortController`), deduplicação por ID, estados explícitos `loading`/`empty`/`error` e navegação por teclado (`↑`/`↓`/`Enter`/`Esc`).
- `src/components/layout/ClinicalSidebar.tsx` — substitui agrupamento artificial `"Frentes iniciais (4)"` por especialidades dinâmicas (`Com conteúdo publicado` vs. `Em curadoria` / `Todas cadastradas`).
- `src/components/layout/AppShell.tsx` — hidrata especialidades reais via `/api/library/overview` (com degradação silenciosa quando offline/JSDOM) e compartilha com `ClinicalSidebar` e `GlobalSearchDialog`.
- `src/app/page.tsx` — Server Component dinâmico carregando `loadLibraryOverviewForCurrentActor()` sob `FORCE RLS`.
- `tests/unit/shell.test.tsx` — atualizado para renderizar `HomePageView` e mockar `useRouter`, mantendo 100% das asserções originais.
- `docs/README.md`, `docs/architecture/TECHNICAL_DECISIONS.md`, `docs/architecture/SYSTEM_ARCHITECTURE.md`, `docs/product/PRODUCT_VISION.md`, `docs/product/PRD.md`, `docs/audits/STAGE_11_FINDINGS_REGISTER.md` e `docs/audits/PROJECT_BACKLOG_MASTER.md`.

---

## 4. Validações Executadas e Resultados

| Validação | Comando | Resultado | Escopo Comprovado |
| --- | --- | --- | --- |
| Quality Gate completo | `npm run qa:gate` | **APROVADO (5/5 etapas em 34,8s)** | `qa:db-static` (13 migrations, 40/40 RLS, 0 `SECURITY DEFINER`, 263 arquivos sem segredos), `qa:docs-env` (8/8 docs/rules, 7/7 skills), `typecheck` (`tsc --noEmit`), `lint` (`eslint`), `vitest` (**29/29 arquivos, 211/211 testes**). |
| Auditoria live PostgreSQL | `npm run qa:db-live` | **APROVADO (8/8 verificações em `clinbase_dev`)** | `40/40` tabelas `public` com `ENABLE + FORCE RLS`, `0` `SECURITY DEFINER`, default-deny, `0` vazamentos para `anon`, snapshot ICFEr v1 íntegro (`20.072 B`), `29` especialidades, `2.257` ingredientes, `26.634` apresentações, `137` quarentena, `21` monografias `draft`. |
| Build de produção Next.js | `npm run build` | **APROVADO (41s; compilado em 9,5s)** | Compilação completa de todas as rotas, incluindo `ƒ /`, `ƒ /api/library/overview`, `ƒ /api/library/search` e preservação de `○ /documentos` estática. |

---

## 5. Limitações Conhecidas e Próximos Passos

- **Escopo propositalmente não alterado nesta etapa:**
  - Não foi executada nova ingestão nacional, atualização RENAME 2026 ou CMED (reservado para Etapa 12D).
  - As 21 monografias, 19 posologias, 12 interações e 28 capítulos em rascunho permanecem não publicados até revisão clínica humana.
  - As categorias *Protocolos independentes*, *Modelos de prescrição* e *Documentos Médicos* na busca global operam com arquitetura pronta e aviso transparente de cobertura editorial (sem resultados fictícios) até que seus módulos sejam populados nas Etapas 14 e 15.
  - Os itens remanescentes de `F-20` (`TDM Claim #6` e `pharmacokinetics` nas monografias ICFEr) dependem de revisão clínica humana e permanecem abertos no backlog.
- **Próximo passo recomendado:**
  - **Etapa 12D** (atualização regulatória controlada: `rename-pdf-parser.ts` + RENAME 2026 + CMED recente + DCB oficial + ordenação de associações `F-12`) ou **Etapa 13** (painel editorial `/admin/medicamentos` e resolução auditável de quarentena em `/admin/sus`, além do saneamento documental dos 5 capítulos prioritários `BL-07`).
