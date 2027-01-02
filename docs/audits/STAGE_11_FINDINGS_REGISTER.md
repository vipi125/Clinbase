# CLINBASE — ETAPA 11 (ANEXO 4): REGISTRO PADRONIZADO DE ACHADOS (`FINDINGS REGISTER`)

Classificação adotada: `CRITICAL` | `HIGH` | `MEDIUM` | `LOW` | `UNVERIFIED` | `PASS`.

---

## 1. Achados Críticos (`CRITICAL`)

### `F-01` — Vazamento latente de `medication_dosages` (`draft_extracted`) e `medication_interactions` (`draft`) pós-publicação da monografia
- **Categoria:** Segurança / RLS / Integridade Editorial
- **Gravidade:** `CRITICAL`
- **Registro / Arquivo / Entidade:** `drizzle/migrations/0001_roles_triggers_rls_and_indexes.sql:1230-1286`; `src/services/pharmacology/pharmacology-service.ts:446-485`
- **Descrição objetiva:** Políticas `medication_dosages_select_policy` e `medication_interactions_select_policy` liberam leitura pública quando `medications.published_version_id IS NOT NULL`, sem exigir `clinical_review_status = 'clinically_reviewed'` nem `editorial_status = 'published'`. O serviço `getPharmacologyDetailBySlug` também omite esses filtros para leitores públicos.
- **Evidência encontrada:** Inspeção direta de `pg_policies` em `clinbase_dev` + código-fonte. Hoje `anon`/`reader` veem `0` linhas apenas porque `21/21` monografias estão em `draft`.
- **Fonte original e localização exata:** `pg_catalog.pg_policies` (`medication_dosages_select_policy`, `medication_interactions_select_policy`); `pharmacology-service.ts:446-485`.
- **Impacto potencial:** Exposição imediata de esquemas posológicos não revisados (`draft_extracted`) e interações em rascunho ao usuário público no instante em que qualquer monografia for publicada.
- **Recomendação:** Criar migration `0012` exigindo `clinical_review_status = 'clinically_reviewed'` e `editorial_status = 'published'` nas policies `SELECT` para `anon`/`reader`, e aplicar os mesmos filtros explícitos em `getPharmacologyDetailBySlug`.
- **Exige revisão humana:** Não (correção técnica/arquitetural obrigatória antes de publicar monografias).
- **Estado:** Confirmado *(histórico Etapa 11)* → **Remediado na Etapa 12A** via migration `0012_harden_pharmacology_child_rls.sql` (políticas `PERMISSIVE` atualizadas + políticas `RESTRICTIVE` `AND`) e filtros explícitos em `src/services/pharmacology/pharmacology-service.ts`, validado no PostgreSQL real `clinbase_dev` (ver [STAGE_12A_EDITORIAL_SECURITY_REMEDIATION.md](./STAGE_12A_EDITORIAL_SECURITY_REMEDIATION.md)).

### `F-02` — Reexecução da ingestão nacional rebaixa conflitos já resolvidos (`resolved_confirmed`) e apaga `official_dcb_confirmed`
- **Categoria:** Integridade de Dados / Ingestão Farmacológica
- **Gravidade:** `CRITICAL`
- **Registro / Arquivo / Entidade:** `scripts/pharmacology/ingest-national-br.ts:229-248, 281-295, 370-375`
- **Descrição objetiva:** `onConflictDoUpdate` em `anvisa_regulatory_products` preserva `quarantine_status = 'resolved_confirmed'`, mas sobrescreve `match_confidence = excluded.match_confidence` (`'conflicting'`), fazendo o registro sumir novamente do catálogo público (pois RLS/busca exigem `match_confidence IN ('official_id_confirmed', 'strong_documentary_match')`). Em `active_ingredients`, sobrescreve `dcb_code`/`identity_classification` incondicionalmente, destruindo `official_dcb_confirmed` se rodada sem `--dcb-csv`.
- **Evidência encontrada:** Leitura linha a linha de `ingest-national-br.ts:229-248, 370-375` cruzada com `0011:101-104` e `catalog-search.ts:40-42`.
- **Fonte original e localização exata:** `scripts/pharmacology/ingest-national-br.ts:229-248, 370-375`.
- **Impacto potencial:** Perda silenciosa de auditoria farmacêutica humana já concluída em reingestões mensais da CMED/ANVISA.
- **Recomendação:** Preservar `match_confidence` com `CASE WHEN quarantine_status IN ('resolved_confirmed', 'resolved_rejected') THEN anvisa_regulatory_products.match_confidence ELSE excluded.match_confidence END`, e só atualizar campos DCB quando um arquivo DCB oficial for efetivamente fornecido.
- **Exige revisão humana:** Não (correção técnica obrigatória antes da próxima ingestão nacional).
- **Estado:** Confirmado *(histórico Etapa 11)* → **Remediado no pipeline na Etapa 12B** via [`src/services/pharmacology/ingestion-integrity.ts`](../../src/services/pharmacology/ingestion-integrity.ts) (`mergeIngredientStateForIngestion` e `mergeProductStateForIngestion`) e defesa adicional em SQL `CASE`/`COALESCE` em [`scripts/pharmacology/ingest-national-br.ts`](../../scripts/pharmacology/ingest-national-br.ts); validado por 26 testes unitários e teste transacional com `ROLLBACK` no PostgreSQL `clinbase_dev` sem executar ingestão nacional (ver [STAGE_12B_INGESTION_INTEGRITY_REMEDIATION.md](./STAGE_12B_INGESTION_INTEGRITY_REMEDIATION.md)).

---

## 2. Achados Altos (`HIGH`)

### `F-03` — Política RLS legada de `medication_sus_status` contorna `verification_status = 'verified'` pós-publicação
- **Categoria:** Segurança / RLS / SUS
- **Gravidade:** `HIGH`
- **Registro / Arquivo / Entidade:** `drizzle/migrations/0001_roles_triggers_rls_and_indexes.sql:1344-1359`; `src/services/pharmacology/pharmacology-service.ts:499-502`
- **Descrição objetiva:** A policy permissiva `medication_sus_status_select_policy` libera `SELECT` quando `medications` está publicada sem exigir `verification_status = 'verified'`, anulando por `OR` a trava de `medication_sus_status_select_verified_official` (`0011:255-268`).
- **Evidência encontrada:** `pg_policies` em `clinbase_dev` + código em `pharmacology-service.ts:499-502`.
- **Fonte original e localização exata:** `0001:1344-1359`, `0011:255-268`, `pharmacology-service.ts:499-502`.
- **Impacto potencial:** Exposição pública de critérios SUS ainda `pending_verification` quando a monografia pai for publicada.
- **Recomendação:** Restringir `medication_sus_status_select_policy` a `verification_status = 'verified'` na migration `0012` e filtrar em `pharmacology-service.ts`.
- **Exige revisão humana:** Não.
- **Estado:** Confirmado *(histórico Etapa 11)* → **Remediado na Etapa 12A** via migration `0012_harden_pharmacology_child_rls.sql` (substituição de `medication_sus_status_select_policy` + política `RESTRICTIVE` `medication_sus_status_restrict_public_verified`) e filtro explícito `verificationStatus = 'verified'` em `src/services/pharmacology/pharmacology-service.ts`, validado no PostgreSQL real `clinbase_dev` (ver [STAGE_12A_EDITORIAL_SECURITY_REMEDIATION.md](./STAGE_12A_EDITORIAL_SECURITY_REMEDIATION.md)).

### `F-04` — Reconciliação ANVISA 9 dígitos vulnerável a falso positivo por prefixo de sal ou `PRINCIPIO_ATIVO` vazio
- **Categoria:** Integridade Farmacológica / Ingestão
- **Gravidade:** `HIGH`
- **Registro / Arquivo / Entidade:** `src/services/pharmacology/ingestion-engine.ts:821-826`
- **Descrição objetiva:** `firstSubToken = normalizedSubstance.split(/\s+|\+/)[0]` e `!regPaNorm` aprovam concordância de substância quando ambos os nomes começam com sal comum (`"cloridrato"`, `"maleato"`, `"sulfato"`) ou quando `PRINCIPIO_ATIVO` vem vazio na tabela ANVISA.
- **Evidência encontrada:** Inspeção direta de `ingestion-engine.ts:821-826`.
- **Fonte original e localização exata:** `src/services/pharmacology/ingestion-engine.ts:821-826`.
- **Impacto potencial:** Substâncias diferentes podem ser confirmadas como `official_id_confirmed` sem entrar em quarentena.
- **Recomendação:** Remover stopwords de sal/forma química antes de comparar tokens principais e classificar `PRINCIPIO_ATIVO` vazio como `probable_text_match`/`unconfirmed`, nunca `official_id_confirmed`.
- **Exige revisão humana:** Não.
- **Estado:** Confirmado *(histórico Etapa 11)* → **Remediado no pipeline na Etapa 12B** via `decomposeSubstanceComponents`, `extractActiveMoietySignature` e `evaluateAnvisaCmedSubstanceAgreement` em [`src/services/pharmacology/ingestion-integrity.ts`](../../src/services/pharmacology/ingestion-integrity.ts) integrados em [`src/services/pharmacology/ingestion-engine.ts`](../../src/services/pharmacology/ingestion-engine.ts) (eliminação total de `firstSubToken` e do bypass de `PRINCIPIO_ATIVO` vazio; regra "na dúvida, não confirmar" com quarentena automática); validado por testes unitários e teste transacional com `ROLLBACK` em `clinbase_dev` sem reingerir dados reais (ver [STAGE_12B_INGESTION_INTEGRITY_REMEDIATION.md](./STAGE_12B_INGESTION_INTEGRITY_REMEDIATION.md)).

### `F-05` — Defasagem regulatória confirmada: RENAME 2026 já vigente e CMED com competência de 09/10/2026
- **Categoria:** Regulatório / SUS / Inteligência Econômica
- **Gravidade:** `HIGH`
- **Registro / Arquivo / Entidade:** `public.rename_entries` (`587` linhas); `public.anvisa_regulatory_products` (`26.634` linhas); `public.medication_sus_status` (`10` linhas)
- **Descrição objetiva:** Todo o elenco RENAME no banco baseia-se na RENAME 2024 (2ª ed.), mas o Ministério da Saúde já instituiu a **RENAME 2026** pela Portaria GM/MS nº 12.741, de 14/12/2026 (DOU 16/12/2026). A competência CMED `09/10/2026` está ~2–3 meses atrás das listas mensais (nov/dez 2026).
- **Evidência encontrada:** Consulta direta em `clinbase_dev` + confirmação em fontes oficiais (`CONASEMS`, `gov.br/anvisa/.../cmed/precos`).
- **Fonte original e localização exata:** Portaria GM/MS nº 12.741, de 14/12/2026 (DOU 16/12/2026); portal CMED/ANVISA.
- **Impacto potencial:** Divergências de incorporação/financiamento SUS e tetos PF/PMC/PMVG desatualizados frente à norma vigente.
- **Recomendação:** Ingerir a RENAME 2026 e a lista CMED mais recente após corrigir `F-02`, `F-04` e `F-08`; sinalizar claramente a competência dos dados na interface.
- **Exige revisão humana:** Sim (conferência documental da lista RENAME 2026).
- **Estado:** Confirmado.

### `F-06` — Lacunas e erro de componente em `public.rename_entries` (`dapagliflozina` ausente; `furosemida` inj. como CBAF)
- **Categoria:** Regulatório / SUS / Parser RENAME
- **Gravidade:** `HIGH`
- **Registro / Arquivo / Entidade:** `public.rename_entries`; `src/services/pharmacology/rename-pdf-parser.ts`
- **Descrição objetiva:** `dapagliflozina 10 mg` (CEAF Grupo 2 na RENAME 2024) e `cloridrato de hidralazina 20 mg/mL` (hospitalar) têm `0` registros em `rename_entries` (provavelmente entre as `41` linhas rejeitadas pelo parser de PDF), enquanto `furosemida 10 mg/mL solução injetável` está classificada como `cbaf_atencao_basica` em vez de uso hospitalar.
- **Evidência encontrada:** Consulta live em `clinbase_dev` (`SELECT ... FROM public.rename_entries`) e `pharmacology_ingestion_runs` (`rows_read = 628, rows_normalized = 587, rejected_count = 41`).
- **Fonte original e localização exata:** RENAME 2024 (2ª edição) e `pharmacology_ingestion_runs` (`ms_rename_2024_2ed`).
- **Impacto potencial:** Contradição entre a ficha SUS/monografia de dapagliflozina e o catálogo RENAME exibido ao usuário; indicação incorreta de retirada de furosemida injetável na UBS.
- **Recomendação:** Auditar as 41 linhas rejeitadas de `rename-pdf-parser.ts` ao atualizar para a RENAME 2026 e corrigir o componente de soluções injetáveis hospitalares.
- **Exige revisão humana:** Sim (conferência das apresentações e componentes oficiais).
- **Estado:** Confirmado.

### `F-07` — `7/19` esquemas posológicos em `medication_dosages` apontam para `source_id` incorreto ou inadequado
- **Categoria:** Rastreabilidade Científica / Farmacologia Clínica
- **Gravidade:** `HIGH`
- **Registro / Arquivo / Entidade:** `public.medication_dosages` (`dosage:carvedilol:has:adult`, `dosage:dapagliflozina:dm2-drc:adult`, `dosage:bisoprolol:fa-controle-fc:adult`, `dosage:hidralazina:obstetricia-vo:pregnant`, `dosage:espironolactona:has-resistente:adult`, `dosage:losartana:has:adult`, `dosage:enalapril:has:adult`)
- **Descrição objetiva:** Os 7 esquemas para indicações secundárias (HAS, DM2/DRC, FA, Gestação) estão vinculados no campo `source_id` a documentos que **não sustentam** aquelas posologias (ex.: HAS → SBC IC 2021; DM2/DRC → PCDT ICFEr 2024; HAS e Gestação → RENAME 2024).
- **Evidência encontrada:** Extração completa de `medication_dosages JOIN sources` em `clinbase_dev`.
- **Fonte original e localização exata:** Registros individuais detalhados em `STAGE_11_PHARMACOLOGY_AUDIT.md`, Seção 5.3.
- **Impacto potencial:** Quebra de rastreabilidade clínica se qualquer esquema for revisado/publicado com fonte incompatível.
- **Recomendação:** Cadastrar e vincular as fontes primárias corretas (Diretriz Brasileira de HAS, PCDT DM2 2026, PCDT DRC, Diretriz de FA, Manual de Gestação de Alto Risco do MS) antes de submeter à revisão clínica.
- **Exige revisão humana:** Sim (revisor clínico).
- **Estado:** Confirmado *(histórico Etapa 11)* → **Vínculos incorretos removidos com auditoria na Etapa 12C-A** (`7/7` `source_id` incorretos alterados para `NULL` em `clinbase_dev` com `7` registros imutáveis em `audit_logs` e marcação explícita `[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA]`, preservando doses e `draft_extracted`) → **Fluxo humano dedicado entregue na Etapa 13** (`/admin/medicamentos` aba *Posologias / F-07* com exibição da fonte anterior removida, rejeição obrigatória de RENAME e exigência de página/seção exata); **aguarda cadastro das fontes primárias ausentes (SBC HAS, ESC/SBC FA, Manual Gestação Alto Risco MS) e validação clínica humana para encerramento definitivo** (ver [STAGE_12C_A_IMPLEMENTATION_REPORT.md](./STAGE_12C_A_IMPLEMENTATION_REPORT.md) e [STAGE_13_IMPLEMENTATION_REPORT.md](./STAGE_13_IMPLEMENTATION_REPORT.md)).

### `F-08` — `name_history` e `regulatory_history` nunca são populados na ingestão nacional
- **Categoria:** Auditoria / Rastreabilidade Histórica
- **Gravidade:** `HIGH`
- **Registro / Arquivo / Entidade:** `scripts/pharmacology/ingest-national-br.ts:165-172, 259-379`
- **Descrição objetiva:** As colunas `active_ingredients.name_history` e `anvisa_regulatory_products.regulatory_history` criadas na migração `0011` nunca recebem registros em alterações de nome, preço CMED, status de registro ou quarentena.
- **Evidência encontrada:** Leitura estática completa de `ingest-national-br.ts` e confirmação no banco.
- **Fonte original e localização exata:** `scripts/pharmacology/ingest-national-br.ts:165-172, 259-379`.
- **Impacto potencial:** Impossibilidade de auditar evolução histórica por produto/ingrediente após múltiplas atualizações mensais CMED/ANVISA.
- **Recomendação:** Implementar gravação append-only em `name_history` e `regulatory_history` quando houver mudança real de campos monitorados.
- **Exige revisão humana:** Não.
- **Estado:** Confirmado *(histórico Etapa 11)* → **Remediado no pipeline na Etapa 12B** via `mergeIngredientStateForIngestion` e `mergeProductStateForIngestion` em [`src/services/pharmacology/ingestion-integrity.ts`](../../src/services/pharmacology/ingestion-integrity.ts) conectados a [`scripts/pharmacology/ingest-national-br.ts`](../../scripts/pharmacology/ingest-national-br.ts) (gravação apenas em mudança real, deduplicação, origem `source_raw` vs. `system_reconciliation`, `referenceDate`/`competenceLabel` nulos quando ausentes); validado por testes unitários e teste transacional com `ROLLBACK` em `clinbase_dev` sem alterar registros existentes (ver [STAGE_12B_INGESTION_INTEGRITY_REMEDIATION.md](./STAGE_12B_INGESTION_INTEGRITY_REMEDIATION.md)).

---

## 3. Achados Médios (`MEDIUM`)

### `F-09` — `DM2 Claims #1 e #2` permanecem vinculadas a fontes `superseded` (ADA 2026) e com seção imprecisa
- **Categoria:** Evidência Científica / Capítulos Clínicos
- **Gravidade:** `MEDIUM`
- **Registro / Arquivo / Entidade:** `public.clinical_claims` + `claim_source_links` (capítulo `diabetes-mellitus-tipo-2`, Claims #1 e #2)
- **Descrição objetiva:** Ambas as claims continuam ligadas exclusivamente a fontes `superseded` da ADA 2026 mesmo após ADA 2027 estar cadastrada; `Claim #2` (rastreio anual RAC/TFGe) cita `Section 2` (Diagnóstico) em vez de `Section 11` (DRC).
- **Evidência encontrada:** Extração direta de `claim_source_links JOIN sources` em `clinbase_dev`.
- **Fonte original e localização exata:** ADA Standards of Care 2027 (*Diabetes Care* Vol. 50, Suppl. 1).
- **Impacto potencial:** Uso de referência superada em capítulo draft e localização incorreta da seção renal.
- **Recomendação:** Atualizar o vínculo das Claims #1 e #2 para ADA 2027 (seções 9 e 11) após conferência documental.
- **Exige revisão humana:** Sim.
- **Estado:** Confirmado.

### `F-10` — Sobreposição não resolvida entre `PAC Claim #5` (`>= 5 dias`, ATS/IDSA 2019) e `PAC Claim #9` (`< 5 dias`, ATS 2025)
- **Categoria:** Coerência Clínica / Ciclo de Vida de Fontes
- **Gravidade:** `MEDIUM`
- **Registro / Arquivo / Entidade:** Capítulo `pneumonia-adquirida-na-comunidade-no-adulto` (`Claims #5 e #9`; fonte `f29f35a2-ef30-40d5-9319-76f2b8501df5`)
- **Descrição objetiva:** Duas recomendações conflitantes de duração coexistem no mesmo capítulo sem explicitar que a ATS 2025 atualizou parcialmente a Question 15 da ATS/IDSA 2019; a fonte de 2019 segue `verified` sem nota de atualização parcial.
- **Evidência encontrada:** Extração direta de `clinical_claims` e `sources` em `clinbase_dev`.
- **Fonte original e localização exata:** ATS/IDSA 2019 (`doi: 10.1164/rccm.201908-1581st`) vs. ATS 2025 (`doi: 10.1164/rccm.202507-1692st`).
- **Impacto potencial:** Ambiguidade clínica para o leitor caso o capítulo seja publicado sem conciliação editorial.
- **Recomendação:** Consolidar ou relacionar explicitamente a evolução 2019 → 2025 na duração da PAC não grave vs. grave (mantendo o contraponto SBPT 2018 no Brasil).
- **Exige revisão humana:** Sim.
- **Estado:** Confirmado.

### `F-11` — `16` vínculos `claim_source_links` marcados como `precision = 'exact'` com `document_page = null`
- **Categoria:** Rastreabilidade Documental
- **Gravidade:** `MEDIUM`
- **Registro / Arquivo / Entidade:** `public.claim_source_links` em `DM2` (`2`), `Via Aérea Difícil` (`3`), `PAC` (`6`), `TDM` (`5`)
- **Descrição objetiva:** Vínculos classificados como `precision = 'exact'` sem número de página verificado (`document_page = null`), divergindo do padrão rigoroso estabelecido em DPOC (`6/6` com páginas exatas) e na skill `clinbase-clinical-evidence`.
- **Evidência encontrada:** Query `GROUP BY slug, precision` em `clinbase_dev`.
- **Fonte original e localização exata:** `.agents/skills/clinbase-clinical-evidence/SKILL.md` (Regra 1).
- **Impacto potencial:** Transmitir falsa impressão de conferência página a página no PDF original.
- **Recomendação:** Rebaixar para `precision = 'partial'` até conferência real de página no PDF original, ou preencher `document_page` após leitura direta.
- **Exige revisão humana:** Sim (conferência documental).
- **Estado:** Confirmado.

### `F-12` — Duplicidades semânticas em `active_ingredients` (`6` associações invertidas, `77` grupos de sais) e `30` registros ANVISA multi-ingrediente
- **Categoria:** Qualidade de Dados Farmacológicos
- **Gravidade:** `MEDIUM`
- **Registro / Arquivo / Entidade:** `public.active_ingredients` e `public.anvisa_regulatory_products`
- **Descrição objetiva:** `6` pares de associações idênticas cadastradas separadamente por ordem distinta na CMED, `77` grupos de variantes de sal/hidrato sem agrupamento de molécula-base e `30` registros ANVISA 9 dígitos compartilhando 2–10 ingredientes distintos sem quarentena.
- **Evidência encontrada:** Análise completa dos `2.257` registros em `clinbase_dev` (detalhada em `STAGE_11_PHARMACOLOGY_AUDIT.md`, Seção 1.2).
- **Fonte original e localização exata:** Dados CMED/ANVISA em `clinbase_dev`.
- **Impacto potencial:** Fragmentação na busca, duplicação aparente de produtos e falha de cobertura de interações entre sais equivalentes.
- **Recomendação:** Ordenar alfabeticamente componentes de associações na normalização da chave `normalized_name` (para unificar os 6 pares) e planejar entidade/campo de molécula-base para agrupar sais sem perder fidelidade de bula.
- **Exige revisão humana:** Sim (validação farmacêutica das regras de agrupamento).
- **Estado:** Confirmado.

### `F-13` — Inconsistência de `medications.dcb_name` e `visibility` nas monografias da ICFEr
- **Categoria:** Consistência Farmacológica / Governança Editorial
- **Gravidade:** `MEDIUM`
- **Registro / Arquivo / Entidade:** `public.medications` (`21` registros)
- **Descrição objetiva:** `19/21` monografias preenchem `dcb_name` mesmo quando o `active_ingredient` vinculado é `official_anvisa_name` (sem cruzamento com arquivo DCB, ex.: `Dapagliflozina`, `Empagliflozina`, `Bisoprolol`), enquanto `Cloridrato de Hidralazina` e `Losartana Potássica` (ambos `official_rename_name`) têm `dcb_name = null` e `visibility = 'public_selected'` (vs. `authenticated_only` nas outras 8 monografias ICFEr).
- **Evidência encontrada:** Extração completa de `public.medications` em `clinbase_dev`.
- **Fonte original e localização exata:** `public.medications` (`STAGE_11_PHARMACOLOGY_AUDIT.md`, Seção 5.2).
- **Impacto potencial:** Contradição entre `medications.dcb_name` e `active_ingredients.identity_classification`; divergência acidental de visibilidade pública se publicadas sem revisão.
- **Recomendação:** Padronizar `visibility = 'authenticated_only'` para todos os drafts e alinhar o preenchimento de `dcb_name` com o critério oficial da Lista DCB.
- **Exige revisão humana:** Sim (decisão editorial de visibilidade pública no momento da publicação).
- **Estado:** Confirmado *(histórico Etapa 11)* → **Remediado em `clinbase_dev` e no script na Etapa 12C-B** (`2/2` rascunhos com `public_selected` padronizados para `authenticated_only`, `19/19` `dcb_name` sem confirmação DCB alinhados para `NULL`, trilha imutável gravada em `audit_logs` e `scripts/pharmacology/seed-icfer-monographs.ts` corrigido; todas as `21` monografias preservadas em `draft` — ver [STAGE_12C_B_IMPLEMENTATION_REPORT.md](./STAGE_12C_B_IMPLEMENTATION_REPORT.md)).

### `F-14` — Bugs de detecção de interações em `PrescriptionBuilderClient.tsx` (`split(" ")[0]` e `?medicamento=`)
- **Categoria:** Segurança Clínica na Prescrição / Frontend
- **Gravidade:** `MEDIUM`
- **Registro / Arquivo / Entidade:** `src/components/prescriptions/PrescriptionBuilderClient.tsx:177-179, 199-223`
- **Descrição objetiva:** (1) A checagem entre itens usa `other.activeIngredientName.toLowerCase().split(" ")[0]`, extraindo `"maleato"` em vez de `"enalapril"` e `"cloridrato"` em vez do fármaco ativo — causando falsos negativos (inclusive na regra de washout 36h Enalapril + Sacubitril/Valsartana!) e potenciais falsos positivos; (2) carregar a página com `?medicamento=<slug>` não popula `knownPublishedInteractions` do 1º fármaco.
- **Evidência encontrada:** Auditoria estática do subagente `clinbase-security-auditor` em `PrescriptionBuilderClient.tsx`.
- **Fonte original e localização exata:** `src/components/prescriptions/PrescriptionBuilderClient.tsx:177-179, 199-223`.
- **Impacto potencial:** Omissão de alerta crítico de interação medicamentosa na prescrição assim que as monografias/interações forem publicadas.
- **Recomendação:** Fazer correspondência primariamente por `activeIngredientId` (com fallback normalizado sem prefixos de sal) e popular `knownPublishedInteractions` também no `useEffect` de `initialIngredientSlug`.
- **Exige revisão humana:** Não.
- **Estado:** Confirmado *(histórico Etapa 11)* → **Remediado em software na Etapa 12C-A** via [`src/services/pharmacology/interaction-matcher.ts`](../../src/services/pharmacology/interaction-matcher.ts) (hierarquia em 3 níveis, zero `split(" ")[0]`, bidirecionalidade, bloqueio absoluto de `draft`, distinção dos 3 estados), [`src/services/pharmacology/pharmacology-service.ts`](../../src/services/pharmacology/pharmacology-service.ts) e [`src/components/prescriptions/PrescriptionBuilderClient.tsx`](../../src/components/prescriptions/PrescriptionBuilderClient.tsx) (incluindo `?medicamento=` e edição), validado por testes unitários/UI e PostgreSQL real com `ROLLBACK` (ver [STAGE_12C_A_IMPLEMENTATION_REPORT.md](./STAGE_12C_A_IMPLEMENTATION_REPORT.md)).

### `F-15` — Metadados incompletos em `ADA 2027` e `DAS 2025` e lacuna sobre insulinas análogas no `PCDT DM2 2026`
- **Categoria:** Documentação Científica / SUS
- **Gravidade:** `MEDIUM`
- **Registro / Arquivo / Entidade:** `public.sources` (`ADA 2027`, `DAS 2025`) e `brazilian_applicability_assessments` (`DM2 Claim #7`)
- **Descrição objetiva:** `ADA 2027` e `DAS 2025` estão cadastradas sem DOI/PMID e com URL genérica do periódico/site; a avaliação brasileira da `DM2 Claim #7` cita o PCDT DM2 2026 mantendo apenas insulinas humanas NPH/regular sem mencionar a incorporação/regulamentação de insulinas análogas de ação rápida e prolongada formalizada pela Portaria SCTIE/MS nº 13/2026.
- **Evidência encontrada:** Extração de `public.sources` e `brazilian_applicability_assessments` + confirmação oficial da Portaria SCTIE/MS nº 13, de 21/02/2026.
- **Fonte original e localização exata:** Portaria SCTIE/MS nº 13/2026 (CONITEC/MS); *Diabetes Care* Vol. 50 Suppl. 1; *BJA* DAS 2025.
- **Impacto potencial:** Rastreabilidade bibliográfica reduzida e descrição incompleta do elenco de insulinas do SUS no DM2.
- **Recomendação:** Completar DOIs/PMIDs oficiais quando disponíveis e revisar a `DM2 Claim #7` com base no texto integral do PCDT DM2 2026.
- **Exige revisão humana:** Sim.
- **Estado:** Confirmado.

### `F-16` — `ingest-official-br.ts` omite campos de quarentena e scripts de ingestão sem trava explícita `clinbase_dev`
- **Categoria:** Segurança Operacional / Ingestão
- **Gravidade:** `MEDIUM`
- **Registro / Arquivo / Entidade:** `scripts/pharmacology/ingest-official-br.ts:351-399, 159-160, 761`; `scripts/pharmacology/ingest-national-br.ts:53-55, 494`; `scripts/pharmacology/seed-icfer-monographs.ts:1945`
- **Descrição objetiva:** `ingest-official-br.ts` insere registros `conflicting` deixando `quarantine_status = 'none'` (ocultando-os da fila `/admin/sus`), e os 3 scripts não validam explicitamente `dbName === 'clinbase_dev'` antes de gravar.
- **Evidência encontrada:** Auditoria estática em `scripts/pharmacology/*`.
- **Fonte original e localização exata:** `ingest-official-br.ts:351-399`, `ingest-national-br.ts:53-55`.
- **Impacto potencial:** Conflitos invisíveis na fila de auditoria caso o script legado seja rodado, e menor defesa contra erro humano de string de conexão.
- **Recomendação:** Depreciar/unificar `ingest-official-br.ts` no pipeline nacional e aplicar trava explícita de ambiente (`assertDevDatabase`) idêntica a `scripts/db/env-guard.mjs`.
- **Exige revisão humana:** Não.
- **Estado:** Confirmado *(histórico Etapa 11)* → **Remediado no pipeline na Etapa 12B** via `assertSafePharmacologyIngestionEnv`, `assertConnectedDatabaseIdentity` e `resolveIngestionRunStatus` aplicados em [`scripts/pharmacology/ingest-national-br.ts`](../../scripts/pharmacology/ingest-national-br.ts), [`scripts/pharmacology/ingest-official-br.ts`](../../scripts/pharmacology/ingest-official-br.ts) (com preenchimento explícito de `quarantineStatus`/`quarantineReason`/`quarantinedAt`) e [`scripts/pharmacology/seed-icfer-monographs.ts`](../../scripts/pharmacology/seed-icfer-monographs.ts), além de bloqueio contra remoção automática de quarentena e registro de falha fatal (`failed`/`partial_failure`); validado por testes unitários e teste transacional com `ROLLBACK` em `clinbase_dev` (ver [STAGE_12B_INGESTION_INTEGRITY_REMEDIATION.md](./STAGE_12B_INGESTION_INTEGRITY_REMEDIATION.md)).

### `F-17` — Cobertura de interações limitada a Enalapril (IECA) e ausência de `active_ingredient_b_id` em 4 pares
- **Categoria:** Farmacologia Clínica / Interações
- **Gravidade:** `MEDIUM`
- **Registro / Arquivo / Entidade:** `public.medication_interactions` (`12` registros)
- **Descrição objetiva:** O par crítico `IECA + ARNI` (washout 36h) existe apenas para `Maleato de Enalapril` (não cobre captopril, ramipril, lisinopril, perindopril), e os pares com `Verapamil/Diltiazem`, `Digoxina` e `AINEs` têm `active_ingredient_b_id = null` (texto livre), impedindo detecção automática por ID.
- **Evidência encontrada:** Extração completa de `medication_interactions` em `clinbase_dev`.
- **Fonte original e localização exata:** `STAGE_11_PHARMACOLOGY_AUDIT.md`, Seção 6.
- **Impacto potencial:** Cobertura de classe incompleta para prescrições com outros IECAs ou AINEs/verapamil/digoxina (mitigada hoje pelo aviso explícito de cobertura parcial).
- **Recomendação:** Expandir pares por `active_ingredient_b_id` (ou vínculo por classe farmacológica) em etapa futura de evolução de interações, mantendo o aviso de cobertura parcial enquanto não houver base completa.
- **Exige revisão humana:** Sim (validação clínica/farmacológica).
- **Estado:** Confirmado *(histórico Etapa 11)* → **Remediação técnica e estrutural concluída na Etapa 12C-A** (`interaction-matcher.ts` + `pharmacology-service.ts` cobrindo todos os `15` registros IECA — `7` monofármacos e `8` associações fixas — e ambos os registros ARNI; `inter:furosemida:digoxina` vinculado a `digoxina` com trilha em `audit_logs`; regras de grupo `NON_DHP_CCB` e classe `SYSTEMIC_NSAID` mantidas sem distorcer o escopo); **revisão clínica humana e publicação editorial das `12` interações em `draft` seguem pendentes** (ver [STAGE_12C_A_IMPLEMENTATION_REPORT.md](./STAGE_12C_A_IMPLEMENTATION_REPORT.md)).

---

## 4. Achados Baixos (`LOW`)

### `F-18` — Valor inválido `'reviewed'` em `scripts/qa/audit-live-rls.mjs:154` *(CORRIGIDO NESTA ETAPA)*
- **Categoria:** Ferramenta de Auditoria QA
- **Gravidade:** `LOW`
- **Registro / Arquivo / Entidade:** `scripts/qa/audit-live-rls.mjs:154`
- **Descrição objetiva:** A query de auditoria live filtrava `clinical_review_status <> 'reviewed'`, quando o valor válido da constraint (`0010:237`) é `'clinically_reviewed'`.
- **Evidência encontrada:** Auditoria estática cruzada com `0010_pharmacology_official_catalog_and_ingestion.sql:237`.
- **Fonte original e localização exata:** `scripts/qa/audit-live-rls.mjs:154`.
- **Impacto potencial:** Falso alerta no script auditor caso existissem esquemas revisados futuramente.
- **Recomendação:** Corrigir para `'clinically_reviewed'` (aplicado cirurgicamente nesta etapa conforme Seção 13).
- **Exige revisão humana:** Não.
- **Estado:** Confirmado e corrigido (`scripts/qa/audit-live-rls.mjs:154`).

### `F-19` — Refinamentos de UI e serviço farmacológico (`cmedCompetence`, estado residual em `/prescricoes`, duplicação em busca global)
- **Categoria:** UX / Consistência de Interface
- **Gravidade:** `LOW`
- **Registro / Arquivo / Entidade:** `src/app/medicamentos/[slug]/page.tsx:230-348`; `src/components/prescriptions/PrescriptionBuilderClient.tsx:364-419`; `src/components/layout/GlobalSearchDialog.tsx:202-330`; `src/services/pharmacology/pharmacology-service.ts:789-801`
- **Descrição objetiva:** (a) `cmedCompetence` não é exibida diretamente na tabela de preços CMED de `/medicamentos/[slug]`; (b) `handleAddOrSaveItem` não limpa `appliedScheme` e `handleStartEdit` não ressincroniza `selectedProductId`; (c) `GlobalSearchDialog` renderiza `matchedMedications` duas vezes quando há resultados de capítulos e medicamentos simultâneos; (d) `loadLinkedMedicationsForPublishedChapter` não filtra quarentena para perfis editoriais.
- **Evidência encontrada:** Auditoria estática do subagente `clinbase-security-auditor`.
- **Fonte original e localização exata:** Linhas citadas acima.
- **Impacto potencial:** Baixo (clareza visual e higiene de estado em edição local).
- **Recomendação:** Corrigir no bloco de hardening da Etapa 12.
- **Exige revisão humana:** Não.
- **Estado:** Confirmado *(histórico Etapa 11)* → **Remediado integralmente entre as Etapas 12C-A e 12C-B**: (b) estado residual em `PrescriptionBuilderClient.tsx` corrigido na Etapa 12C-A; (a) exibição de `cmedCompetence` em `/medicamentos/[slug]`, (c) remoção da duplicação de `matchedMedications` em `GlobalSearchDialog.tsx` e (d) filtro explícito de quarentena/confiança em `loadLinkedMedicationsForPublishedChapter` concluídos e testados na Etapa 12C-B (ver [STAGE_12C_B_IMPLEMENTATION_REPORT.md](./STAGE_12C_B_IMPLEMENTATION_REPORT.md)).

### `F-20` — Granularidade da `TDM Claim #6`, ausência de `pharmacokinetics` nas monografias ICFEr e salto de numeração em `SYSTEM_ARCHITECTURE.md`
- **Categoria:** Documentação / Estrutura Editorial
- **Gravidade:** `LOW`
- **Registro / Arquivo / Entidade:** `TDM Claim #6`; `public.medications.pharmacokinetics`; `docs/architecture/SYSTEM_ARCHITECTURE.md:246-269`
- **Descrição objetiva:** `TDM Claim #6` une duas condutas distintas em uma claim; as 10 monografias ICFEr têm `pharmacokinetics = null`; `SYSTEM_ARCHITECTURE.md` salta da seção `10` para `10.3`.
- **Evidência encontrada:** Extração do banco e leitura documental.
- **Fonte original e localização exata:** `public.clinical_claims`, `public.medications`, `SYSTEM_ARCHITECTURE.md:246-269`.
- **Impacto potencial:** Cosmético/documental, sem risco imediato.
- **Recomendação:** Tratar oportunisticamente na revisão editorial/documental.
- **Exige revisão humana:** Sim (para eventual desdobramento de `TDM Claim #6` e farmacocinética).
- **Estado:** Parcialmente remediado *(Etapa 12C-B: salto de numeração `10 → 10.3/10.4` em `SYSTEM_ARCHITECTURE.md` corrigido para `10.1/10.2`; permanecem pendentes de revisão editorial/humana o desdobramento de `TDM Claim #6` e o preenchimento de `pharmacokinetics` nas monografias ICFEr)*.

---

## 5. Itens Não Verificáveis (`UNVERIFIED`)

| ID | Escopo | Motivo Objetivo da Impossibilidade | Recomendação |
| --- | --- | --- | --- |
| **`UV-01`** | Conferência página a página dos PDFs integrais (ADA 2027, SBD 2026, PCDT DM2 2026, PCDT ICFEr 2024, DAS 2025, ATS 2025, IDSA 2026, CANMAT 2023/2024) | Documentos sob paywall, portais sem PDF direto no repositório ou sem cópia local verificável sem contorno de acesso | Conferência direta por revisor humano antes da aprovação/publicação |
| **`UV-02`** | Cruzamento oficial com Lista Consolidada DCB (RDC nº 955/2024) e elenco integral da RENAME 2026 (Portaria GM/MS nº 12.741/2026) | Arquivos oficiais consolidados não presentes localmente; não há inferência permitida | Baixar arquivos oficiais da ANVISA/MS e rodar ingestão controlada após corrigir `F-02`/`F-04` |
| **`UV-03`** | Conferência integral das 10 bulas oficiais ANVISA (Bulário Eletrônico) | Bulas PDF oficiais não armazenadas localmente | Conferência documental por farmacêutico/médico revisor antes de publicar monografias |
| **`UV-04`** | Disponibilidade física em farmácias municipais/estaduais (REMUME/RESME) e preços comerciais de varejo | Dados externos fora do escopo atual (mantido aviso explícito na plataforma) | Manter separação estrita até eventual integração autorizada futura |

---

## 6. Verificações Aprovadas com Evidência Direta (`PASS`)

| ID | Item Verificado | Evidência Direta |
| --- | --- | --- |
| **`P-01`** | `40/40` tabelas `public` com `ENABLE` + `FORCE RLS` e `0` `SECURITY DEFINER` | `pg_class` + `pg_proc` em `clinbase_dev` e `qa:db-static` / `qa:db-live` |
| **`P-02`** | Isolamento atual em `clinbase_dev` (`0` vazamentos para `anon`/`reader`/`invalid_role`) | Matriz live nas 7 roles (`STAGE_11_SECURITY_AUDIT.md`, Seção 1.2) |
| **`P-03`** | Isolamento bidirecional `clinbase_app` × `clinbase_auth` | Erro `42501` confirmado em ambos os sentidos em `clinbase_dev` |
| **`P-04`** | Imutabilidade de `content_versions`, `audit_logs` e `source_verification_logs` | Triggers ativos (`tgenabled = 'O'`) + ausência de `UPDATE`/`DELETE` para `clinbase_app` |
| **`P-05`** | Honestidade de identidade farmacológica (`0` falsos `official_dcb_confirmed`, `100%` reg9 de 9 dígitos) | `active_ingredients` (`2.257`) e `anvisa_regulatory_products` (`26.634`) |
| **`P-06`** | Proteção efetiva da quarentena (`137` bloqueados, incluindo conflito real `167250010` CAPTOPRIL vs. paracetamol; `0` resolvidos sem evidência) | Extração completa dos `137` registros + matriz RLS live |
| **`P-07`** | Prescrição `/prescricoes` 100% Zero-PHI no servidor + trava dupla de esquemas + avisos de segurança | Auditoria linha a linha de `PrescriptionBuilderClient.tsx` + testes `stage9`/`stage10` |
| **`P-08`** | Capítulo DPOC (`GOLD 2027` + `PCDT DPOC 2025`): `6/6` claims com páginas exatas e divergências SUS rigorosas | `chapters_and_sources.json` + validação externa GOLD 2027 e Portaria Conjunta nº 29/2025 |
| **`P-09`** | Forense do Snapshot ICFEr v1 (`19.733` chars vs. `20.072` bytes UTF-8): 100% íntegro e inalterado | `character_length = 19733`, `octet_length = 20072`, `SHA-256 = 0dd3a410...` |
| **`P-10`** | Forense de erros DNS Google: ocorrências restritas ao cliente do agente (`transcript.jsonl` L4428–4430), zero dependência runtime na CLINBASE | Inspeção de `transcript.jsonl` e `src/app/layout.tsx` |
