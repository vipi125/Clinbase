# CLINBASE — ETAPA 11 (ANEXO 1): AUDITORIA FARMACOLÓGICA, REGULATÓRIA, MONOGRAFIAS, INTERAÇÕES E SUS

**Base auditada:** `clinbase_dev` (extração `BEGIN TRANSACTION READ ONLY` + `ROLLBACK` em `01/01/2027`) + inspeção estática de `scripts/pharmacology/*` e `src/services/pharmacology/*`.

---

## 1. Identidade dos 2.257 Princípios Ativos (`public.active_ingredients`)

### 1.1 Distribuição Verificada no Banco

| `identity_classification` | `match_confidence` | Método / Versão Registrada | Quantidade | Parecer |
| --- | --- | --- | ---: | --- |
| `official_dcb_confirmed` | — | *(Lista Consolidada DCB RDC nº 955/2024 não importada)* | **0** | `PASS` (honestidade documental preservada) |
| `official_rename_name` | `official_id_confirmed` | `exact_match_rename_2024_2ed` (RENAME 2024 2ª ed.) | **235** | `HIGH` (`F-05`: RENAME 2026 já vigente) |
| `official_anvisa_name` | `official_id_confirmed` | `anvisa_reg9_confirmed_without_independent_dcb_file` (ANVISA `01/01/2027` + CMED `09/10/2026`) | **1.982** | `PASS` (não promovido indevidamente a DCB) |
| `conflicting` | `conflicting` | `anvisa_cmed_substance_mismatch` | **40** | `PASS` (bloqueados no catálogo público via RLS) |
| **Total** | | | **2.257** | |

### 1.2 Consistência de Chave ANVISA 9 Dígitos, Sais e Duplicidades Semânticas
- **Formato da chave ANVISA (`anvisa_registration_9`):** `26.634 / 26.634` apresentações possuem `anvisa_registration_9` preenchida e aderente a `^[0-9]{9}$` (`0` inválidas) e `26.634 / 26.634` possuem `anvisa_registration_13`. (`PASS`)
- **Associações duplicadas por ordem dos componentes (`F-12` — `MEDIUM`):** detectados **6 pares exatos** de associações idênticas cadastradas como ingredientes distintos apenas pela ordem dos termos na CMED:
  1. `Acido Acetilsalicilico + Acido Citrico + Bicarbonato de Sódio + Carbonato de Sódio` (`4` prods) vs. `Ácido Cítrico + Bicarbonato de Sódio + Ácido Acetilsalicílico + Carbonato de Sódio` (`2` prods).
  2. `Carbonato de Cálcio + Hidroxido de Magnesio + Hidroxido de Alumínio` (`2`) vs. `Hidróxido de Alumínio + Carbonato de Cálcio + Hidróxido de Magnésio` (`21`).
  3. `Cloreto de Magnésio Hexaidratado + Acetato de Sódio Triidratado + Gliconato de Sódio + Cloreto de Sódio + Cloreto de Potássio` (`1`) vs. ordem começando por `Cloreto de Sódio` (`5`).
  4. `Hidróxido de Alumínio + Hidróxido de Magnésio + Simeticona` (`8`) vs. `Hidróxido de Magnésio + Hidroxido de Alumínio + Simeticona` (`1`).
  5. Polivitamínico/mineral de 21 componentes (`1`) vs. ordem alternativa (`2`).
  6. Complexo B (`Nicotinamida + Mononitrato de Tiamina + ...`) (`1`) vs. ordem alternativa (`1`).
- **Variantes de sal/hidrato/forma química (`F-12` — `MEDIUM`):** detectados **77 grupos** onde base e sais distintos existem como registros independentes em `active_ingredients` (ex.: `Diclofenaco` [9], `Diclofenaco Potássico` [13], `Diclofenaco Sódico` [43]; `Midazolam` [16], `Cloridrato de Midazolam` [13], `Maleato de Midazolam` [5]; `Prednisolona` [64], `Fosfato Sódico de Prednisolona` [53], `Acetato de Prednisolona` [9]). Embora a separação por sal preserve fidelidade à DCB/bula (evitando falsa equivalência), **não há tabela/relação de agrupamento por molécula-base**, fragmentando busca e checagem de interações.
- **Registros ANVISA 9 dígitos ligados a múltiplos `active_ingredient_id` sem quarentena (`F-12`):** `30` registros de 9 dígitos associam-se a 2–10 ingredientes distintos (majoritariamente nutrição parenteral como `KABIVEN` `100419938` [10 variantes], `SMOFKABIVEN` `100410150` [4], `CONDROFLEX` `122140069` [6], `AGUA PARA INJEÇÃO` `117720024` [3], e `DIMORF` `102980097` [2]), indicando variação de formulação/descrição CMED dentro do mesmo processo de registro ANVISA.

---

## 2. Quarentena das 137 Apresentações Conflitantes (`public.anvisa_regulatory_products`)

- **Totais verificados:** `26.497` `none`, **`137` `quarantined`**, `0` `resolved_confirmed`, `0` `resolved_rejected`.
- **Integridade da trava:** `0` registros resolvidos sem evidência (`quarantine_resolved_by` e `quarantine_resolved_at` nulos em `137/137`); `0` registros em quarentena visíveis para `anon` ou `reader` (comprovado em consulta live RLS). (`PASS`)
- **Tipologia real dos 137 registros em quarentena (amostragem e classificação completa):**
  1. **Conflito regulatório real / dado anômalo na origem (`2` registros — registro `167250010`):**
     - `1672500100013` e `1672500100021` — Nome comercial **`PRODUTO TESTE 21.08`**: CMED informa **`CAPTOPRIL`**, enquanto ANVISA Dados Abertos informa **`paracetamol`**. Trata-se de conflito grave genuíno na base regulatória oficial — a quarentena evitou um erro clínico severo de associação de fármacos distintos. (`PASS` — proteção efetiva)
  2. **Divergências de sal, sinônimo DCB/antigo ou forma farmacêutica (prováveis falsos positivos que exigem curadoria farmacêutica humana — ~`53`+ registros):**
     - **Doxiciclina (`7` apresentações em `4` registros):** `102350462` (`CLORIDRATO DE DOXICICLINA`), `141070037` (`DOXICLIN`, 3 apresentações), `141070098` (`HICLATO DE DOXICICLINA`, 2 apresentações) e `167730334` (`CLORIDRATO DE DOXICICLINA`): CMED registra `"CLORIDRATO DE DOXICICLINA"` enquanto ANVISA Dados Abertos registra `"hiclato de doxiciclina"` (hiclato é o hemi-etanolato hemi-hidrato do cloridrato de doxiciclina).
     - **Sulfametoxazol / Trimetoprima (`1` apresentação):** `103700638` (`1037006380012` — `BACTERACIN`): CMED informa `"SULFATO DE TRIMETOPRIMA;SULFAMETOXAZOL"` enquanto ANVISA Dados Abertos informa trimetoprima/sulfametoxazol sem o sal `"sulfato"` na mesma grafia.
     - **Outros sinônimos conhecidos:** `109740193` (`TAPAZOL`: CMED `"METIMAZOL"` vs. ANVISA `"tiamazol"`), `102350420`/`115600098` (`REPOFLOR`/`FLORENT`: `"LEVEDURA"` vs. `"saccharomyces boulardii"`), `104730031`/`120090036` (`ESPINHEIRA SANTA`: `"MAYTENUS ILICIFOLIA"` vs. `"monteverdia ilicifolia"`), `102351042`/`102351209` (`ORLISTATE`/`SILUESTAT`: `"ORLIPASTAT"` [erro tipográfico na CMED] vs. `"orlistate"`), `104971289`/`104971445` (`LACRIFILM`/`LIRIS`: `"CARBOXIMETILCELULOSE SÓDICA"` vs. `"carmelose sódica"`), `105040001` (`AURIS-SEDINA`: CMED `"BENZENO;MENTOL"` vs. ANVISA `"fenol, mentol"` — erro grave de nomenclatura na CMED!), `104971302` (`TOPCOID`: CMED `"PROPILPARABENO"` [excipiente!] vs. ANVISA `"polissulfato de mucopolissacarídeo"` — conflito real!).
- **Conclusão sobre quarentena:** nenhum conflito foi resolvido automaticamente; a quarentena está funcionando como barreira crítica de segurança, porém exige resolução humana caso a caso (jamais aprovação em lote, pois mistura erros graves da CMED como `CAPTOPRIL/paracetamol`, `PROPILPARABENO` e `BENZENO` com sinônimos legítimos como `tiamazol/metimazol`).

---

## 3. Ingestão Nacional e Idempotência (`pharmacology_ingestion_runs` + código)

- **Histórico verificado (`6` execuções registradas):**
  - Runs 1–4 (`anvisa_cmed_official` e `ms_rename_2024_2ed` em `2027-01-01T19:04–19:05`): ingestão inicial piloto (`899` produtos, `587` RENAME com `41` rejeitadas).
  - Run 5 (`cmed_anvisa_national_full` em `20:11:29`): `26.638` lidas, `26.634` normalizadas (`4` rejeitadas), `26.497` confirmadas, `137` conflitantes (`inserted: 25.735, unchanged: 899, newlyQuarantined: 130`).
  - Run 6 (`cmed_anvisa_national_full` em `20:11:58`): idempotência imediata comprovada (`inserted: 0, updated: 0, unchanged: 26.634, newlyQuarantined: 0`).
- **Defeitos críticos e altos detectados no código de ingestão:**
  1. **`F-02` (`CRITICAL`):** `scripts/pharmacology/ingest-national-br.ts:370` sobrescreve `match_confidence = excluded.match_confidence` no `ON CONFLICT DO UPDATE` mesmo quando `quarantine_status` está em `'resolved_confirmed'` — como RLS e serviços exigem `match_confidence IN ('official_id_confirmed', 'strong_documentary_match')`, uma reingestão **volta a esconder apresentações já aprovadas por revisão humana**. Além disso, linhas `229–248` sobrescrevem `dcb_name`/`dcb_code`/`identity_classification` em `active_ingredients`, apagando `official_dcb_confirmed` se executado sem `--dcb-csv`.
  2. **`F-04` (`HIGH`):** `src/services/pharmacology/ingestion-engine.ts:821-826` usa `firstSubToken = normalizedSubstance.split(/\s+|\+/)[0]` e `!regPaNorm` em `hasTokenAgreement`, permitindo falso positivo de confirmação entre fármacos distintos iniciados pelo mesmo sal (`"cloridrato"`, `"maleato"`, `"sulfato"`) ou quando `PRINCIPIO_ATIVO` vier vazio na ANVISA.
  3. **`F-08` (`HIGH`):** `active_ingredients.name_history` e `anvisa_regulatory_products.regulatory_history` nunca são populados nas atualizações (`ingest-national-br.ts:165-172, 259-379`).
  4. **`F-16` (`MEDIUM`):** `scripts/pharmacology/ingest-official-br.ts:351-399` não preenche `quarantine_status`/`quarantine_reason` em conflitos; scripts de ingestão não possuem trava explícita `dbName === 'clinbase_dev'`.

---

## 4. RENAME e CMED (Confronto Oficial em `01/01/2027`)

- **RENAME (`F-05` — `HIGH`):** as `587` entradas em `public.rename_entries` referem-se à **RENAME 2024 (2ª edição, 2025, Portaria GM/MS nº 6.324/2024)**. Consulta oficial na data da auditoria confirmou que o Ministério da Saúde publicou a **Portaria GM/MS nº 12.741, de 14 de dezembro de 2026 (DOU de 16/12/2026)** instituindo a **RENAME 2026**. Logo, a base RENAME da CLINBASE já está uma edição atrás da referência federal vigente.
- **Lacunas e erro de componente em `rename_entries` (`F-06` — `HIGH`):**
  - `dapagliflozina` (`10 mg`, CEAF Grupo 2 na RENAME 2024) retorna **`0` linhas** em `rename_entries` (embora citada na monografia e em `medication_sus_status`!).
  - `cloridrato de hidralazina 20 mg/mL solução injetável` (uso hospitalar/obstétrico) também retorna **`0` linhas** em `rename_entries`.
  - `furosemida 10 mg/mL solução injetável` está classificada em `cbaf_atencao_basica` em vez de uso hospitalar/urgência.
- **CMED (`F-05` — `HIGH` / `F-19` — `LOW`):**
  - `26.634 / 26.634` apresentações possuem `cmed_competence = '09/10/2026'` (`26.631` com PF, `22.670` com PMC, `26.631` com PMVG). Como a ANVISA/CMED publica listas **mensalmente** (incluindo nov/dez 2026), os tetos regulatórios estão defasados em ~2–3 meses.
  - Significado de PF, PMC e PMVG está corretamente explicado como **tetos regulatórios** (nunca preço praticado em farmácia nem garantia de estoque SUS/comercial), porém `cmedCompetence` não é exibida diretamente na tabela de preços de `/medicamentos/[slug]`.

---

## 5. Auditoria das 10 Monografias Aprofundadas da ICFEr e 19 Esquemas Posológicos

### 5.1 Estado Editorial Verificado (`PASS`)
- `21/21` linhas de `public.medications` (as 10 aprofundadas da ICFEr + 11 stubs de outros módulos) estão em `editorial_status = 'draft'`, `monograph_workflow_stage = 'draft'`, `current_version = 0`, `published_version_id = null`.
- `19/19` linhas de `public.medication_dosages` estão em `clinical_review_status = 'draft_extracted'`.

### 5.2 Matriz das 10 Monografias Aprofundadas

| # | Monografia | Conteúdo Clínico (Classe, Mecanismo, CI, Ajustes, Gestação, Monitoramento) | `dcb_name` / `visibility` | Achados Específicos |
| --- | --- | --- | --- | --- |
| 1 | **Carvedilol** | Adequado (β1/β2 + α1; com alimentos; CI asma/BAV/Child C; ESC/SBC/PCDT) | `Carvedilol` / `authenticated_only` | `pharmacokinetics = null` (`F-20`); `dcb_name` preenchido sem arquivo DCB (`F-13`) |
| 2 | **Maleato de Enalapril** | Adequado (pró-fármaco; washout 36h ARNI; CI gestação/angioedema; Cr/K+ 1–2 sem) | `Maleato de Enalapril` / `authenticated_only` | `pharmacokinetics = null`; `dcb_name` sem arquivo DCB (`F-13`) |
| 3 | **Sacubitril Valsartana Sódica Hidratada** | Adequado (washout 36h IECA; sem washout após BRA; usar NT-proBNP; CI Child C; critérios CEAF) | `Sacubitril...` / `authenticated_only` | `pharmacokinetics = null`; `dcb_name` sem arquivo DCB (`F-13`) |
| 4 | **Losartana Potássica** | Adequado (alternativa a IECA; dose-alvo HEAAL 150 mg/dia; CI gestação/duplo SRAA) | `null` / **`public_selected`** | Inconsistência de `visibility` (`public_selected`) e `dcb_name = null` (`F-13`) |
| 5 | **Espironolactona** | Adequado (ARM; evitar início se TFGe < 30 ou K+ > 5,0; K+ em 1 e 4 sem; ginecomastia) | `Espironolactona` / `authenticated_only` | `pharmacokinetics = null`; `dcb_name` sem arquivo DCB (`F-13`) |
| 6 | **Dapagliflozina** | Adequado (iSGLT2; dose fixa 10 mg; TFGe ≥ 25; sick-day rules; CAD euglicêmica; CEAF) | `Dapagliflozina` / `authenticated_only` | `dcb_name` preenchido apesar de ingrediente ser apenas `official_anvisa_name` (`F-13`) |
| 7 | **Empagliflozina** | Adequado (iSGLT2; dose fixa 10 mg IC; TFGe ≥ 20; divergência de incorporação no SUS) | `Empagliflozina` / `authenticated_only` | `dcb_name` preenchido apesar de `official_anvisa_name` (`F-13`) |
| 8 | **Furosemida** | Adequado (diurético de alça sintomático; não reduz mortalidade isolada; IV 1–2× dose VO na IC aguda) | `Furosemida` / `authenticated_only` | `pharmacokinetics = null`; divergência de componente da ampola em `rename_entries` (`F-06`) |
| 9 | **Hemifumarato de Bisoprolol** | Adequado (β1-seletivo; CIBIS-II; preferido em DPOC; máx. 10 mg em ClCr < 20 / hepatopatia grave) | `Hemifumarato...` / `authenticated_only` | `dcb_name` preenchido apesar de `official_anvisa_name` (`F-13`) |
| 10 | **Cloridrato de Hidralazina** | Adequado (sempre associada a dinitrato de isossorbida na ICFEr; lúpus > 200 mg/dia; opção gestacional) | `null` / **`public_selected`** | Inconsistência de `visibility` (`public_selected`) e `dcb_name = null` (`F-13`) |

### 5.3 Auditoria dos 19 Esquemas Posológicos (`medication_dosages`)
- **Esquemas de ICFEr (`12` esquemas — doses e populações coerentes com ESC 2021 Table 8/9 & ESC 2023):**
  - Carvedilol (`3,125 mg 12/12h` → alvo `25 mg 12/12h`, `50 mg 12/12h` se `> 85 kg`), Enalapril (`2,5 mg 12/12h` → `10–20 mg 12/12h`), Sacubitril/Valsartana padrão (`49/51` → `97/103 mg 12/12h`) e reduzido (`24/26 mg 12/12h` em `population = 'special'`), Losartana (`50` → `150 mg 1x/dia`), Espironolactona (`12,5–25` → `25–50 mg 1x/dia`), Dapagliflozina (`10 mg 1x/dia`), Empagliflozina (`10 mg 1x/dia`), Furosemida VO (`20–40` inicial, `40–240 mg/dia` manutenção) e IV hospitalar (`20–40 mg` ou `1–2×` dose VO, `therapeutic_goal = 'rescue'`), Bisoprolol (`1,25` → `10 mg 1x/dia`), Hidralazina ICFEr (`25` ou `37,5` → `75 mg 8/8h` + nitrato, com nota correta de adaptação às concentrações brasileiras de 25/50 mg). **Sem mistura indevida de populações ou indicações.**
- **Defeito de rastreabilidade de fontes nos `7` esquemas não-ICFEr (`F-07` — `HIGH`):**
  1. `dosage:carvedilol:has:adult` (HAS) → `source_id` aponta para **SBC Diretriz de Insuficiência Cardíaca 2021** (documento errado para HAS).
  2. `dosage:dapagliflozina:dm2-drc:adult` (DM2 e DRC) → `source_id` aponta para **PCDT de ICFEr 2024** (em vez de PCDT DM2 2026 / PCDT DRC / ADA 2027).
  3. `dosage:bisoprolol:fa-controle-fc:adult` (Fibrilação Atrial) → `source_id` aponta para **ESC 2021 Heart Failure** com texto `"ESC Guidelines on AF / Heart Failure"`.
  4. `dosage:hidralazina:obstetricia-vo:pregnant` (Gestação) → `source_id` aponta para **RENAME 2024** (lista de medicamentos, não manual obstétrico).
  5. `dosage:espironolactona:has-resistente:adult` (HAS resistente) → `source_id` aponta para **RENAME 2024** (em vez de Diretriz Brasileira de HAS).
  6. `dosage:losartana:has:adult` (HAS) → `source_id` aponta para **RENAME 2024**.
  7. `dosage:enalapril:has:adult` (HAS) → `source_id` aponta para **RENAME 2024**.

---

## 6. Auditoria das 12 Interações Medicamentosas (`medication_interactions`)

Todas as `12` linhas estão em `editorial_status = 'draft'` (`0` visíveis para `anon`/`reader` hoje).

| Par / Grupo | Registros | Gravidade | Avaliação Técnica & Achados |
| --- | :---: | --- | --- |
| **IECA (Enalapril) + ARNI (Sacubitril/Valsartana)** | 2 (bidirecional) | `contraindicated` | Mecanismo (acúmulo sinérgico de bradicinina → angioedema) e **washout obrigatório de 36 horas** corretos e alinhados a ESC 2021 / SBC / bula. **Porém (`F-17`):** vinculado apenas a `Maleato de Enalapril` (não cobre captopril, ramipril, lisinopril, perindopril) e sujeito ao bug `split(" ")[0]` em `/prescricoes` (`F-14`). |
| **IECA (Enalapril) + BRA (Losartana)** | 1 | `contraindicated` | Correto (ONTARGET: hipercalemia, hipotensão e IRA sem benefício); apenas unidirecional (Enalapril → Losartana). |
| **IECA / ARNI / BRA + Espironolactona** | 3 | `major` | Correto (associação terapêutica padrão na ICFEr com monitoramento obrigatório de K+ e creatinina em 1 e 4 semanas; alerta de TFGe < 45 e idosos). |
| **Carvedilol / Bisoprolol + Verapamil / Diltiazem** | 2 | `major` | Correto (bradicardia grave, BAV, inotropismo negativo; ESC 2021 Table 10 — contraindicados na ICFEr). `active_ingredient_b_id = null` (`F-17`), impedindo detecção automática por ID. |
| **Furosemida + Digoxina** | 1 | `major` | Correto (hipocalemia/hipomagnesemia potencializam toxicidade digitálica; meta K+ ≥ 4,0 mEq/L). `active_ingredient_b_id = null` (`F-17`). |
| **Enalapril + AINEs** | 1 | `major` | Correto (`triple whammy` / queda de TFG / retenção / descompensação de IC; ESC 2021 Table 10). `active_ingredient_b_id = null` (`F-17`) e ausente para losartana/ARNI. |
| **Dapagliflozina / Empagliflozina + Furosemida** | 2 | `moderate` | Correto (natriurese/diurese aditivas; hipovolemia em euvolêmicos e idosos ≥ 75 anos; reavaliar dose do diurético). |

---

## 7. Auditoria dos 10 Registros de Acesso ao SUS (`medication_sus_status`)

Todos os `10` registros estão em `verification_status = 'pending_verification'` (`0` expostos para `anon`/`reader` hoje; ver risco pós-publicação `F-03`).

| Medicamento | Componente Registrado | PCDT / Docs | Alinhamento com Fontes Oficiais (MS/CONITEC) |
| --- | --- | --- | --- |
| **Carvedilol** | `cbaf_atencao_basica` | Receita simples + CNS | Coerente com RENAME 2024 (3,125 / 6,25 / 12,5 / 25 mg); atualizar conferência frente à RENAME 2026 (`F-05`). |
| **Maleato de Enalapril** | `cbaf_atencao_basica` | Receita simples + CNS/CPF (UBS + Farmácia Popular) | Coerente com RENAME 2024 (5 / 10 / 20 mg) e Farmácia Popular HAS; conferir RENAME 2026 (`F-05`). |
| **Losartana Potássica** | `cbaf_atencao_basica` | Receita simples + CNS/CPF (UBS + Farmácia Popular) | Coerente com RENAME 2024 (50 mg); conferir RENAME 2026 (`F-05`). |
| **Espironolactona** | `cbaf_atencao_basica` | Receita simples + CNS | Coerente com RENAME 2024 (25 / 100 mg); conferir RENAME 2026 (`F-05`). |
| **Furosemida** | `cbaf_atencao_basica` | Receita simples (40 mg UBS) + nota hospitalar (10 mg/mL) | Texto coerente, mas contradiz `rename_entries` que marcou a ampola como CBAF (`F-06`); conferir RENAME 2026. |
| **Cloridrato de Hidralazina** | `cbaf_atencao_basica` | Receita simples (25/50 mg UBS) + nota hospitalar (20 mg/mL) | Texto coerente, porém ampola 20 mg/mL ausente de `rename_entries` (`F-06`); conferir RENAME 2026. |
| **Sacubitril / Valsartana** | `ceaf_especializado` | LME + receita + TER + eco + Cr/K+ (PCDT ICFEr Portaria Conjunta SAES/SECTICS nº 10/2024) | Coerente com PCDT ICFEr 2024 (Grupo 1B / CEAF; 50, 100, 200 mg); recomenda-se explicitar critérios restritivos do PCDT (ex.: faixa etária ≤ 74 anos e NYHA II–IV/refratariedade conforme conferência do PDF integral `UV-01`). |
| **Dapagliflozina** | `ceaf_especializado` | LME + receita + TER + exames (PCDT ICFEr 2024 / DM2 2026 / DRC) | Coerente com CEAF Grupo 2 (10 mg) e Farmácia Popular DM2; **inconsistência interna:** ausente de `rename_entries` (`F-06`). |
| **Empagliflozina** | `not_incorporated_sus` | Receita simples (rede privada) | Coerente com ausência no PCDT ICFEr e RENAME 2024 (alternativa SUS: dapagliflozina); confirmar se houve inclusão na RENAME 2026 (`UV-02`). |
| **Hemifumarato de Bisoprolol** | `not_incorporated_sus` | Receita simples (rede privada / conferir REMUME) | Coerente com ausência na RENAME 2024 federal (alternativas CBAF: carvedilol e succinato de metoprolol); confirmar frente à RENAME 2026 (`UV-02`). |

Todos os 10 registros trazem aviso explícito de que incorporação na RENAME/PCDT **não equivale a disponibilidade imediata no estoque municipal/estadual (REMUME/RESME)** e não inventam disponibilidade local. (`PASS`)
