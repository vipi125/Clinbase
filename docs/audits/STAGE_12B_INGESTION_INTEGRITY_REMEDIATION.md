# CLINBASE — ETAPA 12B: REMEDIAÇÃO DO PIPELINE DE INGESTÃO FARMACOLÓGICA (`F-02`, `F-04`, `F-08` E `F-16`)

**Data:** `01/01/2027` (`America/Sao_Paulo`, UTC-3)  
**Escopo estrito:** Hardening de integridade, idempotência, reconciliação farmacológica, histórico auditável e guardas operacionais do pipeline de ingestão para os achados **`F-02` (`CRITICAL`)**, **`F-04` (`HIGH`)**, **`F-08` (`HIGH`)** e **`F-16` (`MEDIUM`)** da auditoria independente da Etapa 11 ([STAGE_11_FINDINGS_REGISTER.md](./STAGE_11_FINDINGS_REGISTER.md)).  
**Base preservada:** Etapa 12A (`cd6565d`, migration `0012_harden_pharmacology_child_rls.sql` e políticas `RESTRICTIVE` intactas).  
**Restrição cumprida integralmente:** **nenhuma ingestão nacional foi executada** e **nenhum registro farmacológico existente em `clinbase_dev` foi alterado**.

---

## 1. Causas Técnicas dos Quatro Achados

### `F-02` (`CRITICAL`) — Perda de decisões humanas (`resolved_confirmed`) e apagamento de `official_dcb_confirmed` / `dcb_code`
- **Causa raiz em `scripts/pharmacology/ingest-national-br.ts`:**
  1. No `onConflictDoUpdate` de `public.anvisa_regulatory_products`, o script preservava `quarantine_status = 'resolved_confirmed'`, mas sobrescrevia incondicionalmente `match_confidence = excluded.match_confidence` (ex.: `'conflicting'`). Como RLS e busca pública exigem `match_confidence IN ('official_id_confirmed', 'strong_documentary_match')`, qualquer reexecução voltava a ocultar silenciosamente conflitos já resolvidos por revisão humana.
  2. No `onConflictDoUpdate` de `public.active_ingredients`, o script sobrescrevia incondicionalmente `dcb_name`, `dcb_code`, `identity_classification`, `identity_verification_method` e `identity_source_version` pelos valores calculados na execução atual. Uma reexecução sem `--dcb-csv` apagava `official_dcb_confirmed` e zerava `dcb_code` para `NULL`.

### `F-04` (`HIGH`) — Falsos positivos na reconciliação ANVISA 9 dígitos (`firstSubToken` e `PRINCIPIO_ATIVO` vazio)
- **Causa raiz em `src/services/pharmacology/ingestion-engine.ts:821-826`:**
  1. `firstSubToken = normalizedSubstance.split(/\s+|\+/)[0]` aceitava concordância de substância quando ambos os nomes compartilhavam apenas a primeira palavra — um prefixo de sal comum (`"cloridrato"`, `"maleato"`, `"sulfato"`, `"fosfato"`). Assim, pares de fármacos completamente distintos (ex.: *cloridrato de sertralina* vs. *cloridrato de fluoxetina*) podiam ser confirmados como `official_id_confirmed`.
  2. `!regPaNorm` aprovava automaticamente a identidade quando o campo `PRINCIPIO_ATIVO` vinha vazio no arquivo `DADOS_ABERTOS_MEDICAMENTOS.csv`.
  3. Ingredientes com apresentações apenas `probable_text_match` ou `unconfirmed` eram promovidos indevidamente para `confidence = 'strong_documentary_match'` no mapa de ingredientes.

### `F-08` (`HIGH`) — `name_history` e `regulatory_history` nunca populados
- **Causa raiz em `scripts/pharmacology/ingest-national-br.ts`:**
  - As colunas JSONB `active_ingredients.name_history` e `anvisa_regulatory_products.regulatory_history` (criadas na migration `0011`) não eram lidas nem comparadas durante o upsert nacional, permanecendo permanentemente vazias (`[]`) mesmo diante de mudanças de nome, códigos, preços CMED ou situação regulatória.

### `F-16` (`MEDIUM`) — Quarentena omitida em `ingest-official-br.ts` e scripts sem trava explícita de ambiente
- **Causa raiz em `scripts/pharmacology/ingest-official-br.ts`, `ingest-national-br.ts` e `seed-icfer-monographs.ts`:**
  1. `ingest-official-br.ts` inseria registros `conflicting` sem preencher `quarantine_status`, `quarantine_reason`, `quarantined_at`, `first_seen_run_id` ou `last_seen_run_id`, deixando-os com `quarantine_status = 'none'` (invisíveis na fila `/admin/sus`).
  2. Os três scripts de escrita confiavam apenas na presença de `LOCAL_APP_DATABASE_URL` em `.env.local`, sem exigir `CLINBASE_DB_ENV=dev`, sem bloquear pooler/produção/roles privilegiadas e sem confirmar `SELECT current_database(), current_user` no PostgreSQL conectado antes de mutar dados.
  3. Execuções interrompidas ou com falhas parciais não possuíam política explícita de status terminal (`failed` / `partial_failure` / `completed_with_warnings`).

---

## 2. Arquivos Envolvidos

| Arquivo | Papel na Etapa 12B |
| --- | --- |
| [`src/services/pharmacology/ingestion-integrity.ts`](../../src/services/pharmacology/ingestion-integrity.ts) *(novo)* | Núcleo determinístico de integridade: `decomposeSubstanceComponents`, `extractActiveMoietySignature`, `evaluateAnvisaCmedSubstanceAgreement` (F-04), `mergeIngredientStateForIngestion` e `mergeProductStateForIngestion` (F-02, F-08, F-16B), `assertSafePharmacologyIngestionEnv`, `assertConnectedDatabaseIdentity` e `resolveIngestionRunStatus` (F-16). |
| [`src/services/pharmacology/ingestion-engine.ts`](../../src/services/pharmacology/ingestion-engine.ts) | Substituição integral da lógica vulnerável (`firstSubToken` / `!regPaNorm`) por `evaluateAnvisaCmedSubstanceAgreement`; quarentena para registro ANVISA 9 dígitos ausente; eliminação de promoção indevida para `strong_documentary_match`; suporte a `unverified` em `classifyIngredientIdentity`; aceitação de cabeçalho DCB com espaço ou underscore. |
| [`src/services/pharmacology/index.ts`](../../src/services/pharmacology/index.ts) | Reexportação das funções e tipos de `ingestion-integrity.ts`. |
| [`src/db/schema/pharmacology.ts`](../../src/db/schema/pharmacology.ts) | Ampliação retrocompatível dos tipos TypeScript `PharmacologyNameHistoryEntry` e `PharmacologyRegulatoryHistoryEntry` (`newName`, `changedFields`, `previousValues`, `newValues`, `referenceDate`, `runId`, `origin`, `sourceName`, `competenceLabel`, `reason`). |
| [`scripts/pharmacology/ingest-national-br.ts`](../../scripts/pharmacology/ingest-national-br.ts) | Guarda explícita de ambiente + comprovação `current_database()/current_user`; leitura prévia integral de `active_ingredients` e `anvisa_regulatory_products` (incluindo históricos); merge determinístico idempotente + defesa adicional em SQL `CASE` no `onConflictDoUpdate`; atualização consistente de identificadores (`ean1`, `ggrem_code`, `anvisa_registration_13`); gravação de `name_history` e `regulatory_history`; registro de falha fatal (`INGESTION_INTERRUPTED_FATAL`, `status: 'failed'`). |
| [`scripts/pharmacology/ingest-official-br.ts`](../../scripts/pharmacology/ingest-official-br.ts) | Guarda explícita de ambiente + `assertConnectedDatabaseIdentity`; preenchimento de `quarantineStatus`, `quarantineReason`, `quarantinedAt`, `firstSeenRunId`, `lastSeenRunId`; uso de `resolveIngestionRunStatus`. |
| [`scripts/pharmacology/seed-icfer-monographs.ts`](../../scripts/pharmacology/seed-icfer-monographs.ts) | Guarda explícita de ambiente (`assertSafePharmacologyIngestionEnv`) e comprovação no banco (`assertConnectedDatabaseIdentity`). |
| [`tests/unit/stage12b-ingestion-integrity.test.ts`](../../tests/unit/stage12b-ingestion-integrity.test.ts) *(novo)* | Suíte dedicada com **26 testes de regressão** cobrindo todos os cenários obrigatórios de `F-02`, `F-04`, `F-08` e `F-16`. |

---

## 3. Regras Anteriores vs. Novas Regras

| Dimensão | Regra Anterior (Vulnerável) | Nova Regra (Etapa 12B) |
| --- | --- | --- |
| **Conflito resolvido (`resolved_confirmed` / `resolved_rejected`)** | Preservava `quarantine_status`, mas sobrescrevia `match_confidence` com `'conflicting'`, reocultando o produto. | Preserva integralmente `quarantine_status`, `match_confidence`, `quarantine_reason`, `quarantine_audit_note`, `quarantine_resolved_at` e `quarantine_resolved_by` na camada de merge **e** em cláusula SQL `CASE` no `onConflictDoUpdate`. |
| **Confirmação DCB sem `--dcb-csv`** | Sobrescrevia `dcb_code = NULL`, `dcb_name = NULL` e rebaixava `official_dcb_confirmed`. | Jamais apaga `official_dcb_confirmed`, `dcb_code` ou `dcb_name` quando executada sem `--dcb-csv` (merge + `COALESCE` SQL). |
| **Novo `--dcb-csv` divergente** | Sobrescrevia silenciosamente a confirmação anterior. | Preserva a confirmação anterior, gera inconsistência `DCB_CONFIRMATION_DIVERGENCE`, registra evento `system_reconciliation` em `name_history` e marca a execução como `completed_with_warnings`. |
| **Reconciliação ANVISA 9 dígitos** | Aprovava se `firstSubToken` batesse (ex.: `"cloridrato"`) ou se `PRINCIPIO_ATIVO` estivesse vazio. | **Na dúvida, não confirmar:** `PRINCIPIO_ATIVO` vazio → `unconfirmed` + `quarantined`; associações exigem 100% dos componentes; divergência de sal/éster/hidrato com mesmo radical ativo → `probable_text_match` + `quarantined`; divergência de código DCB ou substância → `conflicting` + `quarantined`; reg9 ausente na ANVISA → `probable_text_match` + `quarantined`. |
| **Históricos (`name_history`, `regulatory_history`)** | Nunca populados (`[]`). | Gravados exclusivamente quando há mudança real de campo monitorado; zero eventos na 1ª inserção e em reexecuções idênticas; deduplicação contra replay; preservação de `previousValues`/`newValues`, fonte, data de referência (`null` se desconhecida, sem inventar datas), `runId` e origem (`source_raw` vs. `system_reconciliation`). |
| **Quarentena ativa (`quarantined`)** | Podia ser omitida (`ingest-official-br.ts`) ou liberada em reexecução. | Preenchida em todos os caminhos de ingestão; reexecução automática nunca remove `quarantined` nem promove `match_confidence` (defesa no merge + SQL `CASE`). |
| **Guarda de ambiente e falhas** | Checava apenas `if (!localAppUrl)`. | Exige `CLINBASE_DB_ENV=dev`, rejeita `NODE_ENV=production`, pooler, marcador `prod`, banco `!= clinbase_dev` ou role `!= clinbase_app`; confirma `SELECT current_database(), current_user` no PostgreSQL antes de escrever; falhas parciais → `partial_failure`; interrupção/aborto → `failed`. |

---

## 4. Migrations e Banco de Dados

- **Migrations criadas nesta etapa:** **Nenhuma (`0`)**.
- **Justificativa técnica:** todas as colunas necessárias (`active_ingredients.name_history`, `anvisa_regulatory_products.regulatory_history`, `quarantine_status`, `quarantine_reason`, `quarantine_audit_note`, `quarantined_at`, `quarantine_resolved_at`, `quarantine_resolved_by`, `diff_summary`, `inconsistencies`, `identity_*`, `dcb_*`) já existem no schema PostgreSQL desde as migrations `0010` e `0011`. Os objetos JSONB foram estendidos de forma 100% retrocompatível em TypeScript sem alteração de DDL.
- **Integridade preservada:** `13/13` migrations (`0000`–`0012`) inalteradas, incluindo integralmente `0012_harden_pharmacology_child_rls.sql` da Etapa 12A; `40/40` tabelas `public` com `ENABLE + FORCE ROW LEVEL SECURITY`; **0** funções `SECURITY DEFINER`.
- **Rollback técnico (se necessário):** como não há DDL, eventual reversão resume-se a reverter o commit da Etapa 12B via `git revert`, sem impacto no schema ou nos dados do banco.

---

## 5. Testes Executados e Classificação Honesta das Evidências

| Tipo de Validação | Escopo / Comando | Resultado | Classificação |
| --- | --- | --- | --- |
| **Auditoria estática SQL/RLS/segredos** | `npm run qa:db-static` | `6/6 OK` (`13` migrations, `40/40` `FORCE RLS`, `0` `SECURITY DEFINER`, `254` arquivos limpos) | `TESTADO` |
| **Auditoria docs/rules/skills/env** | `npm run qa:docs-env` | `8/8 OK` | `TESTADO` |
| **TypeScript strict** | `npm run typecheck` | `0` erros | `TESTADO` |
| **ESLint** | `npm run lint` | `0` erros, `0` warnings | `TESTADO` |
| **Vitest — suíte Stage 12B** | `tests/unit/stage12b-ingestion-integrity.test.ts` | **`26/26` aprovados** (`F-02`, `F-04`, `F-08`, `F-16`) | `TESTADO` |
| **Vitest — suíte completa** | `npm run test` | **`27/27` arquivos, `191/191` testes aprovados** | `TESTADO` |
| **Validação transacional real no PostgreSQL `clinbase_dev` com `ROLLBACK`** | Script isolado em `scratch/stage12b-live-rollback-test.ts` com fixtures `__stage12b*` + `ROLLBACK` integral | **`3/3` blocos `passed: true`**; pós-rollback `leftoverFixtures = 0` e contagens reais idênticas (`2.257` ingredientes, `26.634` produtos, `137` quarentena, `6` runs, `587` RENAME) | `VALIDADO NO BANCO` *(exclusivamente em transação sintética com `ROLLBACK`)* |
| **Auditoria live read-only RLS** | `npm run qa:db-live` | **`8/8 OK`** em `clinbase_dev` (`clinbase_app`), snapshot ICFEr v1 intacto (`20.072 B`) | `VALIDADO NO BANCO` |
| **Build Next.js** | `npm run build` | Compilação concluída com sucesso (`0` erros) | `TESTADO` |
| **Ingestão nacional real (ANVISA/CMED/RENAME)** | **NÃO EXECUTADA (proibição explícita da Etapa 12B)** | Nenhum registro real alterado | `NÃO VERIFICADO` *(aguarda autorização futura dedicada)* |

---

## 6. Detalhamento das Evidências de Integridade

### 6.1 Idempotência (`F-02`)
- **Unitário:** primeira ingestão gera `changed: true, historyAppended: false, history: []`; reexecução idêntica produz `changed: false, historyAppended: false` com estado final 100% preservado.
- **PostgreSQL `clinbase_dev` (`ROLLBACK`):** reexecução de `onConflictDoUpdate` sobre ingrediente e produto sintéticos sem alterações produziu `nameHistoryLen: 0` e `regulatoryHistoryLen: 0`.

### 6.2 Preservação de Decisões Humanas e DCB (`F-02`)
- **Unitário e PostgreSQL (`ROLLBACK`):**
  - Ingrediente `official_dcb_confirmed` (`dcbCode: "99881"`) reprocessado sem `--dcb-csv` manteve `identityClassification: "official_dcb_confirmed"`, `dcbCode: "99881"` e `dcbName: "Fármaco Sintético 12B"`.
  - Ingrediente `official_dcb_confirmed` reprocessado com `--dcb-csv` divergente preservou `01850`/`Carvedilol`, emitiu `DCB_CONFIRMATION_DIVERGENCE` e gravou evento `system_reconciliation` em `nameHistory`.
  - Produto `resolved_confirmed` com `matchConfidence: "official_id_confirmed"` submetido deliberadamente a `excluded.match_confidence = 'conflicting'` e `excluded.quarantine_status = 'quarantined'` manteve **`resolved_confirmed`** e **`official_id_confirmed`** no PostgreSQL real (provando simultaneamente a camada de merge e a defesa SQL `CASE`).
  - Produto `resolved_rejected` preservou `resolved_rejected` e `conflicting` mesmo quando a nova fonte sugeriu `official_id_confirmed`.

### 6.3 Reconciliação Farmacológica (`F-04`)
- Eliminado `firstSubToken`: pares como *cloridrato de sertralina* × *cloridrato de fluoxetina*, *maleato de enalapril* × *maleato de dexclorfeniramina*, *sulfato de morfina* × *sulfato ferroso* e *fosfato de codeína* × *fosfato de oseltamivir* retornam `substance_conflict` + `conflicting` + `quarantined`.
- `PRINCIPIO_ATIVO` vazio (`""`, `"   "`, `null`, `undefined`) retorna `missing_anvisa_active_ingredient` + `unconfirmed` + `quarantined` (e ingrediente classificado como `unverified`, jamais `strong_documentary_match`).
- Mesmo princípio ativo com sais/hidratos diferentes (*cloridrato* vs. *hiclato de doxiciclina*, *losartana potássica* vs. *sódica*, *amoxicilina tri-hidratada* vs. *amoxicilina*, *succinato* vs. *tartarato de metoprolol*) retorna `salt_or_form_divergence` + `probable_text_match` + `quarantined`.
- Associações de 2 e 3 princípios ativos exigem correspondência integral independente da ordem; associações parciais entram em `conflicting` + `quarantined`.
- Conflito entre códigos DCB oficiais retorna `dcb_anvisa_conflict` + `conflicting` + `quarantined`.
- Registro ANVISA 9 dígitos não encontrado retorna `ANVISA_REG9_NOT_FOUND` + `probable_text_match` + `quarantined`.
- Apresentações com concentração ou forma farmacêutica distintas sob o mesmo `reg9` mantêm `dedupKey`, `concentrationText` e `pharmaceuticalForm` independentes.

### 6.4 Histórico Regulatório e de Nomes (`F-08`)
- `name_history` e `regulatory_history` gravam alterações reais de nome, códigos (`ean1`, `ggremCode`, `anvisaRegistration13`, `dcbCode`), preços CMED, situação regulatória e divergências DCB.
- Eventos preservam `previousValues`, `newValues`, `changedFields`, fonte, `referenceDate`/`competenceLabel` (`null` quando desconhecida, sem fabricar data), `runId` e `origin` (`source_raw` vs. `system_reconciliation`).
- Ausência de dados (`null → null`) e reexecuções idênticas ou replays com mesmo `runId` não geram duplicatas.
- Validação real no PostgreSQL (`ROLLBACK`) confirmou persistência JSONB de `regulatory_history` (`length: 1`) apenas após alteração real de `pmc_18_cents` (`2900 → 3100`) e `cmed_competence`.

### 6.5 Proteção de Ambiente, Quarentena e Falhas (`F-16`)
- `assertSafePharmacologyIngestionEnv` bloqueou nos testes: ausência de `CLINBASE_DB_ENV`, ausência de `LOCAL_APP_DATABASE_URL`, `CLINBASE_DB_ENV=staging`/`production`, `NODE_ENV=production`, endpoint `-pooler.`, marcador `prod`, banco diferente de `clinbase_dev` e role privilegiada (`neondb_owner`).
- `assertConnectedDatabaseIdentity` comprovou `clinbase_dev` / `clinbase_app` no PostgreSQL real e rejeita divergência de banco/role.
- Produto em quarentena submetido a `excluded.quarantine_status = 'none'` permaneceu `quarantined` tanto no merge quanto no SQL `CASE` do PostgreSQL real.
- `resolveIngestionRunStatus` distingue `failed` (aborto/erro fatal), `partial_failure` (`failedChunks > 0`), `completed_with_warnings` e `completed`; `ingest-national-br.ts` grava registro terminal `failed` (`INGESTION_INTERRUPTED_FATAL`) em caso de erro que interrompa a transação principal.

---

## 7. Riscos Residuais

1. **Execução nacional real ainda não realizada (intencional):** o pipeline endurecido foi validado por 26 testes unitários e por transação sintética com `ROLLBACK` no PostgreSQL real `clinbase_dev`, mas ainda não foi executado em carga completa contra os `26.634` registros reais (aguarda autorização específica em etapa futura).
2. **Dados atuais no banco ainda refletem a ingestão anterior (Etapa 10):** `F-05` (RENAME 2026 e CMED mais recente), `F-06` (`dapagliflozina` e `furosemida` injetável em `rename_entries`) e `F-12` (6 pares de associações invertidas já presentes em `active_ingredients` e 30 registros ANVISA multi-ingrediente) permanecem abertos e fora do escopo da Etapa 12B.
3. **Resolução humana em UI de quarentena:** a tabela `anvisa_regulatory_products` suporta e agora protege integralmente `resolved_confirmed` / `resolved_rejected` e `quarantine_resolved_by`, mas o fluxo operacional de revisão humana em `/admin/sus` deve sempre exigir preenchimento explícito de `quarantine_audit_note` e `match_confidence` coerente ao resolver um item.
4. **Demais achados fora de escopo da Etapa 12B:** `F-07`, `F-09`–`F-15`, `F-17`, `F-19` e `F-20` continuam registrados em [STAGE_11_FINDINGS_REGISTER.md](./STAGE_11_FINDINGS_REGISTER.md) para etapas dedicadas.
