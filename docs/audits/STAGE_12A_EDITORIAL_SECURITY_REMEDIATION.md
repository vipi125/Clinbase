# CLINBASE — ETAPA 12A: REMEDIAÇÃO DE SEGURANÇA EDITORIAL (F-01 E F-03)

**Data:** `01/01/2027` (`America/Sao_Paulo`, UTC-3)  
**Escopo estrito:** Hardening de RLS e defesa em profundidade na camada de serviço para os achados **`F-01` (`CRITICAL`)** e **`F-03` (`HIGH`)** da auditoria independente da Etapa 11 ([STAGE_11_FINDINGS_REGISTER.md](./STAGE_11_FINDINGS_REGISTER.md)).  
**Banco alvo:** exclusivamente `clinbase_dev` (Neon `aws-sa-east-1`, `CLINBASE_DB_ENV=dev`). Sem alterações em dados clínicos, sem ingestões, sem publicação, sem `git push` e sem deploy.

---

## 1. Causas Técnicas Confirmadas

### `F-01` (`CRITICAL`) — `medication_dosages` e `medication_interactions`
1. **Camada PostgreSQL RLS (`0001_roles_triggers_rls_and_indexes.sql:1230-1286`):**
   - `medication_dosages_select_policy` liberava `SELECT` para `anon`/`reader` verificando apenas a publicação da monografia pai (`m.published_version_id IS NOT NULL`), sem exigir `clinical_review_status = 'clinically_reviewed'` nem `m.editorial_status = 'published'`.
   - `medication_interactions_select_policy` liberava `SELECT` para `anon`/`reader` verificando apenas `m.published_version_id IS NOT NULL` em `medication_a_id`, sem exigir `editorial_status = 'published'` nem `m.editorial_status = 'published'`.
2. **Camada de serviço (`src/services/pharmacology/pharmacology-service.ts:427-466`):**
   - `getPharmacologyDetailBySlug` consultava `medicationDosages` e `medicationInteractions` apenas pelo `medicationId`, omitindo filtros explícitos de `clinicalReviewStatus = 'clinically_reviewed'` e `editorialStatus = 'published'` para leitores públicos (`!isEditorialViewer`).
3. **Efeito real:** embora hoje `anon`/`reader` vissem `0` registros porque `21/21` monografias estão em `draft`, a publicação de qualquer monografia liberaria imediatamente esquemas `draft_extracted`/`unreviewed` e interações `draft`/`in_review`/`approved` associados a ela.

### `F-03` (`HIGH`) — `medication_sus_status`
1. **Contorno via `OR` de políticas `PERMISSIVE` no PostgreSQL (`0001:1344-1359` vs. `0011:255-268`):**
   - A política legada `medication_sus_status_select_policy` (`0001`) liberava `SELECT` para `anon`/`reader` quando `medications` pai estava publicada, sem verificar `verification_status = 'verified'`.
   - Como políticas `PERMISSIVE` no PostgreSQL são combinadas com operador **`OR`**, ela contornava a trava `verification_status = 'verified'` de `medication_sus_status_select_verified_official` (`0011`) assim que a monografia pai fosse publicada.
2. **Camada de serviço (`src/services/pharmacology/pharmacology-service.ts:483-485`):**
   - `getPharmacologyDetailBySlug` consultava `medicationSusStatus` sem exigir `verificationStatus = 'verified'` para `!isEditorialViewer`.

---

## 2. Políticas RLS Corrigidas e Migration Criada/Aplicada

**Migration criada:** [`drizzle/migrations/0012_harden_pharmacology_child_rls.sql`](../../drizzle/migrations/0012_harden_pharmacology_child_rls.sql) (registrada em [`drizzle/migrations/meta/_journal.json`](../../drizzle/migrations/meta/_journal.json), `idx = 12`).  
**Aplicação:** aplicada exclusivamente em `clinbase_dev` via `npm run db:migrate:dev` (`DIRECT_DATABASE_URL_DEV`, `neondb_owner`, `13` migrations aplicadas ao todo).  
**Invariantes preservadas:** `ENABLE` + `FORCE ROW LEVEL SECURITY` em `40/40` tabelas `public`, **0 funções `SECURITY DEFINER`**, **0 políticas `TO PUBLIC`**, isolamento `clinbase_app` × `clinbase_auth` intacto.

| Tabela | Política `PERMISSIVE` Substituída | Política `RESTRICTIVE` (`AND`) Adicionada | Regra para Público (`anon` / `reader`) | Regra para Editorial (`editor` / `clinical_reviewer` / `admin`) |
| --- | --- | --- | --- | --- |
| `public.medication_dosages` | `medication_dosages_select_policy` (`TO clinbase_app`) | `medication_dosages_restrict_public_reviewed` (`AS RESTRICTIVE FOR SELECT TO clinbase_app`) | `clinical_review_status = 'clinically_reviewed'` **E** monografia pai publicada (`published_version_id IS NOT NULL`, `editorial_status = 'published'`, `is_demo_placeholder = false`, e `visibility = 'public_selected'` para `anon`) | Acesso integral preservado |
| `public.medication_interactions` | `medication_interactions_select_policy` (`TO clinbase_app`) | `medication_interactions_restrict_public_published` (`AS RESTRICTIVE FOR SELECT TO clinbase_app`) | `editorial_status = 'published'` **E** monografia `medication_a_id` publicada (mesmos critérios de visibilidade) | Acesso integral preservado |
| `public.medication_sus_status` | `medication_sus_status_select_policy` (`TO clinbase_app`) *(preservando `medication_sus_status_select_verified_official` que também exige `verified`)* | `medication_sus_status_restrict_public_verified` (`AS RESTRICTIVE FOR SELECT TO clinbase_app`) | **`verification_status = 'verified'` obrigatório via `AND`**, eliminando qualquer contorno por `OR` de políticas permissivas | Acesso integral preservado |

### Procedimento de Rollback Documentado (Somente `dev`, caso necessário)
> Como políticas `RESTRICTIVE` são aditivas e reversíveis sem perda de dados, eventual rollback técnico consistiria em: (1) `DROP POLICY IF EXISTS` das 3 políticas `*_restrict_public_*`; (2) recriar as políticas `*_select_policy` anteriores da migration `0001`. **Não executar rollback em ambiente com monografias publicadas**, pois reabriria `F-01` e `F-03`.

---

## 3. Serviços e Caminhos de Acesso Corrigidos

Auditoria recursiva de `src/**` confirmou que `src/services/pharmacology/pharmacology-service.ts` (`getPharmacologyDetailBySlug`) é o único ponto de leitura das 3 tabelas, alimentando:
- Página de detalhe: `src/app/medicamentos/[slug]/page.tsx`
- Endpoint JSON: `src/app/api/pharmacology/[slug]/route.ts`
- Construtor de prescrição: `src/components/prescriptions/PrescriptionBuilderClient.tsx`
- Componentes de monografia: `src/components/pharmacology/MonographSections.tsx`

Em [`src/services/pharmacology/pharmacology-service.ts`](../../src/services/pharmacology/pharmacology-service.ts), adicionados filtros explícitos de defesa em profundidade para `!isEditorialViewer`:
- `medications`: `editorialStatus = 'published'`, `publishedVersionId IS NOT NULL`, `isDemoPlaceholder = false` e, para `anon`, `visibility = 'public_selected'`.
- `medicationDosages`: `clinicalReviewStatus = 'clinically_reviewed'`.
- `medicationInteractions`: `editorialStatus = 'published'`.
- `medicationSusStatus`: `verificationStatus = 'verified'`.

`searchPharmacologyCatalog` (`src/services/pharmacology/catalog-search.ts`) e `loadLinkedMedicationsForPublishedChapter` não consultam as 3 tabelas (utilizam apenas `active_ingredients`, `anvisa_regulatory_products`, `rename_entries` com `verification_status = 'verified'` e capítulos `published`).

---

## 4. Matriz de Permissões Validada no PostgreSQL Real (`clinbase_dev`)

Executada em transação única com **fixtures sintéticos isolados** (`3` princípios ativos + `Med A` publicada `public_selected` + `Med B` publicada `authenticated_only` + `Med C` em `draft`, contendo filhos em todos os estados do schema: `clinically_reviewed`/`draft_extracted`/`unreviewed`, `published`/`draft`/`in_review`/`approved`, `verified`/`pending_verification`/`superseded`) seguida de **`ROLLBACK` integral** (0 fixtures persistidos; 0 dados clínicos reais alterados).

| Role / Ator | `medication_dosages` (6 sintéticos) | `medication_interactions` (7 sintéticos) | `medication_sus_status` (5 sintéticos) | JOINs e Escrita |
| --- | --- | --- | --- | --- |
| **`anon`** | **1/6** (apenas `A:clinically_reviewed`; 0 `draft_extracted`, 0 `unreviewed`, 0 `Med B`, 0 `Med C`) | **1/7** (apenas `A:published`; 0 `draft`/`in_review`/`approved`, 0 `Med B`, 0 `Med C`) | **2/5** (apenas `A:verified` + `C:verified` oficial; 0 `pending_verification`, 0 `superseded`) | JOINs idênticos aos `SELECT` diretos |
| **`reader`** | **2/6** (apenas `A` + `B` `clinically_reviewed`; 0 pendentes/drafts) | **2/7** (apenas `A` + `B` `published`; 0 pendentes/drafts) | **2/5** (apenas `verified`; 0 `pending_verification`/`superseded`) | JOINs idênticos aos `SELECT` diretos |
| **`editor`** | **6/6** | **7/7** | **5/5** | `INSERT` permitido em `Med C draft`; bloqueado (`42501`) em `Med A published` |
| **`clinical_reviewer`** | **6/6** | **7/7** | **5/5** | `UPDATE` permitido em `Med A published` |
| **`admin`** | **6/6** | **7/7** | **5/5** | Acesso integral preservado |
| **`system_monitor`** | **0/6** | **0/7** | **0/5** | Default-deny preservado |
| **`invalid_role`** | **0/6** | **0/7** | **0/5** | Default-deny preservado |
| **`clinbase_auth`** | **`42501` (`permission denied`)** | **`42501` (`permission denied`)** | **`42501` (`permission denied`)** | Isolamento estrito preservado |

**Verificação pós-rollback em `clinbase_dev`:**
- `0` registros `__stage12a*` remanescentes.
- Dados clínicos reais intactos: `0` monografias fora de `draft`, `0` dosagens fora de `draft_extracted`, `0` interações fora de `draft`, `0` registros SUS fora de `pending_verification`, `1` capítulo publicado (`ICFEr v1`, `20.072 B`).

---

## 5. Riscos Residuais e Itens Fora do Escopo da Etapa 12A

Permanecem abertos para as próximas etapas (não modificados nesta etapa por limite explícito de escopo):
- **`F-02`, `F-04`, `F-08`, `F-16`:** hardening do pipeline de ingestão nacional (`ingest-national-br.ts`, `ingestion-engine.ts`, histórico `name_history`/`regulatory_history`).
- **`F-05`, `F-06`:** atualização regulatória para RENAME 2026 (Portaria GM/MS nº 12.741/2026), competência CMED recente e recuperação de `dapagliflozina` em `rename_entries`.
- **`F-07`, `F-13`, `F-14`, `F-17`:** correção dos `7` `source_id` em `medication_dosages`, padronização de `medications.dcb_name`/`visibility`, matching de interações por ID em `PrescriptionBuilderClient.tsx` e expansão de interações de classe IECA.
- **`F-09` a `F-12`, `F-15`, `F-19`, `F-20`:** rastreabilidade documental dos capítulos draft e refinamentos de UI.
- **Observação residual de escrita editorial:** a política `medication_dosages_write_editor_drafts_only` permite que um `editor` insira/edite filhos em monografias em `draft` (que seguem ocultas para o público enquanto `published_version_id IS NULL`); caso se deseje impedir futuramente que um `editor` marque `clinical_review_status = 'clinically_reviewed'` em um rascunho antes da revisão clínica, pode-se adicionar trigger/check específico em etapa posterior.

---

## 6. Situação Final de F-01 e F-03

- **`F-01`:** **CORRIGIDO E VALIDADO** (banco `clinbase_dev` + camada de serviço + testes unitários + regressão live com `ROLLBACK`).
- **`F-03`:** **CORRIGIDO E VALIDADO** (banco `clinbase_dev` + camada de serviço + testes unitários + regressão live com `ROLLBACK`).
