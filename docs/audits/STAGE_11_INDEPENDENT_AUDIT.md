# CLINBASE — ETAPA 11: AUDITORIA INDEPENDENTE DE INTEGRIDADE CLÍNICA, CIENTÍFICA, FARMACOLÓGICA E REGULATÓRIA

**Data da auditoria:** 01/01/2027 (fuso `America/Sao_Paulo`, UTC-3)  
**Repositório:** `C:\Projetos\clinbase` (`main`, commit base auditado `4f20084` sobre `c52e5c3`)  
**Banco auditado:** Neon PostgreSQL `clinbase_dev` (exclusivamente via `BEGIN TRANSACTION READ ONLY` + `ROLLBACK`, role `clinbase_app`, e teste isolado de negação via `clinbase_auth`)  
**Natureza da etapa:** Auditoria independente de integridade (sem novas funcionalidades, sem alterações em dados clínicos, sem migrações, sem publicação de conteúdo, sem `git push` e sem deploy).

---

## Resumo Executivo Decisório

**Parecer geral:** **APROVADA COM BLOQUEIOS ANTES DA PUBLICAÇÃO DE MONOGRAFIAS E DA REEXECUÇÃO DE INGESTÃO NACIONAL.**

A CLINBASE apresenta base arquitetural e de governança **sólida em seu estado atual de desenvolvimento** (`40/40` tabelas `public` com `ENABLE` + `FORCE ROW LEVEL SECURITY`, `0` funções `SECURITY DEFINER`, `0` vazamentos atuais de rascunhos ou quarentena para `anon`/`reader`, `published_snapshot` v1 de ICFEr 100% íntegro e imutável, construtor `/prescricoes` comprovadamente zero-PHI no servidor e separação honesta entre dados regulatórios ANVISA/CMED e DCB confirmada).

Contudo, a auditoria independente identificou **defeitos reais de alta relevância** que **impedem avançar diretamente para publicação de monografias clínicas ou reexecução automatizada da ingestão nacional sem correção prévia**:

1. **`CRITICAL` (`F-01`):** Políticas RLS legadas (`0001`) e queries de `getPharmacologyDetailBySlug` liberam `medication_dosages` (`draft_extracted`/`unreviewed`) e `medication_interactions` (`draft`) assim que a monografia pai em `medications` for publicada — hoje o vazamento é `0` apenas porque todas as 21 monografias estão em `draft`, mas ocorrerá exposição imediata no momento da 1ª publicação.
2. **`CRITICAL` (`F-02`):** A reexecução da ingestão nacional (`scripts/pharmacology/ingest-national-br.ts`) sobrescreve incondicionalmente `anvisa_regulatory_products.match_confidence` (rebaixando conflitos já resolvidos `resolved_confirmed` de volta a `conflicting`, removendo-os novamente do catálogo público) e sobrescreve `active_ingredients.dcb_code` / `official_dcb_confirmed` quando rodada sem `--dcb-csv`.
3. **`HIGH` (`F-03` a `F-08`):**
   - Política RLS legada de `medication_sus_status` também exporia registros `pending_verification` após publicação da monografia pai (`F-03`).
   - Reconciliação ANVISA 9 dígitos usa o primeiro token (`"cloridrato"`, `"maleato"`) ou `PRINCIPIO_ATIVO` vazio, podendo confirmar falsamente substâncias distintas (`F-04`).
   - **Desatualização normativa oficial confirmada:** a **RENAME 2026** foi instituída pela **Portaria GM/MS nº 12.741, de 14/12/2026** (DOU 16/12/2026), superando a RENAME 2024 (2ª ed.), e a competência CMED `09/10/2026` está 2–3 meses atrás das listas mensais de nov/dez 2026 (`F-05`).
   - **Inconsistência em `rename_entries`:** `dapagliflozina 10 mg` (CEAF) e `cloridrato de hidralazina 20 mg/mL` (hospitalar) estão ausentes das `587` linhas importadas (parte das `41` linhas rejeitadas pelo parser de PDF), enquanto `furosemida 10 mg/mL solução injetável` está classificada como `cbaf_atencao_basica` em vez de uso hospitalar (`F-06`).
   - **Rastreabilidade quebrada em 7 dos 19 esquemas posológicos:** `source_id` aponta para documento inadequado (ex.: esquema de HAS vinculado à diretriz de IC da SBC 2021; esquema de DM2/DRC vinculado ao PCDT de ICFEr 2024; esquemas de HAS e gestação vinculados à RENAME 2024, que é lista de medicamentos e não diretriz posológica) (`F-07`).
   - **`name_history` e `regulatory_history`** existem no schema, mas nunca são preenchidos pelo pipeline nacional (`F-08`).
4. **Anomalias históricas encerradas com prova forense:**
   - **Snapshot ICFEr `19.733` vs. `20.072` (`F-21` — `PASS`):** mesmo registro imutável (`v1`, `SHA-256 = 0dd3a410...`); `19.733` é `character_length(published_snapshot::text)` e `20.072` é `octet_length(published_snapshot::text)` em UTF-8 (`+339` bytes de acentos/travessões).
   - **Erros de DNS Google (`F-22` — `PASS`):** ocorreram exclusivamente no transporte do cliente Antigravity (`daily-cloudcode-pa.googleapis.com`, linhas `4428–4430` do log da sessão); a CLINBASE possui **zero** dependência de serviços Google em runtime (`next/font/google` atua apenas em build-time).

### Contagem Consolidada de Achados

| Classificação | Quantidade | IDs |
| --- | :---: | --- |
| **`CRITICAL`** | **2** | `F-01`, `F-02` |
| **`HIGH`** | **6** | `F-03`, `F-04`, `F-05`, `F-06`, `F-07`, `F-08` |
| **`MEDIUM`** | **9** | `F-09`, `F-10`, `F-11`, `F-12`, `F-13`, `F-14`, `F-15`, `F-16`, `F-17` |
| **`LOW`** | **3** | `F-18`, `F-19`, `F-20` |
| **`UNVERIFIED`** | **4** *(escopos documentais sem acesso integral ao PDF/tabela)* | `UV-01` a `UV-04` |
| **`PASS`** *(verificações-chave sustentadas por evidência direta)* | **10** | `P-01` a `P-10` |

> **Anexos independentes desta auditoria:**
> - [STAGE_11_PHARMACOLOGY_AUDIT.md](./STAGE_11_PHARMACOLOGY_AUDIT.md) — Catálogo nacional, 137 registros em quarentena, ingestão, RENAME/CMED, 10 monografias, 19 posologias, 12 interações e 10 registros SUS.
> - [STAGE_11_CLINICAL_EVIDENCE_MATRIX.md](./STAGE_11_CLINICAL_EVIDENCE_MATRIX.md) — Auditoria dos 6 capítulos clínicos e das 13 fontes oficiais prioritárias.
> - [STAGE_11_SECURITY_AUDIT.md](./STAGE_11_SECURITY_AUDIT.md) — Matriz live de RLS nas 7 roles, isolamento `auth`/`public`, prescrição zero-PHI, forense do snapshot ICFEr e logs de DNS.
> - [STAGE_11_FINDINGS_REGISTER.md](./STAGE_11_FINDINGS_REGISTER.md) — Registro estruturado completo (`F-01` a `F-20`, `UV-01` a `UV-04`, `P-01` a `P-10`) com todos os 11 campos obrigatórios.

---

## 1. Escopo

A auditoria cobriu 8 frentes obrigatórias sobre o estado real de `C:\Projetos\clinbase` e `clinbase_dev`:
1. **Baseline e governança:** Git (`4f20084` / `c52e5c3`), skills especializadas, `package.json`, `qa:gate`/`qa:full`, `dev:check` e ausência de telemetria de tokens.
2. **Farmacologia e regulação:** `2.257` princípios ativos, `26.634` apresentações ANVISA/CMED, `137` registros em quarentena (incluindo doxiciclina, sulfametoxazol/trimetoprima e registro `167250010`), pipeline de ingestão/idempotência, `587` registros `rename_entries` e competência CMED `09/10/2026`.
3. **Monografias e posologias:** `21` registros em `medications` (com foco nas `10` monografias aprofundadas da ICFEr) e todos os `19` esquemas em `medication_dosages`.
4. **Interações medicamentosas:** todos os `12` registros cardiovasculares/ICFEr em `medication_interactions`, incluindo a regra de washout de 36 horas IECA ↔ ARNI.
5. **Acesso ao SUS:** todos os `10` registros em `medication_sus_status` (carvedilol, enalapril, losartana, espironolactona, furosemida, hidralazina, sacubitril/valsartana, dapagliflozina, empagliflozina, bisoprolol).
6. **Capítulos clínicos e fontes:** `6` capítulos (`ICFEr`, `DM2`, `TDM`, `Via aérea difícil`, `DPOC`, `PAC`), suas `39` claims, `42` vínculos claim-fonte, `39` avaliações de aplicabilidade brasileira e as `13` fontes oficiais prioritárias.
7. **Segurança, RLS e prescrição zero-PHI:** `40` tabelas `public` + `4` tabelas `auth`, matriz live nas `7` roles (`anon`, `reader`, `editor`, `clinical_reviewer`, `admin`, `system_monitor`, `invalid_role`), triggers de imutabilidade, isolamento `clinbase_auth` vs. `clinbase_app` e fluxo integral de `/prescricoes`.
8. **Inconsistências técnicas históricas:** divergência `19.733` vs. `20.072` bytes do snapshot ICFEr e registros de erro de DNS/Google.

---

## 2. Metodologia

1. **Governança e skills acionadas:** leitura prévia de `AGENTS.md`, `docs/PROJECT_GOVERNANCE.md`, `.agents/rules/clinbase-governance.md`, `docs/README.md` e das 5 skills especializadas (`clinbase-clinical-evidence`, `clinbase-pharmacology`, `clinbase-security-audit`, `clinbase-database-engineering`, `clinbase-quality-assurance`).
2. **Extração determinística `READ ONLY` no banco real (`clinbase_dev`):** scripts temporários executados fora do repositório (diretório de scratch da conversa) com `BEGIN TRANSACTION READ ONLY` + `ROLLBACK`, role `clinbase_app` (e teste de negação `42501` com `clinbase_auth`), sem qualquer `INSERT`/`UPDATE`/`DELETE`/DDL.
3. **Delegação independente somente-leitura:** subagente especializado `clinbase-security-auditor` (`EnableWriteTools: false`, `Model: "flash"`) auditou independentemente os scripts de ingestão (`scripts/pharmacology/*`), serviços (`src/services/pharmacology/*`), rotas `/api/pharmacology/*`, UI de `/medicamentos` e `/prescricoes` e referências a DNS/Google, sem edição concorrente.
4. **Confronto externo em fontes oficiais vigentes na data da auditoria (`01/01/2027`):** consultas web direcionadas para confirmar vigência de RENAME 2024 vs. 2026, CMED mensal, PCDTs MS/CONITEC (ICFEr 2024, DM2 2026, DPOC 2025), ADA 2027, SBD 2026, DAS 2025, GOLD 2027, ATS 2025, IDSA 2026, SBA 2024, ASA 2022, ESC 2021/2023, SBC 2021 e CANMAT 2023/2024.
5. **Correção cirúrgica permitida (Seção 13):** durante a auditoria, foi corrigido um único bug isolado de 1 linha no próprio script auditor `scripts/qa/audit-live-rls.mjs:154` (`'reviewed'` → `'clinically_reviewed'`), sem alterar dados clínicos nem código da aplicação.

---

## 3. Fontes e Ferramentas Utilizadas

- **Ferramentas locais:** Git, Node.js `v26.15.1`, `pg` (em `BEGIN TRANSACTION READ ONLY`), `npm run dev:check`, `npm run qa:gate`, `npm run qa:db-live`, `vitest` (`25` arquivos / `162` testes), `tsc --noEmit`, `eslint`.
- **Subagente read-only:** `clinbase-security-auditor` (`EnableWriteTools: false`, `Model: "flash"`).
- **Fontes externas oficiais consultadas (`search_web` em `01/01/2027`):**
  - Ministério da Saúde / CONASEMS / DOU: Portaria GM/MS nº 6.324/2024 (RENAME 2024), 2ª edição (2025) e **Portaria GM/MS nº 12.741, de 14/12/2026 (DOU 16/12/2026 — RENAME 2026)**.
  - ANVISA / CMED: portal oficial `gov.br/anvisa/.../cmed/precos` (publicação mensal, definição PF/PMC/PMVG/CAP).
  - Ministério da Saúde / CONITEC: Portaria Conjunta SAES/SECTICS nº 10, de 13/09/2024 (PCDT ICFEr); Portaria SCTIE/MS nº 13, de 21/02/2026 (PCDT DM2); Consulta Pública nº 35/2025 e Portaria Conjunta SAES/SCTIE nº 29/2025 (PCDT DPOC).
  - Sociedades científicas internacionais e brasileiras: ADA (*Diabetes Care* Vol. 50, Suppl. 1, Jan 2027 — lançado em dez/2026); SBD (Diretriz Oficial 2026, agosto/2026); DAS 2025 (*British Journal of Anaesthesia*); SBA 2024 (*BJAN*, `doi:10.1016/j.bjane.2023.12.001`); ASA 2022 (*Anesthesiology*, `doi:10.1097/aln.0000000000004002`); GOLD 2027 Report (nov/2026); ATS 2025 CAP Guideline & IDSA 2026 Position Statement (*CID*, `ciaf625`) + IDSA/PIDS 2026 Pediatric CAP; ESC 2021/2023 HF Guidelines; SBC 2021 HF Update; CANMAT 2023/2024 MDD Guidelines (*Can J Psychiatry*).
- **Telemetria de consumo:** não há telemetria nativa de tokens/créditos exposta ao agente; não foram feitas estimativas.

---

## 4. O Que Foi Efetivamente Verificado

- **Baseline Git e ambiente:** branch `main` (`ahead 11`, commit `4f20084`), `12/12` checks em `dev:check`, `5/5` em `qa:gate` e `8/8` em `qa:db-live`.
- **100% dos totais e classificações farmacológicas no banco:** `2.257` `active_ingredients`, `26.634` `anvisa_regulatory_products`, `137` em quarentena, `40` ingredientes conflitantes, `6` `pharmacology_ingestion_runs`, `587` `rename_entries`.
- **100% das monografias, posologias, interações e registros SUS:** `21` linhas de `medications` (as `10` aprofundadas de ICFEr revisadas campo a campo), `19` linhas de `medication_dosages`, `12` linhas de `medication_interactions`, `10` linhas de `medication_sus_status`.
- **100% das claims e fontes dos 6 capítulos prioritários:** `39` `clinical_claims`, `42` `claim_source_links`, `39` `brazilian_applicability_assessments`, `27` `content_sources`, além do `published_snapshot` completo de ICFEr v1.
- **Segurança live e código-fonte:** `40/40` tabelas `public` com `ENABLE/FORCE RLS`, `0` `SECURITY DEFINER`, matriz real em `7` roles, isolamento `clinbase_auth` × `clinbase_app`, triggers de imutabilidade, ingestão nacional (`ingest-national-br.ts`, `ingestion-engine.ts`) e UI/APIs de `/medicamentos` e `/prescricoes`.
- **Forense dos itens 10.1 e 10.2:** prova exata da diferença `19.733` vs. `20.072` no PostgreSQL e localização exata dos erros de DNS Google no `transcript.jsonl`.

---

## 5. O Que Não Foi Possível Verificar (`UNVERIFIED`)

1. **`UV-01` — Texto integral (PDF completo página a página) de diretrizes sob paywall ou sem download local:** ADA 2027, SBD 2026 (53 capítulos), PCDT DM2 2026 (Portaria SCTIE/MS nº 13/2026), PCDT ICFEr 2024 (critérios etários/BNP literais por página), DAS 2025 (*BJA*), ATS 2025/IDSA 2026 (*AJRCCM*/*CID*), CANMAT 2023/2024 (numeração literal de tabela `Table 6.1` vs. versão slide deck). Foram conferidas via fontes oficiais/secundárias confiáveis apenas existência, data, edição e recomendações centrais — não foi feita conferência página a página.
2. **`UV-02` — Cruzamento contra a Lista Consolidada Oficial da DCB (RDC nº 955/2024) e elenco integral da RENAME 2026 (Portaria GM/MS nº 12.741/2026):** os arquivos oficiais consolidados não estão presentes localmente no repositório nem disponíveis em endpoint direto sem download manual; portanto, `0` princípios ativos possuem confirmação independente de DCB e eventuais inclusões/exclusões da RENAME 2026 frente à RENAME 2024 permanecem não conferidas.
3. **`UV-03` — Conferência individual nas bulas oficiais ANVISA (Bulário Eletrônico) de todas as 10 monografias da ICFEr:** a consistência farmacológica das 10 monografias foi auditada contra ESC 2021/2023, SBC 2021, PCDT ICFEr 2024 e conhecimento farmacológico estabelecido, sem download automatizado das 10 bulas PDF da ANVISA.
4. **`UV-04` — Disponibilidade física real em farmácias municipais/estaduais (REMUME/RESME) e preços comerciais praticados:** fora do escopo do banco atual (a CLINBASE mantém corretamente aviso de não equivalência).

---

## 6. Achados por Gravidade (Resumo — Detalhes em `STAGE_11_FINDINGS_REGISTER.md`)

- **`CRITICAL` (2):**
  - **`F-01`:** RLS (`0001`) e `pharmacology-service.ts` não filtram `medication_dosages.clinical_review_status = 'clinically_reviewed'` nem `medication_interactions.editorial_status = 'published'` quando a monografia pai for publicada.
  - **`F-02`:** Reexecução de `ingest-national-br.ts` sobrescreve `match_confidence` (reocultando conflitos já resolvidos `resolved_confirmed`) e apaga `official_dcb_confirmed`/`dcb_code` quando rodada sem `--dcb-csv`.
- **`HIGH` (6):**
  - **`F-03`:** Política RLS legada `medication_sus_status_select_policy` (`0001`) contorna por `OR` a trava `verification_status = 'verified'` (`0011`) após publicação da monografia pai; `pharmacology-service.ts:499-502` também não filtra `verificationStatus`.
  - **`F-04`:** Reconciliação ANVISA 9 dígitos em `ingestion-engine.ts:821-826` usa `firstSubToken` (sais como `"cloridrato"`) ou `PRINCIPIO_ATIVO` vazio, podendo gerar falsos positivos de confirmação em conflitos reais.
  - **`F-05`:** RENAME 2024 (2ª ed.) foi superada pela **RENAME 2026 (Portaria GM/MS nº 12.741, de 14/12/2026)**, e a competência CMED `09/10/2026` está defasada frente às listas mensais de nov/dez 2026.
  - **`F-06`:** `rename_entries` omite `dapagliflozina 10 mg` (CEAF) e `cloridrato de hidralazina 20 mg/mL` (hospitalar) (provavelmente entre as `41` linhas rejeitadas pelo parser PDF) e classifica `furosemida 10 mg/mL solução injetável` erroneamente como `cbaf_atencao_basica`.
  - **`F-07`:** `7` dos `19` esquemas posológicos em `medication_dosages` têm `source_id` vinculado a documento incorreto ou inadequado (ex.: HAS → SBC IC 2021; DM2/DRC → PCDT ICFEr 2024; HAS/Gestação → RENAME 2024).
  - **`F-08`:** `active_ingredients.name_history` e `anvisa_regulatory_products.regulatory_history` nunca são populados na ingestão nacional.
- **`MEDIUM` (9):**
  - **`F-09`:** `DM2 Claims #1 e #2` permanecem vinculadas a fontes `superseded` (ADA 2026), com `Claim #2` (rastreio renal anual) apontando para `Section 2` (Diagnóstico) em vez de `Section 11` (DRC).
  - **`F-10`:** `PAC Claim #5` (ATS/IDSA 2019: `>= 5 dias`) coexiste com `PAC Claim #9` (ATS 2025: `< 5 dias`, mínimo 3 dias) sem marcar atualização parcial da recomendação; fonte ATS/IDSA 2019 permanece `verified` sem vínculo explícito de atualização parcial.
  - **`F-11`:** `16` vínculos `claim_source_links` nos capítulos `DM2` (`2`), `Via Aérea Difícil` (`3`), `PAC` (`6`) e `TDM` (`5`) têm `precision = 'exact'` com `document_page = null` (contrariando o padrão documental atingido em DPOC `6/6`).
  - **`F-12`:** Duplicidade semântica em `active_ingredients`: `6` pares de associações idênticas em ordem distinta (ex.: `Hidróxido de Alumínio + Hidróxido de Magnésio + Simeticona` vs. ordem invertida) e `77` grupos de variantes de sal/hidrato separados (além de `30` registros ANVISA 9 dígitos compartilhados por múltiplos `active_ingredient_id` sem quarentena, ex.: `KABIVEN`, `CONDROFLEX`, `AGUA PARA INJEÇÃO`).
  - **`F-13`:** Em `medications`, `19/21` linhas preenchem `dcb_name` mesmo quando o ingrediente vinculado é apenas `official_anvisa_name` (sem arquivo DCB), enquanto `cloridrato-de-hidralazina` e `losartana-potassica` têm `dcb_name = null` e `visibility = 'public_selected'` (inconsistente com as demais 8 monografias ICFEr em `authenticated_only`).
  - **`F-14`:** Em `PrescriptionBuilderClient.tsx`, detecção de interações usa `split(" ")[0]` (gera falso negativo para sais como `"Maleato de Enalapril"` → `"maleato"`, comprometendo inclusive o alerta de washout 36h IECA+ARNI quando publicadas!) e `?medicamento=` não carrega `knownPublishedInteractions`.
  - **`F-15`:** `DM2 Claim #7` (aplicabilidade SUS) descreve apenas NPH/regular no PCDT DM2 2026 sem refletir a incorporação/regulamentação de insulinas análogas de ação rápida e prolongada na Portaria SCTIE/MS nº 13/2026; `DAS 2025` e `ADA 2027` sem DOI/PMID cadastrados.
  - **`F-16`:** `scripts/pharmacology/ingest-official-br.ts` insere conflitos sem preencher `quarantine_status`/`quarantine_reason`, e os scripts de ingestão/seed não têm trava explícita `dbName === 'clinbase_dev'` (dependendo apenas de `NODE_ENV`).
  - **`F-17`:** Em `medication_interactions`, `verapamil/diltiazem`, `digoxina` e `AINEs` têm `active_ingredient_b_id = null` (texto livre), e o par `IECA + ARNI` está modelado apenas para `Maleato de Enalapril` (não cobre classe IECA como captopril, ramipril, lisinopril).
- **`LOW` (3):**
  - **`F-18`:** Bug corrigido nesta etapa em `scripts/qa/audit-live-rls.mjs:154` (`'reviewed'` → `'clinically_reviewed'`).
  - **`F-19`:** Detalhes de UI/serviço: `cmedCompetence` não exibida na tabela de preços de `/medicamentos/[slug]`, `appliedScheme` residual e `selectedProductId` ao editar em `PrescriptionBuilderClient.tsx`, bloco `matchedMedications` duplicado em `GlobalSearchDialog.tsx`, e `loadLinkedMedicationsForPublishedChapter` sem filtro explícito de quarentena para perfis editoriais.
  - **`F-20`:** `TDM Claim #6` agrupa duas recomendações distintas (risco de suicídio + psicoterapia) em uma única claim; ausência de `pharmacokinetics` nas 10 monografias ICFEr; salto de numeração `10` → `10.3` em `SYSTEM_ARCHITECTURE.md`.

---

## 7. Matriz de Evidências (Síntese)

| Domínio | Total Auditado | Estado Atual no Banco | Rastreabilidade Documental | Exposto ao Público? |
| --- | :---: | --- | --- | :---: |
| Princípios ativos (`active_ingredients`) | `2.257` | `0` DCB conf., `235` RENAME, `1.982` ANVISA, `40` conflitantes | Honesta (0 falsos DCB), mas `6` combos duplicados e `77` grupos de sal | Sim (`2.217` confirmados; `40` bloqueados) |
| Apresentações (`anvisa_regulatory_products`) | `26.634` | `26.497` `none`, `137` `quarantined`, `0` resolvidos | `100%` reg9 válido (`9` dígitos); CMED `09/10/2026` defasada | `26.497` sim; `137` bloqueados por RLS |
| RENAME (`rename_entries`) | `587` | `587` `verified` (`RENAME 2024 2ª ed.`) | Desatualizada frente à RENAME 2026; falta dapagliflozina | Sim (`587` linhas) |
| Monografias (`medications`) | `21` (`10` ICFEr) | `21/21` em `draft` (`published_version_id = null`) | Clínico consistente nas 10 ICFEr, porém `dcb_name`/`visibility` inconsistentes | **Não** (`0` para `anon`/`reader`) |
| Esquemas posológicos (`medication_dosages`) | `19` | `19/19` em `draft_extracted` | Doses ICFEr fiéis à ESC 2021/2023; `7/19` com `source_id` incorreto | **Não** (hoje `0`; risco `F-01` pós-publicação) |
| Interações (`medication_interactions`) | `12` | `12/12` em `draft` | Farmacologia correta (incl. washout 36h); cobertura parcial (só enalapril p/ IECA) | **Não** (hoje `0`; risco `F-01` pós-publicação) |
| Acesso SUS (`medication_sus_status`) | `10` | `10/10` em `pending_verification` | Boa diferenciação CBAF/CEAF/não-inc., mas baseado em RENAME 2024 | **Não** (hoje `0`; risco `F-03` pós-publicação) |
| Capítulos clínicos auditados | `6` | `1` publicado (`ICFEr v1`), `5` em `draft` | DPOC `6/6` exemplar; DM2/PAC/TDM/VAD exigem ajustes antes de revisão | Apenas `ICFEr v1` (`published_snapshot` íntegro) |

---

## 8. Riscos Clínicos e Regulatórios

1. **Risco de exposição prematura de doses e interações não revisadas (`CRITICAL` — `F-01` / `F-03`):** publicar uma monografia sem corrigir antes as políticas RLS de `medication_dosages`, `medication_interactions` e `medication_sus_status` exporá imediatamente rascunhos posológicos e registros SUS não verificados.
2. **Risco de falso negativo no alerta de washout 36h IECA ↔ ARNI em `/prescricoes` (`MEDIUM` → clínico relevante quando publicado — `F-14`, `F-17`):** a busca por `split(" ")[0]` falha em nomes iniciados por sal (`"Maleato de Enalapril"`) e o cadastro atual não cobre outros IECAs (captopril, ramipril, lisinopril).
3. **Risco regulatório de defasagem normativa (`HIGH` — `F-05`, `F-06`):** RENAME 2026 (Portaria GM/MS nº 12.741/2026) já vigente e ausência de `dapagliflozina` em `rename_entries` podem gerar informação desatualizada sobre acesso ao SUS.
4. **Risco de reconciliação silenciosa incorreta na ingestão (`HIGH` — `F-04`):** pareamento por primeiro token (`"cloridrato"`) ou `PRINCIPIO_ATIVO` vazio pode classificar substâncias diferentes como `official_id_confirmed`.

---

## 9. Riscos de Segurança e Integridade

- **Controles comprovadamente fortes hoje (`PASS`):** `40/40` tabelas `public` com `ENABLE` + `FORCE RLS`, `0` funções `SECURITY DEFINER`, `default-deny` comprovado com `invalid_role` (`0` linhas em todas as 17 contagens), isolamento bidirecional entre `clinbase_app` (erro `42501` em `auth.*`) e `clinbase_auth` (erro `42501` em `public.diseases`), triggers ativos (`tgenabled = 'O'`) em `content_versions`, `audit_logs`, `source_verification_logs` e `profiles`, e construtor `/prescricoes` 100% zero-PHI (nenhum envio de dados de paciente ao servidor).
- **Lacunas concretas a fechar na Etapa 12:** `F-01` (RLS dosagens/interações), `F-02` (preservação de `match_confidence` e DCB na reingestão), `F-03` (RLS `medication_sus_status`), `F-08` (trilha `name_history` e `regulatory_history`), `F-16` (guarda explícita de banco dev nos scripts de ingestão).

---

## 10. Recomendações Priorizadas (Ordem de Execução para Etapa 12)

1. **Bloqueio P0 (Nova Migration `0012` + `pharmacology-service.ts`):** endurecer políticas RLS `SELECT` em `medication_dosages` (`clinical_review_status = 'clinically_reviewed'`), `medication_interactions` (`editorial_status = 'published'`) e `medication_sus_status` (`verification_status = 'verified'`), replicando os filtros em `getPharmacologyDetailBySlug` (`F-01`, `F-03`).
2. **Bloqueio P0 (Pipeline de Ingestão):** corrigir `ingest-national-br.ts` para preservar `match_confidence` quando `quarantine_status IN ('resolved_confirmed', 'resolved_rejected')` e não apagar `official_dcb_confirmed`/`dcb_code` sem `--dcb-csv` (`F-02`); remover o bypass por primeiro token de sal/vazio em `ingestion-engine.ts` (`F-04`); popular `name_history` e `regulatory_history` (`F-08`); adicionar guarda explícita `clinbase_dev` nos scripts (`F-16`).
3. **Prioridade P1 (Regulatório e RENAME/CMED):** atualizar parser/ingestão para a **RENAME 2026** (Portaria GM/MS nº 12.741/2026) corrigindo a rejeição de `dapagliflozina` e a classificação hospitalar de `furosemida 10 mg/mL` (`F-05`, `F-06`), atualizar a competência CMED mais recente e exibir `cmedCompetence` na tabela de `/medicamentos/[slug]` (`F-19`), além de incorporar o cruzamento oficial com a Lista Consolidada DCB (RDC nº 955/2024).
4. **Prioridade P1 (Qualidade Clínica e Prescrição):** corrigir os `7` `source_id` incorretos em `medication_dosages` (`F-07`), corrigir o matching de interações por `activeIngredientId` (em vez de `split(" ")[0]`) e o carregamento de interações via `?medicamento=` em `PrescriptionBuilderClient.tsx` (`F-14`), e expandir a interação IECA + ARNI para os demais IECAs do catálogo (`F-17`).
5. **Prioridade P2 (Rastreabilidade Editorial dos Capítulos Draft):** migrar `DM2 Claims #1–#2` para `ADA 2027` (`F-09`), harmonizar `PAC Claim #5` vs. `Claim #9` (`F-10`), ajustar `precision` para `'partial'` onde `document_page IS NULL` ou conferir páginas nos PDFs originais (`F-11`), padronizar `medications.dcb_name`/`visibility` (`F-13`) e deduplicar as `6` associações invertidas (`F-12`).

---

## 11. Itens que Exigem Revisão Humana (Não Automatizáveis)

1. **Revisão clínica médica obrigatória** de todas as `10` monografias aprofundadas da ICFEr, `19` esquemas posológicos (`draft_extracted`), `12` interações (`draft`) e `5` capítulos clínicos em `draft` (`DM2`, `DPOC`, `Via aérea difícil`, `PAC`, `TDM`) antes de qualquer promoção para `in_review`/`published`.
2. **Revisão documental/regulatória humana** dos `10` registros de acesso SUS (`pending_verification`) frente à RENAME 2026 e aos PDFs integrais dos PCDTs (ICFEr 2024, DM2 2026, DPOC 2025).
3. **Triagem farmacêutica humana** dos `137` registros em quarentena (separando erro real de cadastro como o registro `167250010` — `"PRODUTO TESTE 21.08"` `CAPTOPRIL` vs. `paracetamol` — de equivalências de sal/sinônimos como `cloridrato` vs. `hiclato de doxiciclina` ou `metimazol` vs. `tiamazol`).
4. **Decisão editorial clínica** sobre a controvérsia **ATS 2025 vs. IDSA 2026** na PAC com vírus respiratório positivo e sobre adoção de duração `< 5 dias` na APS/SUS frente à SBPT 2018.

---

## 12. Estado Final da Auditoria

- **Auditoria técnica independente:** **CONCLUÍDA** (todas as 8 fases executadas com evidência real).
- **Evidência documental externa:** **PARCIALMENTE CONFIRMADA** (existência, edição, data e recomendações principais confirmadas em fontes oficiais; itens dependentes de PDF integral/Lista DCB/RENAME 2026 integral classificados explicitamente como `UNVERIFIED`).
- **Conteúdo clínico pendente de revisão humana:** `28` capítulos em `draft`, `21` monografias em `draft`, `19` esquemas em `draft_extracted`, `12` interações em `draft`, `10` registros SUS em `pending_verification`, `137` apresentações em `quarantined` — **nenhum foi alterado ou promovido**.
- **Conteúdo efetivamente aprovado e publicado:** exclusivamente `1` capítulo (`Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)`, `v1`, `published_snapshot` `20.072 B` UTF-8 / `19.733` chars, íntegro e imutável).
- **Correção técnica isolada aplicada nesta etapa:** `scripts/qa/audit-live-rls.mjs:154` (`'reviewed'` → `'clinically_reviewed'`), validada com `npm run qa:gate` e `npm run qa:db-live`.
