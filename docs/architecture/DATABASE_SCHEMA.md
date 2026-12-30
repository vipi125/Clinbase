# Modelo Inicial de Banco de Dados — CLINBASE

**Versão:** 1.2.1 (Revisão de Escopo — Regras de Receituário e Módulo 08)  
**SGBD Confirmado:** PostgreSQL 15+ (via Supabase + Supavisor Transaction Pooler)  
**Extensões PostgreSQL necessárias:** `pgcrypto`, `unaccent`, `pg_trgm` (e `pgvector` prevista para Fase 4)

---

## 1. Filosofia de Modelagem (v1.2)

O banco de dados do CLINBASE combina **normalização clínica rigorosa** com **publicação por snapshot imutável**:
1. **Tabelas normalizadas como fonte estruturada de autoria e integridade:** Mantêm relacionamentos exatos entre especialidades, doenças, seções, protocolos, medicamentos, apresentações, posologias, prescrições, SUS, preços e fontes.
2. **Snapshots JSON imutáveis (`published_snapshot`) em `content_versions`:** No momento da publicação, o estado coerente e completo (seções, linhas terapêuticas, posologias, prescrições/itens e referências resolvidas) é congelado em `published_snapshot` e apontado por `published_version_id`. Leitores consomem a versão publicada intacta enquanto editores trabalham livremente em rascunhos ou restaurações.
3. **Acesso híbrido nativo:** Coluna `visibility` (`public_selected` vs. `authenticated_only`) em todas as entidades publicáveis e no índice de busca.
4. **Defesa em profundidade:** Políticas **RLS** em todas as tabelas do schema `public`, somadas à validação obrigatória de `ActorContext` na camada de serviços Next.js/Drizzle.

---

## 2. Diagrama Entidade-Relacionamento (Visão Macro v1.2)

```mermaid
erDiagram
    SPECIALTIES ||--o{ DISEASES : "contem"
    DISEASES ||--o{ DISEASES : "subtopico_de (sem ciclos)"
    DISEASES ||--o{ DISEASE_SECTIONS : "possui_blocos"
    DISEASES ||--o{ THERAPEUTIC_LINES : "define_protocolos"
    DISEASES ||--o{ PRESCRIPTION_TEMPLATES : "possui_prescricoes"
    THERAPEUTIC_LINES ||--o{ PRESCRIPTION_TEMPLATES : "vinculo_opcional"

    MEDICATIONS ||--o{ MEDICATION_PRESENTATIONS : "possui_apresentacoes"
    MEDICATIONS ||--o{ MEDICATION_DOSAGES : "possui_posologias"
    MEDICATION_PRESENTATIONS ||--o{ MEDICATION_DOSAGES : "apresentacao_opcional"
    DISEASES ||--o{ MEDICATION_DOSAGES : "doenca_opcional"
    MEDICATIONS ||--o{ MEDICATION_SUS_STATUS : "enquadramento_sus"
    MEDICATIONS ||--o{ MEDICATION_DISPENSING_RULES : "requisitos_prescricao_dispensacao"
    MEDICATIONS ||--o{ MEDICATION_INTERACTIONS : "interage_com"
    MEDICATION_PRESENTATIONS ||--o{ MEDICATION_PRICE_QUOTES : "faixas_de_preco"
    MEDICAL_DOCUMENT_GUIDES ||--o{ MEDICAL_DOCUMENT_FIELDS : "campos_explicados"
    MEDICAL_DOCUMENT_GUIDES ||--o{ MEDICATION_DISPENSING_RULES : "modelo_oficial_opcional"

    PRESCRIPTION_TEMPLATES ||--o{ PRESCRIPTION_ITEMS : "contem_itens"
    MEDICATIONS ||--o{ PRESCRIPTION_ITEMS : "referenciado_em"
    MEDICATION_PRESENTATIONS ||--o{ PRESCRIPTION_ITEMS : "apresentacao_opcional"
    THERAPEUTIC_LINES ||--o{ THERAPEUTIC_LINE_MEDICATIONS : "utiliza"
    MEDICATIONS ||--o{ THERAPEUTIC_LINE_MEDICATIONS : "compoe_linha"

    SOURCES ||--o{ CONTENT_SOURCES : "fundamenta"
    CONTENT_VERSIONS ||--o{ CONTENT_VERSIONS : "restored_from_version_id"
    PROFILES ||--o{ USER_FAVORITES : "salva"
    PROFILES ||--o{ USER_HISTORY : "consulta"
    PROFILES ||--o{ CONTENT_VERSIONS : "autora_e_revisa"
    PROFILES ||--o{ AUDIT_LOGS : "executa"
```

---

## 3. Detalhamento das Tabelas por Módulo

### 3.1 Usuários, Perfis e Permissões (Auth + RBAC + Autodeclaração)

#### `profiles`
Estende `auth.users` do Supabase com autodeclaração profissional, localização regional e preferência de tema `[Fundador]`.
- `id` (`uuid`, PK, FK → `auth.users.id`)
- `full_name` (`text`, not null)
- `role` (`enum`: `reader`, `editor`, `clinical_reviewer`, `admin`, default `reader`) — **protegida por trigger + RLS contra auto-alteração pelo usuário**
- `professional_category` (`enum`: `student`, `intern`, `resident`, `physician`, nullable) — **autodeclarada pelo usuário; nunca exibida ou tratada como verificação profissional**
- `specialty_interest` (`text`, nullable)
- `state_uf` (`char(2)`, nullable — ex.: `SP`, `MG`, `RJ`)
- `city_name` (`text`, nullable)
- `ibge_city_code` (`varchar(7)`, nullable — padrão oficial IBGE para futuras integrações)
- `theme_preference` (`enum`: `system`, `light`, `dark`, default `system`)
- `accepted_terms_at` (`timestamptz`, nullable)
- `created_at`, `updated_at` (`timestamptz`)

---

### 3.2 Módulo 01 — Biblioteca Clínica

#### `specialties`
Permite adicionar novas especialidades dinamicamente sem alteração de código `[Fundador]`.
- `id` (`uuid`, PK)
- `slug` (`text`, unique, not null)
- `name` (`text`, not null — ex.: "Cardiologia")
- `description` (`text`, nullable)
- `icon_name` (`text`, nullable)
- `sort_order` (`integer`, default 0)
- `is_active` (`boolean`, default true)
- `created_at`, `updated_at` (`timestamptz`)

#### `diseases`
Representa doenças, síndromes, condições clínicas, procedimentos ou capítulos — suportando **árvore hierárquica multi-nível** sem ciclos.
- `id` (`uuid`, PK)
- `specialty_id` (`uuid`, FK → `specialties.id`, not null)
- `parent_id` (`uuid`, FK → `diseases.id`, nullable) — **`CHECK (parent_id IS NULL OR parent_id <> id)`** + validação anti-ciclo e limite de profundidade (4 níveis) no serviço editorial
- `slug` (`text`, unique, not null)
- `name` (`text`, not null)
- `icd10_codes` (`text[]`, default `{}`)
- `synonyms` (`text[]`, default `{}` — sinônimos técnicos e siglas como `IC`, `ICC`, `IRA`)
- `popular_terms` (`text[]`, default `{}` — termos populares/comuns para busca)
- `summary` (`text`, not null)
- `sort_order` (`integer`, default 0)
- `visibility` (`enum`: `public_selected`, `authenticated_only`, default `authenticated_only`)
- `editorial_status` (`enum`: `draft`, `in_review`, `published`, `archived`, default `draft`)
- `current_version` (`integer`, default 0 — `0` enquanto nunca publicado; `≥ 1` após primeira publicação)
- `published_version_id` (`uuid`, FK → `content_versions.id`, nullable — aponta para o snapshot imutável servido aos leitores)
- `has_unpublished_changes` (`boolean`, default false)
- `last_reviewed_at` (`timestamptz`, nullable)
- `last_reviewed_by` (`uuid`, FK → `profiles.id`, nullable)
- `is_demo_placeholder` (`boolean`, default false — bloqueado em produção)
- `created_at`, `updated_at` (`timestamptz`)

#### `disease_sections`
Blocos independentes e copiáveis dentro de uma doença `[Fundador]`.
- `id` (`uuid`, PK)
- `disease_id` (`uuid`, FK → `diseases.id`, on delete cascade)
- `section_type` (`enum`: `definition`, `pathophysiology`, `classification`, `clinical_presentation`, `diagnosis`, `complementary_exams`, `differential_diagnosis`, `risk_stratification`, `non_pharmacological_treatment`, `pharmacological_treatment`, `outpatient_management`, `inpatient_management`, `decompensation`, `refractory_cases`, `contraindications_precautions`, `admission_criteria`, `referral_criteria`, `flowchart`, `custom`)
- `title` (`text`, not null)
- `content_md` (`text`, not null — Markdown estruturado e sanitizado)
- `copyable_text` (`text`, nullable — versão limpa opcional otimizada para o botão "Copiar")
- `sort_order` (`integer`, not null)
- `created_at`, `updated_at` (`timestamptz`)

---

### 3.3 Módulo 02 — Farmacologia

#### `medications`
Ficha farmacológica completa, independente da doença `[Fundador]`.
- `id` (`uuid`, PK)
- `slug` (`text`, unique, not null)
- `generic_name` (`text`, not null — princípio ativo)
- `dcb_name` (`text`, nullable — Denominação Comum Brasileira)
- `dcb_code` (`text`, nullable)
- `brand_names` (`text[]`, default `{}` — nomes comerciais no Brasil, estruturalmente separados do princípio ativo)
- `synonyms` (`text[]`, default `{}`)
- `popular_terms` (`text[]`, default `{}`)
- `pharmacological_class` (`text`, not null)
- `mechanism_of_action` (`text`, nullable)
- `pharmacokinetics` (`text`, nullable)
- `indications` (`text`, nullable)
- `renal_adjustment` (`text`, nullable)
- `hepatic_adjustment` (`text`, nullable)
- `contraindications` (`text`, nullable)
- `adverse_reactions` (`text`, nullable)
- `pregnancy_lactation` (`text`, nullable)
- `special_precautions` (`text`, nullable)
- `monitoring` (`text`, nullable)
- `visibility` (`enum`: `public_selected`, `authenticated_only`, default `authenticated_only`)
- `editorial_status` (`enum`: `draft`, `in_review`, `published`, `archived`, default `draft`)
- `current_version` (`integer`, default 0)
- `published_version_id` (`uuid`, FK → `content_versions.id`, nullable)
- `has_unpublished_changes` (`boolean`, default false)
- `last_reviewed_at` (`timestamptz`, nullable)
- `last_reviewed_by` (`uuid`, FK → `profiles.id`, nullable)
- `is_demo_placeholder` (`boolean`, default false)
- `created_at`, `updated_at` (`timestamptz`)

#### `medication_presentations`
- `id` (`uuid`, PK)
- `medication_id` (`uuid`, FK → `medications.id`, on delete cascade)
- `pharmaceutical_form` (`text`, not null — ex.: "Comprimido", "Comprimido liberação prolongada", "Solução injetável")
- `concentration` (`text`, not null — ex.: "40 mg", "10 mg/mL")
- `route` (`text`, not null — ex.: "VO", "EV", "IM", "SC", "Inalatória")
- `package_description` (`text`, nullable)
- `unit_count` (`integer`, nullable — base para estimativa futura de custo por tratamento)
- `brand_or_generic_label` (`text`, nullable)
- `anvisa_registration` (`text`, nullable)

#### `medication_dosages`
Posologias estruturadas por população, indicação e (opcionalmente) apresentação/doença `[Fundador]`.
- `id` (`uuid`, PK)
- `medication_id` (`uuid`, FK → `medications.id`, on delete cascade)
- `presentation_id` (`uuid`, FK → `medication_presentations.id`, nullable — diferencia posologias dependentes de forma/concentração)
- `disease_id` (`uuid`, FK → `diseases.id`, nullable — vínculo opcional direto com a condição clínica)
- `population` (`enum`: `adult`, `pediatric`, `neonatal`, `elderly`, `pregnant`, `special`)
- `indication_context` (`text`, not null)
- `route` (`text`, not null)
- `dose_per_administration` (`text`, nullable)
- `daily_dose` (`text`, nullable)
- `weight_based_dose` (`text`, nullable — ex.: mg/kg/dose ou mg/kg/dia)
- `max_dose` (`text`, nullable)
- `dose_unit` (`text`, nullable — ex.: `mg`, `mcg`, `UI`, `mL`)
- `frequency` (`text`, nullable)
- `duration` (`text`, nullable)
- `notes` (`text`, nullable)

#### `medication_interactions`
- `id` (`uuid`, PK)
- `medication_a_id` (`uuid`, FK → `medications.id`, on delete cascade)
- `medication_b_id` (`uuid`, FK → `medications.id`, nullable)
- `interacting_substance_name` (`text`, not null)
- `severity` (`enum`: `contraindicated`, `major`, `moderate`, `minor`)
- `clinical_effect` (`text`, not null)
- `management` (`text`, nullable)

#### `medication_dispensing_rules` *(Requisitos de Prescrição e Dispensação — v1.2.1)* `[Fundador]`
Integrada à ficha farmacológica para detalhar exigências regulatórias reais de receituário e dispensação (nunca simplificando para apenas "1 ou 2 vias"):
- `id` (`uuid`, PK)
- `medication_id` (`uuid`, FK → `medications.id`, on delete cascade)
- `presentation_id` (`uuid`, FK → `medication_presentations.id`, nullable — permite regras distintas por concentração/via quando aplicável)
- `prescription_type` (`enum`: `simple`, `antimicrobial_two_copies`, `special_control_c1`, `notification_b`, `notification_b2`, `notification_a`, `special_retinoid_c2`, `thalidomide_c3`, `hospital_only`, `other_regulated`)
- `copies_count` (`integer`, not null — ex.: `1` ou `2`)
- `copy_retention_rule` (`text`, not null — ex.: "1ª via retida na farmácia; 2ª via destinada à orientação do paciente")
- `validity_days` (`integer`, nullable — validade oficial em dias)
- `validity_notes` (`text`, nullable)
- `max_quantity_rule` (`text`, nullable — limite de quantidade prescrita por receita)
- `requires_specific_notification` (`boolean`, default false)
- `specific_notification_type` (`text`, nullable — ex.: Notificação B, A, C2, etc.)
- `prolonged_treatment_rules` (`text`, nullable — regras para tratamento prolongado / renovação)
- `mandatory_prescriber_fields` (`text[]`, default `{}` — dados obrigatórios do prescritor)
- `mandatory_patient_fields` (`text[]`, default `{}` — dados obrigatórios do paciente)
- `document_guide_id` (`uuid`, FK → `medical_document_guides.id`, nullable — vínculo direto com o guia/modelo oficial vigente no Módulo 08)
- `official_template_version` (`text`, nullable — ex.: "ANVISA Modelos Físicos vigência 18/05/2026")
- `regulatory_effective_from` (`date`, nullable — data de entrada em vigor da norma/modelo)
- `regulatory_superseded_at` (`date`, nullable — impede exibição de modelo expirado como vigente)
- `verified_at` (`timestamptz`, not null — obrigatório para exibição)

---

### 3.4 Módulo 03 — Prescrição Médica

#### `prescription_templates`
Modelos estruturados de prescrição vinculados a uma condição, linha terapêutica (opcional) e contexto assistencial `[Fundador]`.
- `id` (`uuid`, PK)
- `disease_id` (`uuid`, FK → `diseases.id`, nullable)
- `therapeutic_line_id` (`uuid`, FK → `therapeutic_lines.id`, nullable — vincula prescrição à 1ª linha, 2ª linha, alergia, etc.)
- `slug` (`text`, unique, not null)
- `title` (`text`, not null)
- `care_setting` (`enum`: `outpatient`, `inpatient`, `emergency`, `icu`, `pediatric`, `specialty`)
- `applicable_population` (`text`, not null)
- `clinical_notes` (`text`, nullable)
- `general_orientations` (`text`, nullable)
- `visibility` (`enum`: `public_selected`, `authenticated_only`, default `authenticated_only`)
- `editorial_status` (`enum`: `draft`, `in_review`, `published`, `archived`, default `draft`)
- `current_version` (`integer`, default 0)
- `published_version_id` (`uuid`, FK → `content_versions.id`, nullable)
- `has_unpublished_changes` (`boolean`, default false)
- `last_reviewed_at` (`timestamptz`, nullable)
- `last_reviewed_by` (`uuid`, FK → `profiles.id`, nullable)
- `is_demo_placeholder` (`boolean`, default false)
- `created_at`, `updated_at` (`timestamptz`)

#### `prescription_items`
- `id` (`uuid`, PK)
- `prescription_template_id` (`uuid`, FK → `prescription_templates.id`, on delete cascade)
- `medication_id` (`uuid`, FK → `medications.id`, on delete restrict, nullable — `ON DELETE RESTRICT` protege prescrições contra exclusão acidental de medicamento)
- `presentation_id` (`uuid`, FK → `medication_presentations.id`, nullable)
- `display_name` (`text`, not null)
- `presentation_text` (`text`, not null)
- `concentration_text` (`text`, nullable)
- `dose_per_administration` (`text`, nullable)
- `daily_dose` (`text`, nullable)
- `weight_based_dose` (`text`, nullable)
- `max_dose` (`text`, nullable)
- `dose_unit` (`text`, nullable)
- `route` (`text`, not null)
- `frequency` (`text`, not null)
- `duration` (`text`, nullable)
- `quantity` (`text`, nullable)
- `instructions` (`text`, nullable)
- `is_optional` (`boolean`, default false)
- `sort_order` (`integer`, not null)

---

### 3.5 Módulo 04 — Protocolos e Diretrizes

#### `therapeutic_lines`
- `id` (`uuid`, PK)
- `disease_id` (`uuid`, FK → `diseases.id`, on delete cascade)
- `line_category` (`enum`: `first_line`, `second_line`, `alternative`, `allergy_option`, `treatment_failure`, `refractory`, `special_situation`)
- `care_setting` (`enum`: `outpatient`, `inpatient`, `emergency`, `icu`, `any`, default `any`)
- `title` (`text`, not null)
- `clinical_rationale` (`text`, not null)
- `contraindications_notes` (`text`, nullable)
- `sort_order` (`integer`, not null)

#### `therapeutic_line_medications`
- `therapeutic_line_id` (`uuid`, FK → `therapeutic_lines.id`, on delete cascade)
- `medication_id` (`uuid`, FK → `medications.id`, on delete restrict)
- `role_note` (`text`, nullable)
- PK composta: `(therapeutic_line_id, medication_id)`

---

### 3.6 Módulo 05 — SUS e Medicamentos Particulares (Exibição Apenas com Fonte Real)

#### `medication_sus_status`
- `id` (`uuid`, PK)
- `medication_id` (`uuid`, FK → `medications.id`, on delete cascade)
- `presentation_id` (`uuid`, FK → `medication_presentations.id`, nullable)
- `access_component` (`enum`: `cbaf_atencao_basica`, `cesaf_estrategico`, `ceaf_especializado`, `hospitalar_sus`, `not_incorporated_sus`, `commercial_only`)
- `requires_pcdt` (`boolean`, default false)
- `pcdt_reference_name` (`text`, nullable)
- `rename_edition` (`text`, nullable)
- `access_criteria` (`text`, nullable)
- `local_variation_warning` (`boolean`, default true)
- `verified_at` (`timestamptz`, not null — obrigatório para exibição pública)

---

### 3.7 Módulo 06 — Inteligência Econômica (Estrutura Preparada; Exibição Apenas com Dado Real)

#### `medication_price_quotes`
- `id` (`uuid`, PK)
- `presentation_id` (`uuid`, FK → `medication_presentations.id`, on delete cascade)
- `price_type` (`enum`: `cmed_pmc_ceiling`, `pharmacy_market_estimate`)
- `region_uf` (`char(2)`, nullable)
- `ibge_city_code` (`varchar(7)`, nullable)
- `icms_aliquota` (`numeric(4,2)`, nullable)
- `min_price_cents` (`integer`, nullable)
- `avg_price_cents` (`integer`, nullable)
- `max_price_cents` (`integer`, nullable)
- `data_source_name` (`text`, not null)
- `collected_at` (`timestamptz`, not null)
- `expires_at` (`timestamptz`, nullable)

---

### 3.8 Módulo 07 — Fontes, `published_snapshot`, Impacto Cruzado, Auditoria e Busca

#### `sources`
- `id` (`uuid`, PK)
- `institution` (`text`, not null)
- `title` (`text`, not null)
- `source_type` (`enum`: `clinical_guideline`, `pcdt`, `rename`, `anvisa_bula`, `cmed`, `scientific_article`, `textbook`, `government_protocol`)
- `publication_year` (`integer`, nullable)
- `version_label` (`text`, nullable)
- `url` (`text`, nullable)
- `license_or_copyright_note` (`text`, nullable)
- `accessed_at` (`date`, nullable)
- `created_at`, `updated_at` (`timestamptz`)

#### `content_sources`
- `id` (`uuid`, PK)
- `entity_type` (`enum`: `disease`, `disease_section`, `medication`, `medication_dispensing_rule`, `prescription_template`, `therapeutic_line`, `medication_sus_status`, `medical_document_guide`)
- `entity_id` (`uuid`, not null)
- `source_id` (`uuid`, FK → `sources.id`, on delete restrict)
- `citation_detail` (`text`, nullable)
- Constraint: `UNIQUE (entity_type, entity_id, source_id, citation_detail)` (usando `NULLS NOT DISTINCT` no PostgreSQL 15+) + limpeza transacional ao excluir entidades filhas.

#### `content_versions` (Snapshots Imutáveis e Rollback Seguro)
- `id` (`uuid`, PK)
- `entity_type` (`enum`: `disease`, `medication`, `prescription_template`, `medical_document_guide`)
- `entity_id` (`uuid`, not null)
- `version_number` (`integer`, not null)
- `snapshot_schema_version` (`integer`, not null, default 1 — permite evoluir a estrutura do JSON com retrocompatibilidade)
- `published_snapshot` (`jsonb`, not null — fotografia completa e resolvida no instante da publicação; **deve preservar explicitamente os IDs das versões específicas (`version_id` / `version_number`) e dados congelados de medicamentos, apresentações, posologias, prescrições/itens e referências utilizados naquele instante, garantindo que atualizações posteriores em um medicamento jamais alterem retroativamente o conteúdo publicado**)
- `change_summary` (`text`, not null)
- `restored_from_version_id` (`uuid`, FK → `content_versions.id`, nullable — identifica quando a versão nasceu da restauração formal de uma versão anterior)
- `authored_by` (`uuid`, FK → `profiles.id`, not null)
- `reviewed_by` (`uuid`, FK → `profiles.id`, not null)
- `published_at` (`timestamptz`, not null)
- **Proteção obrigatória de imutabilidade no banco (PostgreSQL):**
  - Constraint `UNIQUE (entity_type, entity_id, version_number)`.
  - **Trigger `BEFORE UPDATE OR DELETE ON content_versions`** lançando exceção no PostgreSQL (`RAISE EXCEPTION`) para impedir qualquer alteração ou exclusão indevida de registros publicados (incluindo `published_snapshot`), somada à revogação de privilégios `UPDATE`/`DELETE` nas roles de aplicação — não dependendo exclusivamente da lógica da aplicação.

#### `editorial_impact_alerts` (Rastreamento de Impacto Cruzado de Medicamentos)
Gerada automaticamente quando um medicamento publicado é atualizado e está referenciado em doenças ou prescrições publicadas, garantindo identificação rastreável de todos os itens dependentes pendentes de revisão editorial:
- `id` (`uuid`, PK)
- `source_medication_id` (`uuid`, FK → `medications.id`, not null)
- `source_medication_version_id` (`uuid`, FK → `content_versions.id`, not null)
- `target_entity_type` (`enum`: `disease`, `prescription_template`)
- `target_entity_id` (`uuid`, not null)
- `target_published_version_id` (`uuid`, FK → `content_versions.id`, nullable — identifica exatamente qual versão publicada do conteúdo dependente precisa ser revisada)
- `reason` (`text`, not null — resumo da alteração no medicamento)
- `status` (`enum`: `open`, `reviewed`, `dismissed`, default `open`)
- `resolved_by` (`uuid`, FK → `profiles.id`, nullable)
- `created_at`, `resolved_at` (`timestamptz`)
- Índice em `(status, target_entity_type, target_entity_id)` para exibição clara da fila de itens dependentes pendentes de revisão no `/admin`.

#### `audit_logs`
- `id` (`uuid`, PK)
- `actor_id` (`uuid`, FK → `profiles.id`, nullable)
- `action` (`text`, not null — ex.: `disease.publish`, `disease.restore_draft`, `medication.publish`, `profile.role_change`)
- `entity_type` (`text`, not null)
- `entity_id` (`uuid`, nullable)
- `metadata` (`jsonb`, default `{}`)
- `created_at` (`timestamptz`, default `now()`) — append-only.

#### `user_favorites` e `user_history`
- `user_favorites`: `(id, user_id, entity_type [disease|medication|prescription|medical_document], entity_id, created_at)` com `UNIQUE (user_id, entity_type, entity_id)`.
- `user_history`: `(id, user_id, entity_type [disease|medication|prescription|medical_document], entity_id, viewed_at)`.

---

### 3.9 Módulo 08 — Documentos e Formulários Médicos *(v1.2.1)* `[Fundador]`

> **Regra de privacidade (Zero PHI no servidor):** As tabelas abaixo armazenam **exclusivamente** guias educativos, estrutura de campos, modelos oficiais versionados e referências normativas. **Nenhum dado preenchido pelo profissional sobre pacientes no Modo de Preenchimento é enviado ou persistido no banco de dados** — o preenchimento ocorre 100% na memória local do navegador (client-side).

#### `medical_document_guides`
Entidade versionada (com `published_version_id` e `published_snapshot` imutável em `content_versions`) cobrindo as 4 grandes áreas do Módulo 08:
- `id` (`uuid`, PK)
- `slug` (`text`, unique, not null)
- `category` (`enum`: `prescriptions_recipes`, `certificates_declarations`, `medication_reports_lme_judicial`, `death_certificate`)
- `subcategory` (`text`, nullable — ex.: `ceaf_lme`, `judicial_report`, `cfm_2381_certificate`, `anvisa_controlled_recipe`, `do_ms`)
- `title` (`text`, not null)
- `summary` (`text`, not null)
- `purpose_md` (`text`, not null — para que serve / Modo de Aprendizagem)
- `when_to_use_md` (`text`, not null — quando utilizar)
- `who_can_issue_md` (`text`, not null — quem pode emitir / responsabilidade médica)
- `legal_requirements_md` (`text`, not null — requisitos legais e normativos vigentes)
- `common_errors_md` (`text`, nullable — erros frequentes e alertas críticos)
- `didactic_examples_md` (`text`, nullable — exemplos didáticos revisados, nunca sugerindo causas de morte sem fundamentação)
- `mandatory_safety_notice` (`text`, nullable — ex.: proibição de assinar DO em branco; separação LME vs. relatório judicial)
- `is_official_controlled_form` (`boolean`, default false — quando `true`, bloqueia geração de PDF "parecido" informal e orienta o uso do modelo oficial controlado)
- `official_template_url` (`text`, nullable — link oficial ANVISA / MS / CFM)
- `official_template_version` (`text`, nullable — ex.: "Resolução CFM nº 2.381/2024", "ANVISA vigência 18/05/2026")
- `regulatory_effective_from` (`date`, nullable)
- `regulatory_superseded_at` (`date`, nullable)
- `supports_client_side_fill_mode` (`boolean`, default true — habilita Modo de Preenchimento local no navegador)
- `visibility` (`enum`: `public_selected`, `authenticated_only`, default `authenticated_only`)
- `editorial_status` (`enum`: `draft`, `in_review`, `published`, `archived`, default `draft`)
- `current_version` (`integer`, default 0)
- `published_version_id` (`uuid`, FK → `content_versions.id`, nullable)
- `has_unpublished_changes` (`boolean`, default false)
- `last_reviewed_at` (`timestamptz`, nullable)
- `last_reviewed_by` (`uuid`, FK → `profiles.id`, nullable)
- `is_demo_placeholder` (`boolean`, default false)
- `created_at`, `updated_at` (`timestamptz`)

#### `medical_document_fields`
Definição estruturada campo a campo para o Modo de Aprendizagem e para o rascunho preenchível local (Modo de Preenchimento):
- `id` (`uuid`, PK)
- `document_guide_id` (`uuid`, FK → `medical_document_guides.id`, on delete cascade)
- `section_group` (`text`, not null — ex.: "Identificação", "Parte I — Causas da Morte", "Anamnese e Diagnóstico (LME)")
- `field_key` (`text`, not null)
- `label` (`text`, not null)
- `field_type` (`enum`: `text`, `textarea`, `date`, `select`, `checkbox`, `icd10_reference`, `info_only`)
- `is_required` (`boolean`, default false)
- `exclusive_physician_responsibility` (`boolean`, default false — destaca campos de responsabilidade exclusiva do médico, ex.: no LME e na DO)
- `guidance_text` (`text`, not null — explicação clara de como preencher o campo)
- `common_pitfall` (`text`, nullable — erro comum naquele campo específico)
- `placeholder_hint` (`text`, nullable)
- `sort_order` (`integer`, not null)

#### `search_documents` (Índice Unificado da Busca Médica Híbrida)
Atualizada explicitamente pelo serviço de publicação (com `immutable_unaccent`):
- `id` (`uuid`, PK)
- `entity_type` (`enum`: `disease`, `medication`, `prescription`, `protocol`, `medical_document`)
- `entity_id` (`uuid`, not null)
- `slug` (`text`, not null)
- `visibility` (`enum`: `public_selected`, `authenticated_only`, not null)
- `title` (`text`, not null)
- `subtitle` (`text`, nullable — especialidade, classe farmacológica ou contexto, essencial para desambiguar siglas)
- `active_ingredient_name` (`text`, nullable — preenchido para medicamentos/princípios ativos)
- `brand_names` (`text[]`, default `{}` — separado do princípio ativo para categorização e exibição clara)
- `exact_aliases` (`text[]`, default `{}` — siglas e abreviações normalizadas; **sem unicidade** para suportar siglas ambíguas como `ira`, `ic`)
- `popular_terms` (`text[]`, default `{}` — termos populares curados)
- `body_text` (`text`, not null)
- `search_vector_pt` (`tsvector` gerado com `immutable_unaccent` + dicionário `portuguese`, índice `GIN`)
- `search_vector_simple` (`tsvector` gerado com `immutable_unaccent` + dicionário `simple`, índice `GIN`)
- Índices adicionais: `GIN (exact_aliases)`, `GIN (brand_names)`, `GIN (popular_terms)`, `GIN (title gin_trgm_ops)` e `GIN (active_ingredient_name gin_trgm_ops)`.

---

## 4. Matriz de Políticas RLS (Supabase)

Todas as tabelas do schema `public` possuem `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`:

| Grupo de Tabelas | `anon` (Visitante Público) | `authenticated` (`reader`) | `editor` / `clinical_reviewer` / `admin` |
| --- | --- | --- | --- |
| **`specialties`** | `SELECT` onde `is_active = true` | `SELECT` onde `is_active = true` | Leitura total; escrita via serviço + `admin` |
| **`diseases`, `medications`, `prescription_templates`, `medical_document_guides`** | `SELECT` apenas onde `published_version_id IS NOT NULL AND visibility = 'public_selected' AND is_demo_placeholder = false` | `SELECT` onde `published_version_id IS NOT NULL AND is_demo_placeholder = false` | Acesso editorial controlado via `ActorContext` (somente `clinical_reviewer`/`admin` publicam) |
| **`content_versions`** | `SELECT` apenas versões ligadas a entidades publicadas `public_selected` | `SELECT` apenas versões de entidades publicadas | `INSERT` apenas na publicação revisada; `UPDATE`/`DELETE` bloqueados para todos |
| **`search_documents`** | `SELECT` apenas onde `visibility = 'public_selected'` | `SELECT` todos os publicados | Atualizado apenas via transação de publicação |
| **`profiles`** | Bloqueado (`DENY`) | `SELECT`/`UPDATE` apenas onde `auth.uid() = id`; **trigger bloqueia alteração da coluna `role`** | Apenas `admin` pode alterar `role` de terceiros via serviço auditado |
| **`user_favorites`, `user_history`** | Bloqueado (`DENY`) | `SELECT`/`INSERT`/`DELETE` apenas onde `auth.uid() = user_id` | Mesmo isolamento por titular |
| **`audit_logs`, `editorial_impact_alerts`** | Bloqueado (`DENY`) | Bloqueado (`DENY`) | Leitura restrita a papéis editoriais/`admin`; `audit_logs` é append-only |
