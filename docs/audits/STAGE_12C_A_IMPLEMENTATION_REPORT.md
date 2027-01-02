# CLINBASE — ETAPA 12C-A: RELATÓRIO DE IMPLEMENTAÇÃO (`F-14`, `F-17` E `F-07`)

**Data:** `02/01/2027` (`America/Sao_Paulo`, UTC-3)  
**Baseline preservada:** `5e2736c` (Auditoria Etapa 10.5) → `2458759` (`docs(audit): record stage 12c-a implementation readiness`).  
**Banco utilizado:** exclusivamente Neon PostgreSQL **`clinbase_dev`** (`clinbase_app`), `CLINBASE_DB_ENV=dev`.  
**Políticas RLS preservadas:** `0` migrations criadas; `40/40` tabelas `public` com `ENABLE + FORCE RLS`; migration `0012` (Etapa 12A) e hardening de ingestão (Etapa 12B) 100% intactos.

---

## 1. Código Implementado

| Arquivo | Natureza da Alteração | Achado |
| --- | --- | :---: |
| [`src/services/pharmacology/interaction-matcher.ts`](../../src/services/pharmacology/interaction-matcher.ts) *(novo)* | Módulo determinístico de composição farmacológica (`buildPharmacologicalComposition`), classificação de escopo de regra (`inferInteractionRuleStructure`) e avaliação em 3 níveis (`evaluatePrescriptionInteractions`): **Nível 1** (`activeIngredientId` bidirecional), **Nível 2** (equivalências moleculares validadas — sais, hidratos, ordem de componentes e aliases validados como `sacubitril+valsartana`), **Nível 3** (regras editoriais explícitas de classe/grupo — `ACE_INHIBITOR`, `ARNI`, `ARB`, `NON_DHP_CCB`, `DIGITALIS`, `SYSTEMIC_NSAID`). Distingue explicitamente 3 estados (`confirmed_interactions_found`, `unvalidated_candidates_only`, `no_registered_interaction`), bloqueia absolutamente regras `draft`/`pending`/`rejected` de aparecerem como confirmadas e elimina duplicatas. | `F-14`, `F-17` |
| [`src/services/pharmacology/index.ts`](../../src/services/pharmacology/index.ts) | Reexportação pública das funções e tipos de `interaction-matcher.ts`. | `F-14`, `F-17` |
| [`src/services/pharmacology/pharmacology-service.ts`](../../src/services/pharmacology/pharmacology-service.ts) | Ampliação do DTO `PharmacologyInteractionDetail` com `dedupKey`, `medicationAId`, `medicationBId`, `activeIngredientAId`, `activeIngredientBId`, `sourceIngredientSlug`, `sourceIngredientName`, `interactionScope`, `sourceClassKey`, `targetClassKey`; consulta **bidirecional** (`A×B` e `B×A`) e compatível com ingredientes sem `medication_id` (os `14` IECAs e o 2º registro ARNI `valsartana-sacubitril`), preservando integralmente o filtro `editorialStatus = 'published'` para `anon`/`reader` (Etapa 12A). | `F-14`, `F-17` |
| [`src/components/prescriptions/PrescriptionBuilderClient.tsx`](../../src/components/prescriptions/PrescriptionBuilderClient.tsx) | Remoção definitiva de `.split(" ")[0]`; inclusão de `activeIngredientId`, `dcbName`, `dcbCode` e `isCombination` em `StructuredPrescriptionItem`; adoção de `evaluatePrescriptionInteractions`; registro de interações em `handleSelectCatalogIngredient`, no `useEffect(initialIngredientSlug)` (`?medicamento=`) e em `handleStartEdit`; ressincronização de `selectedProductId` e limpeza de `appliedScheme`; distinção clara na UI entre interação confirmada publicada, candidata não validada (somente contexto editorial) e ausência de interação cadastrada (com aviso de não certificação). | `F-14`, `F-17` |
| [`scripts/pharmacology/seed-icfer-monographs.ts`](../../scripts/pharmacology/seed-icfer-monographs.ts) | Adição de `sourceId: sql\`excluded.source_id\`` no `onConflictDoUpdate` de `medicationDosages` e atualização dos 7 esquemas `F-07` no código do seed para `sourceKey: null` com marcador explícito `[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA]`. *(Script não foi executado como ingestão; alteração apenas no código-fonte para impedir regressão futura.)* | `F-07` |
| [`tests/unit/stage12c-a-prescription-interactions.test.tsx`](../../tests/unit/stage12c-a-prescription-interactions.test.tsx) *(novo)* | Suíte dedicada com `12` testes abrangentes cobrindo todos os cenários `A–N` (motor, serviço e interface `/prescricoes`). | `F-14`, `F-17`, `F-07` |

---

## 2. Dados Efetivamente Alterados em `clinbase_dev` (Com Trilha Imutável em `public.audit_logs`)

Todas as mutações ocorreram em transação única autenticada (`admin`, `clinbase_app` em `clinbase_dev`, após validação `assertSafePharmacologyIngestionEnv` + `assertConnectedDatabaseIdentity`), preservando integralmente o status `draft`/`draft_extracted` e **100% dos conteúdos clínicos**.

### 2.1. `F-07` — `7` registros em `public.medication_dosages` (desvinculação de `source_id` incorreto)

| # | `dedup_key` | `dosageId` | `source_id` Anterior (`previousSourceTitle`) | `source_id` Novo | `clinical_review_status` | `audit_logs.id` |
| :-: | --- | --- | --- | :---: | :---: | --- |
| 1 | `dosage:carvedilol:has:adult` | `c30c58cd-7f71-4381-ab8c-b3be3653c966` | `4cb1e95a-...` (SBC Diretriz IC 2021) | `NULL` | `draft_extracted` | `569eca5f-0c7a-4efd-9f84-c98d9dd165c6` |
| 2 | `dosage:dapagliflozina:dm2-drc:adult` | `f3f18a2a-90ba-44d3-8e94-310b60ac6db0` | `4544fa08-...` (PCDT ICFEr 2024) | `NULL` | `draft_extracted` | `f882e4ce-f60e-49e7-84be-37a41c65f90e` |
| 3 | `dosage:bisoprolol:fa-controle-fc:adult` | `b62ebda2-a594-491d-8e6e-2f4ca5407b86` | `9b625333-...` (ESC 2021 Heart Failure) | `NULL` | `draft_extracted` | `bca0a973-2aaf-49fc-b4a8-1cc869b6fc8c` |
| 4 | `dosage:hidralazina:obstetricia-vo:pregnant` | `8e0a491d-3742-4c33-a8b4-3b9bc3ed2eb1` | `2ab3a628-...` (RENAME 2024 2ª ed.) | `NULL` | `draft_extracted` | `436c3744-04aa-4dd9-9248-f2c3a20d152f` |
| 5 | `dosage:espironolactona:has-resistente:adult` | `ec920b97-4773-422c-83af-1cc5dc15b1ae` | `2ab3a628-...` (RENAME 2024 2ª ed.) | `NULL` | `draft_extracted` | `71142a1e-7d1b-439a-9b6d-ce437b3fde2d` |
| 6 | `dosage:losartana:has:adult` | `32b8b021-7692-41c4-87ee-2f182207dbcf` | `2ab3a628-...` (RENAME 2024 2ª ed.) | `NULL` | `draft_extracted` | `6bcd96c2-fa91-4397-80c3-da14b467bd7f` |
| 7 | `dosage:enalapril:has:adult` | `d2bab62e-539c-4eda-abdd-45fe89247f5f` | `2ab3a628-...` (RENAME 2024 2ª ed.) | `NULL` | `draft_extracted` | `3a7fafd8-47f1-4870-b664-0eacab36178f` |

Cada entrada de auditoria (`action = 'stage12ca_f07_invalid_dosage_source_unlinked'`, `entity_type = 'medication_dosage'`) preserva `previousSourceId`, `previousSourceTitle`, `previousSourceLocation`, `newSourceId: null`, `newSourceLocation`, `classification`, `reason`, `operation`, `actorId` e `recordedAtIso`.

### 2.2. `F-17` — `1` registro em `public.medication_interactions` (par inequívoco)

| `dedup_key` | `interactionId` | `active_ingredient_b_id` Anterior | `active_ingredient_b_id` Novo | `editorial_status` | `audit_logs.id` |
| --- | --- | :---: | --- | :---: | --- |
| `inter:furosemida:digoxina` | `9599101a-4215-4211-968a-b402e087a653` | `NULL` | `1d55933c-037f-4ee7-97ba-b91f751c93fd` (`digoxina`) | `draft` | `a671d9ce-2bb5-4fd3-ae53-f683c7b57541` |

---

## 3. Dados Explicitamente NÃO Alterados

- **Conteúdo clínico das 19 posologias:** nenhuma dose, via, frequência, intervalo, indicação, população ou `clinical_review_status` (`19/19` em `draft_extracted`) foi alterado. Os `12` esquemas de ICFEr mantiveram integralmente seus `source_id` (`ESC 2021`/`ESC 2023`).
- **3 registros de interação com `active_ingredient_b_id = NULL` (mantidos intencionalmente):**
  - `inter:carvedilol:verapamil-diltiazem` e `inter:bisoprolol:verapamil-diltiazem` → representam **grupo farmacológico** (`NON_DHP_CCB`: verapamil + diltiazem); não foram reduzidos a um único ingrediente.
  - `inter:enalapril:aines-triple-whammy` → representa **classe inteira** (`SYSTEMIC_NSAID`); não foi vinculado a um AINE individual.
- **Status editorial e publicação:** `0` monografias publicadas (`21/21` `draft`), `0` posologias revisadas (`19/19` `draft_extracted`), `0` interações publicadas (`12/12` `draft`), `0` registros SUS promovidos (`10/10` `pending_verification`), `1` capítulo publicado (`ICFEr v1`, snapshot `20.072 B` intacto).
- **Catálogo regulatório:** `active_ingredients` (`2.257`), `anvisa_regulatory_products` (`26.634`, `137` em quarentena), `rename_entries` (`587`) e `pharmacology_ingestion_runs` (`6`) 100% intocados.

---

## 4. Testes Unitários e de Interface (Validação de Software)

- **Suíte dedicada `tests/unit/stage12c-a-prescription-interactions.test.tsx`:** **`12/12` aprovados**, cobrindo:
  - Todos os `7` IECAs individuais reais do catálogo (`enalapril`, `captopril`, `ramipril`, `lisinopril`, `lisinopril di-hidratado`, `perindopril`, `cloridrato de benazepril`) × ARNI.
  - Todas as `8` associações fixas contendo IECA reais do catálogo (`Maleato de Enalapril + Hidroclorotiazida`, `Besilato de Anlodipino + Ramipril`, `Hidroclorotiazida + Ramipril`, `Indapamida + Perindopril*`, `Besilato de Anlodipino + Perindopril Arginina`, `Besilato de Anlodipino + Indapamida + Perindopril Arginina`, `Besilato de Anlodipino + Cloridrato de Benazepril`) × ARNI.
  - Ambos os registros ARNI (`sacubitril-valsartana-sodica-hidratada` e `valsartana-sacubitril`) e ordem invertida.
  - BRA isolado (`Valsartana`, `Losartana Potássica`, `Valsartana + Hidroclorotiazida`, `Candesartana Cilexetila`) sem confusão com ARNI.
  - Falsos positivos por sais compartilhados (`Cloridrato de Sertralina` + `Cloridrato de Metformina`; `Maleato de Dexclorfeniramina` + ARNI).
  - Bloqueio absoluto de regras `draft`, `in_review` e `rejected` tanto no matcher quanto na UI.
  - Consulta bidirecional (`A×B` e `B×A`) + serviço `getPharmacologyDetailBySlug` para IECA sem `medication_id` (`captopril`) com filtro `published` para `anon`.
  - Fluxo UI integrado de `?medicamento=`, adição do 2º item (`Maleato de Enalapril`), ausência de duplicação (`1` alerta), edição de item existente e **zero PHI** (apenas `GET`).
  - Verificação estática de ausência de `.split(" ")[0]` e correção de `seed-icfer-monographs.ts`.
- **Suíte completa Vitest (`npm run test`):** **`28/28` arquivos, `203/203` testes aprovados**.
- **`npm run qa:gate`:** `5/5 PASS` (`qa:db-static`, `qa:docs-env`, `typecheck`, `lint`, `vitest`).
- **`npm run build`:** compilado com sucesso (`0` erros).

---

## 5. Testes no PostgreSQL Real (`clinbase_dev` — Validação de Banco)

- **Teste transacional com fixtures sintéticos (`__stage12ca*`) e `ROLLBACK` integral (`clinbase_dev`, `clinbase_app`):**
  1. `anon` viu exatamente `1` interação sintética (`editorial_status = 'published'`) e `0` `draft`.
  2. `reader` viu exatamente `1` interação sintética (`published`) e `0` `draft`.
  3. `invalid_role` e `system_monitor` viram **`0`** linhas (`default-deny` preservado).
  4. `admin` viu as `2` interações sintéticas (`1` `published` + `1` `draft`).
  5. Matcher bidirecional sobre o retorno real do PostgreSQL confirmou `1` alerta em `A×B` e `1` alerta em `B×A` para `Valsartana + Sacubitril` × `Maleato de Enalapril + Hidroclorotiazida`.
  6. Auditoria confirmada em `public.audit_logs`: `7` registros `stage12ca_f07_invalid_dosage_source_unlinked` + `1` registro `stage12ca_f17_interaction_partner_linked` preservados e protegidos por `trg_audit_logs_immutable`.
  7. Pós-`ROLLBACK`: `leftoverFixtures = 0` e `anonVisibleRealInteractions = 0`.
- **`npm run qa:db-live`:** **`8/8 PASS`** (`40/40 FORCE RLS`, `0 SECURITY DEFINER`, `0` vazamentos, snapshot ICFEr v1 `20.072 B` intacto).

---

## 6. Validações de Segurança

- Políticas `RESTRICTIVE` e `PERMISSIVE` da migration `0012` (Etapa 12A) mantidas intactas.
- Nenhuma função `SECURITY DEFINER` adicionada; `0` políticas `TO PUBLIC`; `0` segredos literais (`259` arquivos escaneados).
- `audit_logs` permanece estritamente append-only (`trg_audit_logs_immutable` em `UPDATE` e `DELETE`).
- Fluxo `/prescricoes` permanece 100% client-side e zero-PHI.

---

## 7. Limitações

- Como **`12/12` interações reais permanecem em `editorial_status = 'draft'`** (por exigência explícita de governança e da Etapa 12C-A), usuários públicos (`anon`/`reader`) continuam vendo `0` alertas confirmados no ambiente atual até que as monografias e interações passem por **revisão clínica humana e publicação editorial** (Etapa 14).
- O motor de classes cobre de forma fechada e auditável as classes mapeadas (`ACE_INHIBITOR`, `ARNI`, `ARB`, `NON_DHP_CCB`, `DIGITALIS`, `SYSTEMIC_NSAID`, `BETA_BLOCKER_HF`, `LOOP_DIURETIC`, `MRA`, `SGLT2I`), não constituindo sistema universal de interações medicamentosas (aviso de cobertura parcial mantido em destaque na UI).

---

## 8. Pendências Clínicas (Revisão Humana Obrigatória)

1. Revisão clínica e publicação humana das `10` monografias de ICFEr, `19` esquemas posológicos e `12` interações (incluindo a regra de washout de 36h `IECA × ARNI`).
2. Validação médica específica da posologia oral de **hidralazina na gestação** (`dosage:hidralazina:obstetricia-vo:pregnant`).
3. Decisão clínica sobre eventual desdobramento de `dosage:dapagliflozina:dm2-drc:adult` em dois esquemas (DM2 vs. DRC) e futura extensão de `triple whammy` para `BRA + AINE` / `ARNI + AINE`.

---

## 9. Pendências Documentais (Fontes Externas para Encerramento Definitivo de `F-07`)

1. Cadastrar em `public.sources` e conferir página a página:
   - **Diretriz Brasileira de Hipertensão Arterial (SBC)** (e bulas ANVISA pertinentes) — para `carvedilol:has`, `espironolactona:has-resistente`, `losartana:has` e `enalapril:has`.
   - **ESC 2024 Guidelines for the management of Atrial Fibrillation** e/ou **Diretriz Brasileira de FA (SBC)** — para `bisoprolol:fa-controle-fc`.
   - **Manual de Gestação de Alto Risco — Ministério da Saúde** — para `hidralazina:obstetricia-vo:pregnant`.
2. Conferir PDFs integrais (`UV-01`) de `PCDT DM2 2026` e `PCDT DRC` (já cadastrados em `public.sources`) para vincular `dosage:dapagliflozina:dm2-drc:adult`.
