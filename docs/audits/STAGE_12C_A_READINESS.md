# CLINBASE — ETAPA 10.6: PRONTIDÃO TÉCNICA E PLANO EXECUTÁVEL DA ETAPA 12C-A (`F-14`, `F-17` E `F-07`)

**Data:** `02/01/2027` (`America/Sao_Paulo`, UTC-3)  
**Natureza do documento:** Baseline verificável e plano técnico executável **somente-leitura** para a **Etapa 12C-A** (nenhum código de aplicação, migration ou dado de banco foi alterado nesta etapa).  

---

## 1. Baseline Git e Preservação da Auditoria Global

- **Repositório:** `C:\Projetos\clinbase` · Branch: `main`
- **Commit local exclusivo da Etapa 10.5:** `5e2736ceb0f8491e08ee1df3dbf38803e7b373e2` (`5e2736c`)  
  - Mensagem: `docs(audit): record global project continuity and master backlog`  
  - Arquivos registrados (`2`): [`docs/audits/PROJECT_CONTINUITY_AUDIT.md`](./PROJECT_CONTINUITY_AUDIT.md) e [`docs/audits/PROJECT_BACKLOG_MASTER.md`](./PROJECT_BACKLOG_MASTER.md).
- **Sequência de commits locais preservada (`main...origin/main [ahead 15]`):**
  - `5e2736c` — Auditoria global de continuidade e backlog mestre (Etapa 10.5)
  - `5b0e7cc` — Hardening do pipeline de ingestão farmacológica `F-02`, `F-04`, `F-08`, `F-16` (Etapa 12B)
  - `cd6565d` — Hardening RLS e serviços `F-01`, `F-03` + migration `0012` (Etapa 12A)
  - `ceabe3b` — Auditoria independente de integridade (Etapa 11)
- **Banco verificado (somente-leitura via `BEGIN TRANSACTION READ ONLY ... ROLLBACK`):** Neon `clinbase_dev` (`clinbase_app`), `13` migrations (`0000`–`0012`), `0` alterações realizadas, sem `git push`, sem `deploy`.

---

## 2. Diagnóstico Técnico Individual (`F-14`, `F-17` e `F-07`)

### 2.1. `F-14` — Matching de Medicamentos e Interações no Construtor de Prescrição (`/prescricoes`)

#### Arquivos, serviços, componentes e testes envolvidos
- **Frontend:** [`src/components/prescriptions/PrescriptionBuilderClient.tsx`](../../src/components/prescriptions/PrescriptionBuilderClient.tsx) (`StructuredPrescriptionItem` L35–59, `detectedPublishedInteractions` L165–199, `useEffect(initialIngredientSlug)` L208–235, `handleSelectCatalogIngredient` L270–314, `handleStartEdit` L415–452).
- **Serviço de backend:** [`src/services/pharmacology/pharmacology-service.ts`](../../src/services/pharmacology/pharmacology-service.ts) (`PharmacologyInteractionDetail`, `getPharmacologyDetailBySlug` L479–504).
- **Rota API:** [`src/app/api/pharmacology/[slug]/route.ts`](../../src/app/api/pharmacology/%5Bslug%5D/route.ts).
- **Utilitários reutilizáveis já existentes:** `decomposeSubstanceComponents` e `extractActiveMoietySignature` em [`src/services/pharmacology/ingestion-integrity.ts`](../../src/services/pharmacology/ingestion-integrity.ts).
- **Testes existentes:** [`tests/unit/stage9-pharmacology-and-prescription.test.tsx`](../../tests/unit/stage9-pharmacology-and-prescription.test.tsx) e [`tests/unit/stage10-national-pharmacology-monographs.test.tsx`](../../tests/unit/stage10-national-pharmacology-monographs.test.tsx) (nenhum cobre ainda detecção de interação entre 2 itens adicionados em `/prescricoes`!).

#### Comportamento atual e causas técnicas comprovadas
1. **Perda de identificadores estáveis no DTO (`pharmacology-service.ts:479-504`):** `getPharmacologyDetailBySlug` consulta `medicationInteractions` apenas por `medicationAId = medRow.id` (unidirecional) e **descarta** `activeIngredientAId`, `activeIngredientBId`, `medicationAId` e `medicationBId` ao montar `PharmacologyInteractionDetail`.
2. **Item de prescrição sem identidade molecular (`PrescriptionBuilderClient.tsx:35-59`):** `StructuredPrescriptionItem` armazena apenas `ingredientSlug` e `activeIngredientName` — não guarda `activeIngredientId`, `dcbCode`, `isCombination`, `therapeuticClasses` nem radicais moleculares ativos.
3. **Matching textual frágil por primeira palavra (`PrescriptionBuilderClient.tsx:177-182`):**
   ```ts
   inter.interactingSubstanceName
     .toLowerCase()
     .includes(other.activeIngredientName.toLowerCase().split(" ")[0] ?? "")
   ```
   - **Falso negativo por prefixo de sal:** `"Maleato de Enalapril".split(" ")[0]` gera `"maleato"`, que falha contra `"Enalapril"` ou `"IECA"`, podendo **silenciar o alerta de washout de 36 horas** entre IECA e Sacubitril/Valsartana!
   - **Falso positivo por prefixo de sal:** `"Cloridrato de Amiodarona"` ou `"Cloridrato de Propranolol"` gera `"cloridrato"`, casando falsamente com qualquer interação cujo texto contenha `"cloridrato"` (ex.: `"Cloridrato de Verapamil"`).
   - **Falso negativo/positivo em associações e ordem invertida:** `"Valsartana + Sacubitril"` gera `"valsartana"`, podendo casar com `"Valsartana"` isolada (falso positivo para ARNI) ou falhar contra `"Sacubitril + Valsartana"` (falso negativo).
4. **Falha de carga de interações em `?medicamento=` e edição (`L208-235` e `L415-452`):** o `useEffect` que carrega `initialIngredientSlug` e `handleStartEdit` populam `selectedDetail`, mas **não** alimentam `knownPublishedInteractions` — fazendo o primeiro fármaco adicionado via link direto de `/medicamentos/[slug]` ou de capítulo clínico ficar sem suas interações em memória.
5. **Regras não publicadas:** hoje `detectedPublishedInteractions` exige `inter.editorialStatus === "published"` (correto e preservado pela Etapa 12A). **Invariante obrigatória:** a correção do matcher nunca deve disparar alertas clínicos para registros em `draft` como se fossem clinicamente confirmados.

#### Riscos clínicos
- **Omissão silenciosa de contraindicação fatal/grave (falso negativo):** especialmente angioedema grave por ausência de washout de 36 horas entre IECA e sacubitril/valsartana, duplo bloqueio SRAA (`IECA + BRA`), BAV/bradicardia grave (`betabloqueador + verapamil/diltiazem`) e `triple whammy` (`IECA + AINE`).
- **Fadiga de alerta e confusão clínica (falso positivo):** disparos incorretos por compartilhamento de sal (`"cloridrato"`, `"maleato"`, `"sulfato"`).

---

### 2.2. `F-17` — Cobertura e Identificação de Interações IECA + ARNI e Pares Estruturados

#### Evidência direta extraída de `clinbase_dev` (Read-Only)
1. **Tabela `public.medication_interactions` (`12` registros, todos em `editorial_status = 'draft'`):**
   - `8` registros possuem `active_ingredient_b_id` preenchido (incluindo `inter:enalapril:sacubitril-valsartana` e `inter:sacubitril-valsartana:enalapril`, ambos ligados **exclusivamente** a `maleato-de-enalapril` ↔ `sacubitril-valsartana-sodica-hidratada`).
   - `4` registros possuem **`active_ingredient_b_id = NULL` e `medication_b_id = NULL`** (texto livre):
     - `inter:bisoprolol:verapamil-diltiazem`
     - `inter:carvedilol:verapamil-diltiazem`
     - `inter:furosemida:digoxina`
     - `inter:enalapril:aines-triple-whammy`
2. **Descoberta crítica no catálogo real `public.active_ingredients` (causa de falso negativo estrutural):**
   - **ARNI possui `2` registros distintos em `active_ingredients`:**
     - `97a79d00-79ca-491f-8c05-45e1be7f6141` (`sacubitril-valsartana-sodica-hidratada`, `medication_id = 6c8beb04-...`) — único ligado às interações.
     - **`03f9ab5f-4c38-4d6a-a01d-ff59acfb216e` (`valsartana-sacubitril` — `'Valsartana + Sacubitril'`, `is_combination = true`, `medication_id = NULL`)** — **se o prescritor escolher esta entrada no catálogo oficial, nenhuma interação é carregada!**
   - **IECA possui `15` registros ativos em `active_ingredients` (`7` monofármacos + `8` associações fixas), mas apenas `1/15` (`maleato-de-enalapril`) tem `medication_id`:**
     - Monofármacos sem monografia (`6`): `captopril`, `cloridrato-de-benazepril`, `lisinopril`, `lisinopril-di-hidratado`, `perindopril`, `ramipril`.
     - Associações fixas contendo IECA sem monografia (`8`): `maleato-de-enalapril-hidroclorotiazida`, `hidroclorotiazida-ramipril`, `besilato-de-anlodipino-ramipril`, `indapamida-perindopril`, `indapamida-perindopril-arginina`, `besilato-de-anlodipino-perindopril-arginina`, `besilato-de-anlodipino-indapamida-perindopril-arginina`, `besilato-de-anlodipino-cloridrato-de-benazepril`.
   - **Parceiros B dos 4 registros sem ID existem no catálogo:** `digoxina` (`1d55933c-...`), `metildigoxina` (`faa88126-...`), `cloridrato-de-verapamil` (`927a3698-...`), `cloridrato-de-diltiazem` (`c6f313ac-...`) e `30+` variantes de sal de AINEs sistêmicos (`ibuprofeno*`, `diclofenaco*`, `naproxeno*`, `cetoprofeno*`, `meloxicam`, `celecoxibe`, `etoricoxibe`, `indometacina`, `piroxicam*`, `tenoxicam`, `cetorolaco*`, `nimesulida*`).

#### Causa técnica e limitação arquitetural
- `medication_interactions.medication_a_id` é `NOT NULL` (FK → `medications.id`), e apenas `21` medicamentos possuem registro em `medications`. Assim:
  1. Um par cadastrado apenas como `Enalapril ↔ Sacubitril/Valsartana` deixa descobertos `14` registros de IECAs (inclusive `Captopril`, `Ramipril`, `Lisinopril`, `Perindopril`, `Benazepril` e **todas as associações fixas como `Enalapril + Hidroclorotiazida`**) e o segundo registro de ARNI (`valsartana-sacubitril`).
  2. Mesmo se o backend retornar `activeIngredientBId`, uma busca estritamente por `medicationAId` não detecta a interação quando o prescritor seleciona `Captopril` + `Valsartana + Sacubitril` (nenhum dos dois tem `medication_id`!).
- **Solução arquitetural limpa (sem inventar regras clínicas nem criar explosão combinatória):**
  - Construir um módulo determinístico de **identidade molecular e classificação farmacológica fechada** (`src/services/pharmacology/interaction-matcher.ts`), reutilizando `decomposeSubstanceComponents` + `extractActiveMoietySignature` (`ingestion-integrity.ts`):
    - Decompõe cada item da prescrição em seus **radicais moleculares ativos** (ex.: `Maleato de Enalapril + Hidroclorotiazida` → `["enalapril", "hidroclorotiazida"]`; `Valsartana + Sacubitril` e `Sacubitril Valsartana Sódica Hidratada` → `["sacubitril", "valsartana"]`).
    - Classifica classes farmacológicas de alto risco exclusivamente por **listas fechadas de radicais ativos canônicos** (jamais regex genérica ou primeira palavra!):
      - `ACE_INHIBITOR`: `{captopril, enalapril, lisinopril, ramipril, perindopril, benazepril, fosinopril, cilazapril, quinapril, trandolapril, delapril, imidapril, zofenopril}`
      - `ARNI`: presença simultânea de `sacubitril` **e** `valsartana` no mesmo item
      - `ARB`: `{losartana, valsartana, candesartana, irbesartana, olmesartana, telmisartana, azilsartana}` (quando **não** combinado com `sacubitril`)
      - `NON_DHP_CCB`: `{verapamil, diltiazem}`
      - `DIGITALIS`: `{digoxina, metildigoxina}`
      - `SYSTEMIC_NSAID`: lista fechada de radicais AINEs sistêmicos presentes no catálogo (`ibuprofeno`, `diclofenaco`, `naproxeno`, `cetoprofeno`, `nimesulida`, `meloxicam`, `celecoxibe`, `etoricoxibe`, `indometacina`, `piroxicam`, `tenoxicam`, `cetorolaco`, `acido mefenamico`, `aceclofenaco`, `lornoxicam`)
      - `LOOP_DIURETIC` / `MRA` / `SGLT2I` / `BETA_BLOCKER_HF` conforme registros existentes.
  - No banco/serviço:
    - Preencher `active_ingredient_b_id` onde há alvo único inequívoco (`inter:furosemida:digoxina` → `digoxina`, e dividir `verapamil`/`diltiazem` em pares com `active_ingredient_b_id` exato **ou** manter o registro de classe + mapeamento determinístico — mantendo `editorial_status = 'draft'`!).
    - **Fundamental:** o matcher no `/prescricoes` só ativa alertas cuja regra de interação correspondente esteja **publicada (`editorial_status = 'published'`)** no PostgreSQL (ou, no caso de IECA + ARNI, vinculada à regra publicada de classe na monografia de Sacubitril/Valsartana / Enalapril — nunca ativando regras `draft` como se fossem publicadas!).
    - Para o segundo registro de ARNI (`valsartana-sacubitril`), garantir consulta de interações publicada por **radical molecular ativo equivalente** (`sacubitril + valsartana`) no `pharmacology-service.ts` (ou vínculo controlado após revisão de `F-12`), impedindo que escolher `"Valsartana + Sacubitril"` contorne o alerta de washout de 36 horas!

---

### 2.3. `F-07` — Auditoria Individual dos 7 Vínculos `source_id` em `medication_dosages`

#### Causa técnica comprovada em código
Em [`scripts/pharmacology/seed-icfer-monographs.ts`](../../scripts/pharmacology/seed-icfer-monographs.ts) (L1596–1609 e L1762–1824):
1. O script resolveu apenas 5 fontes fixas de ICFEr (`esc2021`, `esc2023`, `sbc2021`, `pcdtIcfer`, `rename2024`) e forçou os 7 esquemas de indicações não-ICFEr a reutilizarem essas chaves.
2. Além disso, o `onConflictDoUpdate` de `medicationDosages` (L1798–1824) **omite `sourceId`**, impedindo que correções posteriores no seed atualizem o `source_id` já gravado.

#### Classificação rigorosa de cada um dos 7 vínculos (sem alteração de registros)

*Nota:* Os demais `12/19` esquemas (todos de ICFEr) apontam para `ESC 2021 Heart Failure` / `ESC 2023 Focused Update`, coerentes com as tabelas citadas (permanecem em `draft_extracted` aguardando revisão clínica humana). Abaixo, a auditoria individual dos **`7` vínculos sinalizados em `F-07`**:

| # | `dedup_key` | Medicamento / Indicação | `source_id` Atual em `clinbase_dev` | Fontes Pertinentes em `public.sources` Hoje | Classificação Formal | Justificativa Objetiva |
| :-: | --- | --- | --- | --- | --- | --- |
| **1** | `dosage:carvedilol:has:adult` | Carvedilol — HAS (`12,5–25 mg 12/12h`, máx. `50 mg/dia`) | `4cb1e95a-...` (**SBC Atualização Diretriz Brasileira de IC 2021**) | `71027673-...` (*2024 ESC Guidelines elevated BP/HTN*, `verified`); **ausentes:** *Diretriz Brasileira de HAS (SBC)* e bula ANVISA. | **`CONFIRMED_INCORRECT`** · **`SOURCE_NOT_FOUND`** · **`REQUIRES_HUMAN_REVIEW`** | Diretriz de IC não sustenta posologia primária de HAS; fonte brasileira primária (SBC HAS / bula ANVISA) não está cadastrada em `public.sources`. |
| **2** | `dosage:dapagliflozina:dm2-drc:adult` | Dapagliflozina — DM2 alto risco CV/renal ou DRC albuminúrica (`10 mg 1x/dia`) | `4544fa08-...` (**PCDT ICFEr 2024**) | **Já cadastradas (`verified`):** `bfe20598-...` (*PCDT DM2 2026 — Portaria SCTIE/MS nº 13/2026*), `ec36c6bd-...` (*PCDT DRC MS/CONITEC*), `e4a870aa-...` (*KDIGO 2024 CKD*), `50e476a1-...` (*ADA 2027*). | **`CONFIRMED_INCORRECT`** · **`REQUIRES_HUMAN_REVIEW`** | PCDT de ICFEr não sustenta indicação DM2/DRC; embora as fontes corretas já existam em `public.sources`, a escolha da fonte primária (ou desdobramento em 2 esquemas: DM2 vs. DRC) e conferência de páginas/TFGe exige revisão documental humana (`UV-01`). |
| **3** | `dosage:bisoprolol:fa-controle-fc:adult` | Bisoprolol — Controle de FC em Fibrilação Atrial crônica (`2,5–10 mg 1x/dia`) | `9b625333-...` (**2021 ESC Guidelines Heart Failure**) | **Nenhuma** diretriz de Fibrilação Atrial (ESC 2024 AF ou SBC FA) cadastrada em `public.sources`. | **`CONFIRMED_INCORRECT`** · **`SOURCE_NOT_FOUND`** · **`REQUIRES_HUMAN_REVIEW`** | ESC 2021 HF não é diretriz primária de FA crônica geral; nenhuma diretriz de FA existe em `public.sources`. |
| **4** | `dosage:hidralazina:obstetricia-vo:pregnant` | Hidralazina — Controle pressórico oral na gestação (`pregnant`, `25–50 mg 8/8h–6/6h`) | `2ab3a628-...` (**RENAME 2024 2ª ed.**) | `58db4c11-...` (*ACOG Practice Bulletin 222 — 2020*, `verified`); **ausente:** *Manual de Gestação de Alto Risco — MS (2022)* / FEBRASGO. | **`CONFIRMED_INCORRECT`** · **`SOURCE_INSUFFICIENT`** · **`SOURCE_NOT_FOUND`** · **`REQUIRES_HUMAN_REVIEW`** | RENAME é relação de elenco SUS e não sustenta posologia obstétrica; o Manual do MS citado em `source_location` não existe em `public.sources`; população gestante exige validação clínica humana obrigatória. |
| **5** | `dosage:espironolactona:has-resistente:adult` | Espironolactona — HAS resistente (`25–50 mg 1x/dia`) | `2ab3a628-...` (**RENAME 2024 2ª ed.**) | `71027673-...` (*2024 ESC Guidelines elevated BP/HTN*, `verified`); **ausente:** *Diretriz Brasileira de HAS (SBC)*. | **`CONFIRMED_INCORRECT`** · **`SOURCE_INSUFFICIENT`** · **`SOURCE_NOT_FOUND`** · **`REQUIRES_HUMAN_REVIEW`** | RENAME não sustenta posologia de HAS resistente; Diretriz Brasileira de HAS (SBC) citada em `source_location` não está cadastrada em `public.sources`. |
| **6** | `dosage:losartana:has:adult` | Losartana — HAS e nefroproteção em DM2 (`50–100 mg/dia`) | `2ab3a628-...` (**RENAME 2024 2ª ed.**) | `71027673-...` (*2024 ESC HAS*), `ec36c6bd-...` (*PCDT DRC*); **ausentes:** *Diretriz Brasileira de HAS (SBC)* e bula ANVISA. | **`CONFIRMED_INCORRECT`** · **`SOURCE_INSUFFICIENT`** · **`SOURCE_NOT_FOUND`** · **`REQUIRES_HUMAN_REVIEW`** | RENAME não sustenta posologia; fonte brasileira de HAS citada em `source_location` não está cadastrada em `public.sources` e o esquema mistura HAS + nefroproteção DM2. |
| **7** | `dosage:enalapril:has:adult` | Enalapril — HAS primária (`5–40 mg/dia`, 1–2x/dia) | `2ab3a628-...` (**RENAME 2024 2ª ed.**) | `71027673-...` (*2024 ESC HAS*); **ausentes:** *Diretriz Brasileira de HAS (SBC)* e bula ANVISA. | **`CONFIRMED_INCORRECT`** · **`SOURCE_INSUFFICIENT`** · **`SOURCE_NOT_FOUND`** · **`REQUIRES_HUMAN_REVIEW`** | RENAME não sustenta posologia; fonte brasileira de HAS citada em `source_location` não está cadastrada em `public.sources`. |

**Resumo da classificação `F-07`:** `0` `CONFIRMED_CORRECT` · **`7/7` `CONFIRMED_INCORRECT`** · **`4/7` `SOURCE_INSUFFICIENT`** (RENAME usada como fonte posológica) · **`6/7` `SOURCE_NOT_FOUND`** (fontes primárias ausentes em `public.sources`) · **`7/7` `REQUIRES_HUMAN_REVIEW`**.

---

## 3. Plano Técnico Executável da Etapa 12C-A

### Limite explícito de escopo (o que NÃO entra na Etapa 12C-A)
- **NÃO** atualizar RENAME 2026 nem CMED.
- **NÃO** executar ingestão nacional.
- **NÃO** publicar monografias, esquemas posológicos ou interações (todos permanecem em `draft` / `draft_extracted` até revisão clínica humana).
- **NÃO** criar novos módulos (Documentos Médicos, Favoritos/Histórico, Admin de Farmacologia).
- **NÃO** alterar `staging`/`production`, RLS da migration `0012` ou fazer push/deploy.

### A. Correções de Software
1. **Criar [`src/services/pharmacology/interaction-matcher.ts`](../../src/services/pharmacology/interaction-matcher.ts)** (módulo puro, determinístico, sem acesso ao banco):
   - Extrair radicais moleculares ativos normalizados reutilizando `decomposeSubstanceComponents` e `extractActiveMoietySignature` (`ingestion-integrity.ts`), tratando sais, hidratos, acentos, ordem invertida e associações fixas.
   - Mapear classes terapêuticas fechadas e auditáveis (`ACE_INHIBITOR`, `ARNI`, `ARB`, `NON_DHP_CCB`, `DIGITALIS`, `SYSTEMIC_NSAID`, etc.) **exclusivamente** por radicais ativos canônicos (zero `split(" ")[0]`, zero regex solta).
   - Função `detectPublishedPrescriptionInteractions(items, publishedInteractionRules)`:
     - **Passo 1 (Prioridade máxima):** correspondência exata por `activeIngredientId` (bidirecional: `A↔B` e `B↔A`).
     - **Passo 2:** correspondência por radical molecular ativo canônico (ex.: `valsartana-sacubitril` ↔ `sacubitril-valsartana-sodica-hidratada`; `lisinopril` ↔ `lisinopril-di-hidratado`).
     - **Passo 3:** correspondência por classe farmacológica explícita quando a regra publicada define alvo de classe (ex.: qualquer `ACE_INHIBITOR` simples ou associação fixa como `Maleato de Enalapril + Hidroclorotiazida` × `ARNI` → alerta de **washout obrigatório de 36 horas**; `ACE_INHIBITOR` × `SYSTEMIC_NSAID`; `BETA_BLOCKER_HF` × `NON_DHP_CCB`).
     - **Guarda absoluta:** ignora qualquer interação cujo `editorialStatus !== "published"`. Jamais gera alerta clínico a partir de regra em `draft` ou inferência não sustentada por regra publicada no banco.
2. **Atualizar [`src/services/pharmacology/pharmacology-service.ts`](../../src/services/pharmacology/pharmacology-service.ts):**
   - Enriquecer `PharmacologyInteractionDetail` com `activeIngredientAId`, `activeIngredientBId`, `medicationAId`, `medicationBId` e `targetClassKey` (derivado de metadado estruturado ou mapeamento determinístico dos registros existentes).
   - Em `getPharmacologyDetailBySlug`, carregar interações **bidirecionalmente** (`medicationAId = medRow.id OR activeIngredientAId = ing.id OR activeIngredientBId = ing.id`), preservando **rigorosamente** `editorialStatus = 'published'` para `!isEditorialViewer` (defesa em profundidade da Etapa 12A).
   - Permitir resolução de interações publicadas equivalentes para o 2º registro de ARNI (`valsartana-sacubitril`) e para os `14` IECAs sem `medication_id`, consultando interações publicadas aplicáveis à sua classe/radical (via query explícita sob `FORCE RLS`, sem jamais expor `draft`!).
3. **Atualizar [`src/components/prescriptions/PrescriptionBuilderClient.tsx`](../../src/components/prescriptions/PrescriptionBuilderClient.tsx):**
   - Adicionar `activeIngredientId`, `dcbCode`, `isCombination` e `therapeuticClasses` a `StructuredPrescriptionItem`.
   - Substituir `detectedPublishedInteractions` pela chamada ao `detectPublishedPrescriptionInteractions(...)` determinístico.
   - Popular `knownPublishedInteractions` também no `useEffect(initialIngredientSlug)` (`?medicamento=`) e no `handleStartEdit`.
   - Aproveitar (higiene localizada no mesmo arquivo, `F-19` parcial): limpar `appliedScheme` ao adicionar item e ressincronizar `selectedProductId` ao editar.
4. **Atualizar [`scripts/pharmacology/seed-icfer-monographs.ts`](../../scripts/pharmacology/seed-icfer-monographs.ts)** *(código do seed, sem executar ingestão nacional)*:
   - Incluir `sourceId: sql\`excluded.source_id\`` no `onConflictDoUpdate` de `medicationDosages` para que futuras correções de fonte tenham efeito real.

### B. Correções de Integridade de Dados (Estritamente em `clinbase_dev`, sem publicar nada)
1. **Para `F-07` (integridade imediata sem inventar fonte):**
   - **Opção recomendada e segura (zero suposição):** remover imediatamente os `7` `source_id` comprovadamente incorretos (`source_id = NULL` nos 7 registros `draft_extracted` de `medication_dosages`), registrando em `notes`/`source_location` o marcador explícito `[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA]` e trilha em `audit_logs`, **até** que as fontes faltantes sejam cadastradas e conferidas por revisão humana (evitando manter no banco um `source_id` falso que aponta HAS para SBC IC ou RENAME!).
   - *Alternativa condicionada:* para `dosage:dapagliflozina:dm2-drc:adult`, caso o responsável pelo projeto aprove previamente o vínculo ao `PCDT DM2 2026` (`bfe20598-...`) ou `PCDT DRC` (`ec36c6bd-...`) já existentes e `verified` em `public.sources`, vincular apenas com `source_location` marcada como `pendente de conferência de página no PDF integral`.
2. **Para `F-17` (enriquecimento estrutural em `draft`, zero publicação):**
   - Preencher `active_ingredient_b_id` em `inter:furosemida:digoxina` (`digoxina`: `1d55933c-037f-4ee7-97ba-b91f751c93fd`).
   - Desdobrar ou complementar `verapamil`/`diltiazem` com os UUIDs reais (`cloridrato-de-verapamil` `927a3698-...` e `cloridrato-de-diltiazem` `c6f313ac-...`), mantendo `editorial_status = 'draft'`.
   - Preservar `editorial_status = 'draft'` em `100%` das interações (zero promoção automática).

### C. Necessidades de Validação Clínica (Revisão Humana Obrigatória)
1. Confirmar clinicamente os `7` esquemas não-ICFEr (`F-07`), especialmente **hidralazina VO na gestação** (`population = 'pregnant'`) e o desdobramento DM2 vs. DRC de dapagliflozina.
2. Validar clinicamente a lista fechada de radicais ativos para as classes de interação (`ACE_INHIBITOR`, `ARNI`, `ARB`, `NON_DHP_CCB`, `DIGITALIS`, `SYSTEMIC_NSAID`) e revisar a extensão de `triple whammy` para `BRA + AINE` e `ARNI + AINE` (apenas após revisão humana — não inventar na 12C-A).
3. Aprovar futuramente a publicação (`draft → published`) das interações e monografias em etapa posterior (Etapa 14).

### D. Necessidades de Fontes Documentais (Externas à 12C-A)
Para encerrar definitivamente `F-07` com `source_id` verificados (em etapa subsequente ou mediante fornecimento dos documentos oficiais):
1. **Diretriz Brasileira de Hipertensão Arterial (SBC)** (atual vigente) — para `carvedilol:has`, `espironolactona:has-resistente`, `losartana:has`, `enalapril:has`.
2. **ESC 2024 Guidelines for the management of Atrial Fibrillation** (e/ou **Diretriz Brasileira de FA — SBC**) — para `bisoprolol:fa-controle-fc`.
3. **Manual de Gestação de Alto Risco — Ministério da Saúde (2022)** (e conferência do ACOG Practice Bulletin 222) — para `hidralazina:obstetricia-vo:pregnant`.
4. **Conferência de página/critérios nos PDFs integrais** de `PCDT DM2 2026` (Portaria SCTIE/MS nº 13/2026) e `PCDT DRC` — para `dapagliflozina:dm2-drc`.

### E. Testes Automatizados Obrigatórios (Unitários + UI em Vitest)
Criar suíte dedicada `tests/unit/stage12c-a-prescription-interactions.test.tsx`:
1. **Eliminação de falsos negativos por sal (`F-14`):** `"Maleato de Enalapril"` + `"Sacubitril Valsartana Sódica Hidratada"` dispara alerta `contraindicated` com washout 36h (quando regra publicada).
2. **Eliminação de falsos positivos por sal (`F-14`):** `"Cloridrato de Propranolol"` + `"Cloridrato de Verapamil"` **não** dispara por `"cloridrato"`, e `"Cloridrato de Sertralina"` + `"Cloridrato de Metformina"` retorna `0` interações.
3. **Cobertura integral de classe IECA + ARNI (`F-17`):**
   - `Captopril` + `Sacubitril Valsartana Sódica Hidratada` → alerta washout 36h.
   - `Ramipril` / `Lisinopril` / `Perindopril` / `Cloridrato de Benazepril` + `Valsartana + Sacubitril` (2º registro ARNI!) → alerta washout 36h.
   - Associação fixa **`Maleato de Enalapril + Hidroclorotiazida`** + `Sacubitril/Valsartana` → alerta washout 36h.
   - Associação fixa **`Besilato de Anlodipino + Ramipril`** + `Sacubitril/Valsartana` → alerta washout 36h.
4. **Não confusão entre BRA isolado e ARNI:** `"Valsartana"` isolada + `"Maleato de Enalapril"` **não** dispara alerta específico de washout 36h de ARNI (dispara apenas duplo bloqueio SRAA IECA+BRA se regra publicada existir).
5. **Carregamento via `?medicamento=<slug>` (`F-14`):** abrir `PrescriptionBuilderClient` com `initialIngredientSlug="sacubitril-valsartana-sodica-hidratada"` e adicionar `Maleato de Enalapril` dispara o alerta imediatamente.
6. **Bloqueio absoluto de regras `draft` (`F-01` + governança):** regra com `editorialStatus: "draft"` **nunca** dispara alerta na prescrição (0 alertas falsamente confirmados).
7. **Pares estruturados (`F-17`):** `Carvedilol` + `Cloridrato de Verapamil` / `Cloridrato de Diltiazem`, `Furosemida` + `Digoxina`, `Maleato de Enalapril` + `Ibuprofeno` / `Diclofenaco Sódico` (quando publicados).
8. **Zero PHI preservado:** nenhuma chamada `POST`/`PUT`/`PATCH` de dados de paciente durante toda a interação.

### F. Testes com PostgreSQL Real (`clinbase_dev`, Transação com `ROLLBACK` + `qa:db-live`)
1. Testar `getPharmacologyDetailBySlug` sob `clinbase_app` contra `clinbase_dev` com fixtures sintéticos em transação com `ROLLBACK`:
   - `anon`/`reader` recebe `0` interações `draft` (preservando migration `0012` / `F-01`).
   - Quando uma interação sintética está `published` sob monografia sintética publicada, `getPharmacologyDetailBySlug` retorna `activeIngredientAId` e `activeIngredientBId` tanto ao consultar o fármaco A quanto ao consultar o fármaco B (bidirecionalidade) e também ao consultar IECAs/ARNI equivalentes.
2. Confirmar após `ROLLBACK`: `0` fixtures remanescentes, `0` monografias/interações publicadas, `qa:gate` `5/5` e `qa:db-live` `8/8`.

### G. Critérios Objetivos de Aceitação da Etapa 12C-A
1. `0` ocorrências de `.split(" ")[0]` ou matching textual simplista em `PrescriptionBuilderClient.tsx`.
2. `100%` dos cenários `IECA (simples ou associação fixa) × ARNI (ambos registros do catálogo)` detectados deterministicamente quando a regra estiver `published`, com `0` falsos positivos por prefixo de sal e `0` disparos para regras `draft`.
3. Carregamento via `?medicamento=<slug>` e fluxo de edição populando `knownPublishedInteractions` corretamente.
4. `0` registros em `medication_dosages` apontando para `source_id` comprovadamente incorreto (`SBC IC 2021`, `PCDT ICFEr 2024` ou `RENAME 2024` em indicações não-ICFEr / posológicas); toda vinculação nova de `F-07` estritamente sustentada por fonte verificada (ou `NULL` aguardando conferência humana, sem aproximação).
5. `qa:gate` (`qa:db-static`, `qa:docs-env`, `typecheck`, `lint`, `vitest`), validação transacional com `ROLLBACK` em `clinbase_dev`, `qa:db-live` e `next build` todos `PASS` (`0` falhas), preservando integralmente `F-01`, `F-02`, `F-03`, `F-04`, `F-08` e `F-16`.

---

## 4. Bloqueios Externos e Decisões que Exigem Revisão Clínica Humana

| Item | Natureza do Bloqueio / Decisão Humana | Impacto na 12C-A |
| --- | --- | --- |
| **Fontes primárias ausentes (`F-07` #1, #3, #4, #5, #6, #7)** | *Diretriz Brasileira de HAS (SBC)*, *ESC 2024 AF / SBC FA* e *Manual de Gestação de Alto Risco (MS 2022)* não existem em `public.sources` (`SOURCE_NOT_FOUND`). | **Não bloqueia o início da 12C-A:** na 12C-A removem-se os `source_id` incorretos (zerando falso vínculo) e cadastra-se fonte apenas quando fornecida/verificada; a validação posológica final aguarda revisão humana. |
| **Conferência de PDFs integrais (`F-07` #2 — `UV-01`)** | Escolher entre `PCDT DM2 2026`, `PCDT DRC` ou desdobrar `dapagliflozina:dm2-drc` em 2 esquemas distintos com conferência de página/TFGe. | Exige decisão editorial/clínica humana. |
| **Publicação de interações (`F-17`)** | Todas as `12` interações estão em `draft`. | A 12C-A implementa, integra e testa o motor completo (com fixtures `published` nos testes), mas **mantém `0` interações publicadas no banco** até aprovação clínica humana na Etapa 14. |
| **Decisão sobre o 2º registro ARNI (`valsartana-sacubitril` vs. `sacubitril-valsartana-sodica-hidratada`)** | Duplicidade de entrada CMED/RENAME em `active_ingredients` (`F-12`). | A 12C-A protege a prescrição contra falso negativo em ambos os registros via matching de radicais ativos (`sacubitril + valsartana`), sem alterar ou fundir registros reais do catálogo antes de decisão farmacêutica formal. |

---

## 5. Registro de Execução (Atualizado em `02/01/2027`)

- **Status da Etapa 12C-A:** **IMPLEMENTAÇÃO TÉCNICA E VALIDAÇÃO DE SOFTWARE/BANCO CONCLUÍDAS** (relatório detalhado em [`STAGE_12C_A_IMPLEMENTATION_REPORT.md`](./STAGE_12C_A_IMPLEMENTATION_REPORT.md)).
- **`F-14`:** corrigido em software (`interaction-matcher.ts`, `pharmacology-service.ts`, `PrescriptionBuilderClient.tsx`) e validado por testes unitários/UI (`203/203`) e PostgreSQL real (`ROLLBACK`).
- **`F-17`:** cobertura técnica estrutural concluída para os `15` registros IECA (`7` individuais + `8` associações fixas), ambos os registros ARNI (`sacubitril-valsartana-sodica-hidratada` e `valsartana-sacubitril`), par `inter:furosemida:digoxina` vinculado (`audit_logs`) e regras de grupo/classe preservadas; todas as `12` interações permanecem em `draft` aguardando revisão clínica humana e publicação editorial.
- **`F-07`:** todos os `7` `source_id` comprovadamente incorretos foram removidos (`source_id = NULL`) com `7` registros imutáveis em `audit_logs` e marcação explícita de pendência; reatribuição definitiva das fontes aguarda cadastro das fontes primárias ausentes e revisão clínica humana.
