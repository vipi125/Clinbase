# Modelo Inicial de Banco de Dados — CLINBASE

**Versão:** 1.3 (Arquitetura de Referência — Neon PostgreSQL `aws-sa-east-1` + Hyperdrive + Better Auth)  
**SGBD Confirmado:** PostgreSQL 16+ (Neon — região de infraestrutura `aws-sa-east-1`, independente da localização dos usuários e das consultas de preços)  
**Conexão Runtime:** Cloudflare Hyperdrive (`caching.disabled = true`) usando role restrita `clinbase_app`  
**Conexão Migrações:** `DIRECT_DATABASE_URL` (endpoint não-poolado do Neon) usando role `clinbase_migrator`  
**Extensões PostgreSQL necessárias:** `pgcrypto`, `unaccent`, `pg_trgm` (e `pgvector` prevista para Fase 4)

---

## 1. Filosofia de Modelagem e Separação de Schemas (v1.3)

O banco de dados do CLINBASE organiza-se em **dois domínios com privilégios separados**:
1. **Domínio de Autenticação (`schema auth` — Better Auth):** tabelas gerenciadas exclusivamente pelo fluxo de autenticação (`auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications`), com privilégios granulares separados das tabelas clínicas e operações críticas executadas em transações próprias.
2. **Domínio Clínico e de Produto (`schema public` — 8 Módulos):** tabelas normalizadas de autoria clínica + snapshots JSONB imutáveis (`published_snapshot` em `content_versions`) + `FORCE ROW LEVEL SECURITY` guiado por `set_config('app.actor_id', ..., true)` e `set_config('app.actor_role', ..., true)` dentro de `withActorTransaction()`.

---

## 2. Diagrama Entidade-Relacionamento (Visão Macro v1.3)

```mermaid
erDiagram
    AUTH_USERS ||--o{ AUTH_SESSIONS : "sessoes_ativas"
    AUTH_USERS ||--o{ AUTH_ACCOUNTS : "credenciais"
    AUTH_USERS ||--|| PROFILES : "estende_perfil_clinbase"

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

## 3. Roles de Banco e Separação de Privilégios (Neon PostgreSQL)

| Role PostgreSQL | Onde é Usada | Privilégios | Restrições Explícitas |
| --- | --- | --- | --- |
| **`clinbase_migrator`** | Exclusivamente via `DIRECT_DATABASE_URL` no CLI local ou CI/CD de migrações | Owner das tabelas; executa DDL, extensões, triggers e políticas RLS | **Nunca** presente nas variáveis/segredos do Cloudflare Worker nem no Hyperdrive |
| **`clinbase_auth`** *(ou privilégio isolado sobre schema `auth`)* | Fluxos exclusivos do Better Auth (signUp, signIn, sessões, tokens de verificação) | CRUD apenas em `auth.auth_users`, `auth.auth_sessions`, `auth.auth_accounts`, `auth.auth_verifications` + `INSERT` inicial seguro de `profiles` com `role = 'reader'` durante `signUp` | Sem acesso de escrita em nenhuma tabela clínica (`diseases`, `medications`, `content_versions`, etc.) |
| **`clinbase_app`** | Binding principal do **Cloudflare Hyperdrive** (`caching.disabled = true`) | `NOSUPERUSER NOBYPASSRLS NOREPLICATION`; leitura/escrita controlada por `FORCE ROW LEVEL SECURITY` nas tabelas clínicas e de usuário | `REVOKE UPDATE, DELETE ON content_versions, audit_logs`; trigger impede alteração indevida de `profiles.role`; sem acesso direto a `auth.auth_accounts` (hashes de senha) nem `auth.auth_verifications` |

> **Limite documentado:** O RLS sob `clinbase_app` garante proteção contra falhas de filtro em consultas e acessos sem contexto válido (`default-deny`), mas **não substitui** a validação rigorosa do `ActorContext` no servidor nem protege contra comprometimento total do código do Worker ou de credenciais administrativas (`clinbase_migrator`).

---

## 4. Detalhamento das Tabelas por Módulo

### 4.1 Domínio de Autenticação (`schema auth` — Better Auth + Drizzle)

Mantido separado das tabelas clínicas, com transações próprias obrigatórias para `signUp` (criando `auth_users` + `auth_accounts` + `profiles` + `auth_sessions` atomicamente), rotação/revogação de sessões, troca/reset de senha (consumindo `auth_verifications` e revogando sessões anteriores) e exclusão de conta (LGPD):

- **`auth.auth_users`:** `id` (`text`/`uuid`, PK), `name`, `email` (unique), `email_verified` (`boolean`), `image` (nullable), `created_at`, `updated_at`.
- **`auth.auth_sessions`:** `id` (PK), `user_id` (FK → `auth.auth_users.id`, on delete cascade), `token` (unique), `expires_at`, `ip_address`, `user_agent`, `created_at`, `updated_at`.
- **`auth.auth_accounts`:** `id` (PK), `user_id` (FK → `auth.auth_users.id`, on delete cascade), `account_id`, `provider_id`, `password_hash` (nullable), `access_token`, `refresh_token`, `expires_at`, `created_at`, `updated_at`.
- **`auth.auth_verifications`:** `id` (PK), `identifier`, `value`, `expires_at`, `created_at`, `updated_at`.

### 4.2 Perfil do Usuário, Localização Padrão e Interesses (`public.profiles` + `public.profile_specialty_interests`)

#### `profiles` *(expandida na migração `0004` via estratégia Expand/Contract)*
Estende `auth.auth_users` com informações pessoais opcionais, localização geográfica padrão da conta (independente da região do banco e da localização temporária de pesquisa de preços), autodeclaração profissional não verificada e preferências `[Fundador]`.
- `id` (`text`, PK, FK → `auth.auth_users.id`, on delete cascade)
- `full_name` (`text`, not null), `display_name` (`text`, nullable), `country_code` (`char(2)`, not null, default `'BR'`, CHECK `^[A-Z]{2}$`), `preferred_language` (`varchar(16)`, not null, default `'pt-BR'`)
- `role` (`enum`: `reader`, `editor`, `clinical_reviewer`, `admin`, default `reader`) — **protegida por trigger `BEFORE UPDATE` + `FORCE RLS` contra auto-alteração**
- `professional_category` (`enum`: `student`, `intern`, `physician`, `resident`, `specialist_physician`, `other_health_professional`, `other`, nullable) — **autodeclarada; nunca exibida ou tratada como verificação profissional**
- `education_institution` (`text`, nullable), `course_name` (`text`, nullable), `education_stage` (`text`, nullable), `residency_institution` (`text`, nullable)
- `primary_specialty_id` (`uuid`, nullable, FK → `public.specialties.id`, `ON DELETE SET NULL`)
- `crm_uf` (`char(2)`, nullable, CHECK `^[A-Z]{2}$`), `crm_number` (`varchar(20)`, nullable — opcional, permitido apenas para categorias médicas, nunca exigido de estudantes/não médicos)
- `specialty_interest` (`text`, nullable — campo legado preservado durante Expand/Contract)
- `postal_code` (`varchar(8)`, nullable, CHECK `^[0-9]{8}$` — CEP normalizado), `state_uf` (`char(2)`, nullable, CHECK `^[A-Z]{2}$`), `city_name` (`text`, nullable), `neighborhood` (`text`, nullable), `ibge_city_code` (`varchar(7)`, nullable) — **localização padrão da conta**; consultas temporárias de preços usam contexto efêmero e **não** sobrescrevem este registro
- `interested_modules` (`text[]`, not null, default `'{}'`, CHECK allow-list com os 7 módulos oficiais)
- `onboarding_completed_at` (`timestamptz`, nullable — controle não bloqueante da personalização inicial)
- `theme_preference` (`enum`: `system`, `light`, `dark`, default `system`)
- `accepted_terms_at` (`timestamptz`, nullable), `anonymized_at` (`timestamptz`, nullable — suporte LGPD), `created_at`, `updated_at` (`timestamptz`)

#### `profile_specialty_interests` *(criada na migração `0004` com `FORCE ROW LEVEL SECURITY`)*
Associa o usuário a múltiplas especialidades de interesse entre todas as especialidades cadastradas em `public.specialties` (sem limitar às 4 áreas de validação inicial).
- `profile_id` (`text`, FK → `public.profiles.id`, `ON DELETE CASCADE`)
- `specialty_id` (`uuid`, FK → `public.specialties.id`, `ON DELETE CASCADE`)
- `created_at` (`timestamptz`, default `now()`)
- PK composta `(profile_id, specialty_id)`; `REVOKE ALL FROM PUBLIC, clinbase_auth`; `GRANT SELECT, INSERT, DELETE TO clinbase_app`; políticas `FORCE RLS` restringem acesso exclusivamente ao próprio titular (`profile_id = current_actor_id()`) ou `admin`.

---

### 4.3 Módulo 01 — Biblioteca Clínica

#### `specialties`
- `id` (`uuid`, PK)
- `slug` (`text`, unique, not null)
- `name` (`text`, not null — 18 especialidades iniciais incluindo Urologia; expansão dinâmica ilimitada)
- `description` (`text`, nullable)
- `icon_name` (`text`, nullable)
- `is_pilot` (`boolean`, default false)
- `sort_order` (`integer`, default 0)
- `is_active` (`boolean`, default true)
- `created_at`, `updated_at` (`timestamptz`)

#### `diseases`
- `id` (`uuid`, PK)
- `specialty_id` (`uuid`, FK → `specialties.id`, not null)
- `parent_id` (`uuid`, FK → `diseases.id`, nullable) — **`CHECK (parent_id IS NULL OR parent_id <> id)`** + validação anti-ciclo e limite de profundidade (4 níveis) no serviço editorial
- `slug` (`text`, unique, not null)
- `name` (`text`, not null)
- `icd10_codes` (`text[]`, default `{}`)
- `synonyms` (`text[]`, default `{}`)
- `popular_terms` (`text[]`, default `{}`)
- `summary` (`text`, not null)
- `sort_order` (`integer`, default 0)
- `visibility` (`enum`: `public_selected`, `authenticated_only`, default `authenticated_only`)
- `editorial_status` (`enum`: `draft`, `in_review`, `published`, `archived`, default `draft`)
- `current_version` (`integer`, default 0)
- `published_version_id` (`uuid`, FK → `content_versions.id`, nullable)
- `has_unpublished_changes` (`boolean`, default false)
- `last_reviewed_at` (`timestamptz`, nullable)
- `last_reviewed_by` (`text`/`uuid`, FK → `profiles.id`, nullable)
- `is_demo_placeholder` (`boolean`, default false — bloqueado em produção)
- `created_at`, `updated_at` (`timestamptz`)

#### `disease_sections`
- `id` (`uuid`, PK)
- `disease_id` (`uuid`, FK → `diseases.id`, on delete cascade)
- `section_type` (`enum`: `definition`, `pathophysiology`, `classification`, `clinical_presentation`, `diagnosis`, `complementary_exams`, `differential_diagnosis`, `risk_stratification`, `non_pharmacological_treatment`, `pharmacological_treatment`, `outpatient_management`, `inpatient_management`, `decompensation`, `refractory_cases`, `contraindications_precautions`, `admission_criteria`, `referral_criteria`, `flowchart`, `custom`)
- `title` (`text`, not null)
- `content_md` (`text`, not null)
- `copyable_text` (`text`, nullable)
- `sort_order` (`integer`, not null)
- `created_at`, `updated_at` (`timestamptz`)

---

### 4.4 Módulo 02 — Farmacologia e Requisitos de Prescrição/Dispensação

#### `medications`
- `id` (`uuid`, PK)
- `slug` (`text`, unique, not null)
- `generic_name` (`text`, not null — princípio ativo)
- `dcb_name` (`text`, nullable)
- `dcb_code` (`text`, nullable)
- `brand_names` (`text[]`, default `{}` — separado do princípio ativo)
- `synonyms` (`text[]`, default `{}`)
- `popular_terms` (`text[]`, default `{}`)
- `pharmacological_class` (`text`, not null)
- `mechanism_of_action`, `pharmacokinetics`, `indications`, `renal_adjustment`, `hepatic_adjustment`, `contraindications`, `adverse_reactions`, `pregnancy_lactation`, `special_precautions`, `monitoring` (`text`, nullable)
- `visibility` (`enum`: `public_selected`, `authenticated_only`, default `authenticated_only`)
- `editorial_status` (`enum`: `draft`, `in_review`, `published`, `archived`, default `draft`)
- `current_version` (`integer`, default 0)
- `published_version_id` (`uuid`, FK → `content_versions.id`, nullable)
- `has_unpublished_changes` (`boolean`, default false)
- `last_reviewed_at` (`timestamptz`, nullable)
- `last_reviewed_by` (`text`/`uuid`, FK → `profiles.id`, nullable)
- `is_demo_placeholder` (`boolean`, default false)
- `created_at`, `updated_at` (`timestamptz`)

#### `medication_presentations`
- `id` (`uuid`, PK), `medication_id` (FK → `medications.id`, on delete cascade), `pharmaceutical_form`, `concentration`, `route`, `package_description`, `unit_count`, `brand_or_generic_label`, `anvisa_registration`.

#### `medication_dosages`
- `id` (`uuid`, PK), `medication_id` (FK → `medications.id`, on delete cascade), `presentation_id` (FK opcional → `medication_presentations.id`), `disease_id` (FK opcional → `diseases.id`), `population` (`adult | pediatric | neonatal | elderly | pregnant | special`), `indication_context`, `route`, `dose_per_administration`, `daily_dose`, `weight_based_dose`, `max_dose`, `dose_unit`, `frequency`, `duration`, `notes`.

#### `medication_interactions`
- `id` (`uuid`, PK), `medication_a_id` (FK → `medications.id`, on delete cascade), `medication_b_id` (FK opcional → `medications.id`), `interacting_substance_name`, `severity` (`contraindicated | major | moderate | minor`), `clinical_effect`, `management`.

#### `medication_dispensing_rules` *(Requisitos de Prescrição e Dispensação)*
- `id` (`uuid`, PK)
- `medication_id` (`uuid`, FK → `medications.id`, on delete cascade)
- `presentation_id` (`uuid`, FK → `medication_presentations.id`, nullable)
- `prescription_type` (`enum`: `simple`, `antimicrobial_two_copies`, `special_control_c1`, `notification_b`, `notification_b2`, `notification_a`, `special_retinoid_c2`, `thalidomide_c3`, `hospital_only`, `other_regulated`)
- `copies_count` (`integer`, not null)
- `copy_retention_rule` (`text`, not null)
- `validity_days` (`integer`, nullable)
- `validity_notes` (`text`, nullable)
- `max_quantity_rule` (`text`, nullable)
- `requires_specific_notification` (`boolean`, default false)
- `specific_notification_type` (`text`, nullable)
- `prolonged_treatment_rules` (`text`, nullable)
- `mandatory_prescriber_fields` (`text[]`, default `{}`)
- `mandatory_patient_fields` (`text[]`, default `{}`)
- `document_guide_id` (`uuid`, FK → `medical_document_guides.id`, nullable)
- `official_template_version` (`text`, nullable)
- `regulatory_effective_from` (`date`, nullable)
- `regulatory_superseded_at` (`date`, nullable)
- `verified_at` (`timestamptz`, not null)

---

### 4.5 Módulo 03 — Prescrição Médica

#### `prescription_templates`
- `id` (`uuid`, PK), `disease_id` (FK opcional → `diseases.id`), `therapeutic_line_id` (FK opcional → `therapeutic_lines.id`), `slug` (unique), `title`, `care_setting` (`outpatient | inpatient | emergency | icu | pediatric | specialty`), `applicable_population`, `clinical_notes`, `general_orientations`, `visibility`, `editorial_status`, `current_version`, `published_version_id` (FK → `content_versions.id`), `has_unpublished_changes`, `last_reviewed_at`, `last_reviewed_by`, `is_demo_placeholder`, `created_at`, `updated_at`.

#### `prescription_items`
- `id` (`uuid`, PK), `prescription_template_id` (FK → `prescription_templates.id`, on delete cascade), `medication_id` (FK → `medications.id`, `ON DELETE RESTRICT`, nullable), `presentation_id` (FK → `medication_presentations.id`, nullable), `display_name`, `presentation_text`, `concentration_text`, `dose_per_administration`, `daily_dose`, `weight_based_dose`, `max_dose`, `dose_unit`, `route`, `frequency`, `duration`, `quantity`, `instructions`, `is_optional`, `sort_order`.

---

### 4.6 Módulo 04 — Protocolos e Diretrizes

#### `therapeutic_lines` e `therapeutic_line_medications`
- `therapeutic_lines`: `id`, `disease_id` (cascade), `line_category` (`first_line | second_line | alternative | allergy_option | treatment_failure | refractory | special_situation`), `care_setting` (`outpatient | inpatient | emergency | icu | any`), `title`, `clinical_rationale`, `contraindications_notes`, `sort_order`.
- `therapeutic_line_medications`: `(therapeutic_line_id, medication_id [ON DELETE RESTRICT], role_note)`.

---

### 4.7 Módulos 05 e 06 — SUS e Inteligência Econômica (Exibição Apenas com Dados Reais)

- **`medication_sus_status`:** `id`, `medication_id` (cascade), `presentation_id` (nullable), `access_component` (`cbaf_atencao_basica | cesaf_estrategico | ceaf_especializado | hospitalar_sus | not_incorporated_sus | commercial_only`), `requires_pcdt`, `pcdt_reference_name`, `rename_edition`, `access_criteria`, `local_variation_warning`, `verified_at` (not null).
- **`medication_price_quotes`:**
  - *Estrutura base já criada na migration `0000` (intacta na Etapa 1.2):* `id`, `presentation_id` (cascade), `price_type` (`cmed_pmc_ceiling | pharmacy_market_estimate`), `region_uf`, `ibge_city_code`, `icms_aliquota`, `min_price_cents`, `avg_price_cents`, `max_price_cents`, `data_source_name`, `collected_at`, `expires_at`.
  - *Evolução conceitual planejada para Fases 2 e 3 (via migração Expand/Contract futura — nenhuma tabela ou migration criada nesta revisão):*
    - **Catálogo desacoplado de fornecedores comerciais (`price_providers` — planejado):** identificador do fornecedor/rede (ex.: candidatas Sul *Farmácias São João*, *Panvel*, *Farmácias Associadas*; candidatas nacionais *Pague Menos*, *Droga Raia*, ou agregadores autorizados), modalidade de integração efetivamente autorizada (`official_public_api | b2b_homologated_api | authorized_affiliate_feed | authorized_aggregator_api`), matriz de cobertura geográfica (UF/município/faixas de CEP ou estabelecimento associado, sem presumir tabela comercial única em redes associativas), status ativo/inativo e metadados contratuais/jurídicos de autorização.
    - **Separação rígida entre CMED (regulatório) e ofertas comerciais observadas:** manter o teto regulatório **CMED** (por UF/ICMS e abrangência estadual/nacional) separado das cotações comerciais obtidas por adaptador de rede.
    - **Normalização farmacológica em dois níveis:** vincular cada oferta à apresentação canônica (`presentation_id`) + metadados normalizados de **princípio ativo, concentração, forma farmacêutica, apresentação, categoria comercial (`reference | generic | similar`) e fabricante** (além de EAN/registro ANVISA quando disponível), separando **comparação direta de produtos comercialmente idênticos** (mesmo fabricante) da **exibição em grupos separados de alternativas farmacêuticas equivalentes** (genéricos e similares, nunca tratando fabricantes diferentes como o mesmo produto).
    - **Condições comerciais estruturadas:** diferenciar **preço normal** (`regular_price_cents`), **preço promocional** (`promotional_price_cents`), **desconto de fidelidade** (`loyalty_price_cents`), **convênio/PBM** (`insurance_price_cents`) e descrição de regras/condições aplicáveis (`commercial_conditions`).
    - **Estados explícitos de disponibilidade e cobertura:** registrar `availability_status` distinguindo `available`, `confirmed_unavailable` (indisponibilidade confirmada), `no_price_reported` (ausência de preço), `product_not_found` (produto não encontrado) e `out_of_coverage` (ausência de cobertura da fonte no CEP/município).
    - **Rastreabilidade temporal e geográfica obrigatória:** origem do preço, identificação do fornecedor (e unidade/estabelecimento associado quando aplicável), localização consultada (`region_uf`, `ibge_city_code`, `postal_code`), `geographic_scope` (`national | state | municipality | postal_area | store_network | store_unit`), data e hora da coleta (`collected_at`) e validade do dado (`expires_at`).

---

### 4.8 Módulo 07 — Fontes, `content_versions` (Imutável), Impacto Cruzado, Auditoria e Produtividade

#### `sources` e `content_sources`
- `sources`: `id`, `institution`, `title`, `source_type` (`clinical_guideline | pcdt | rename | anvisa_bula | cmed | scientific_article | textbook | government_protocol`), `publication_year`, `version_label`, `url`, `license_or_copyright_note`, `accessed_at`, `created_at`, `updated_at`.
- `content_sources`: `id`, `entity_type` (`disease | disease_section | medication | medication_dispensing_rule | prescription_template | therapeutic_line | medication_sus_status | medical_document_guide`), `entity_id`, `source_id` (`ON DELETE RESTRICT`), `citation_detail`, com `UNIQUE NULLS NOT DISTINCT (entity_type, entity_id, source_id, citation_detail)`.

#### `content_versions` (Snapshots Imutáveis e Rollback Formal)
- `id` (`uuid`, PK)
- `entity_type` (`enum`: `disease`, `medication`, `prescription_template`, `medical_document_guide`)
- `entity_id` (`uuid`, not null)
- `version_number` (`integer`, not null)
- `snapshot_schema_version` (`integer`, not null, default 1)
- `published_snapshot` (`jsonb`, not null — fotografia coerente preservando IDs das versões específicas de medicamentos, apresentações, posologias, regras de receituário, prescrições e referências vigentes naquele instante)
- `change_summary` (`text`, not null)
- `restored_from_version_id` (`uuid`, FK → `content_versions.id`, nullable)
- `authored_by` (`text`/`uuid`, FK → `profiles.id`, not null)
- `reviewed_by` (`text`/`uuid`, FK → `profiles.id`, not null)
- `published_at` (`timestamptz`, not null)
- **Papéis de inserção e publicação:** somente **`clinical_reviewer` e `admin`** podem inserir em `content_versions` e atualizar `published_version_id` (enforced via `ActorContext` + política RLS `INSERT` em `content_versions`).
- **Imutabilidade e exceções legais/manutenção:**
  - `UNIQUE (entity_type, entity_id, version_number)`.
  - Trigger `BEFORE UPDATE OR DELETE ON content_versions` lançando `RAISE EXCEPTION` + `REVOKE UPDATE, DELETE` de `clinbase_app`.
  - **Limite documentado:** não bloqueia fisicamente `clinbase_migrator`/owner/superuser; qualquer intervenção excepcional (ex.: ordem judicial ou eliminação legal) segue exclusivamente o **procedimento restrito e auditável de manutenção excepcional** descrito em [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md#72-limites-da-imutabilidade-no-banco-e-procedimento-de-manutenção-excepcional).
  - **Retenção/LGPD:** `published_snapshot` contém apenas conteúdo clínico (zero PHI); pedidos LGPD de ex-editores anonimizam `profiles`/`auth_*` preservando integridade clínica.

#### `editorial_impact_alerts`, `audit_logs`, `user_favorites`, `user_history`
- `editorial_impact_alerts`: `id`, `source_medication_id`, `source_medication_version_id`, `target_entity_type` (`disease | prescription_template`), `target_entity_id`, `target_published_version_id`, `reason`, `status` (`open | reviewed | dismissed`), `resolved_by`, `created_at`, `resolved_at`, índice em `(status, target_entity_type, target_entity_id)`.
- `audit_logs`: `id`, `actor_id`, `action`, `entity_type`, `entity_id`, `metadata` (`jsonb`), `created_at` — append-only (`REVOKE UPDATE, DELETE` de `clinbase_app` + trigger imutável).
- `user_favorites`: `(id, user_id, entity_type [disease|medication|prescription|medical_document], entity_id, created_at)` com `UNIQUE (user_id, entity_type, entity_id)`.
- `user_history`: `(id, user_id, entity_type [disease|medication|prescription|medical_document], entity_id, viewed_at)`.

---

### 4.9 Módulo 08 — Documentos e Formulários Médicos (Zero PHI no Servidor)

- **`medical_document_guides`:** `id`, `slug` (unique), `category` (`prescriptions_recipes | certificates_declarations | medication_reports_lme_judicial | death_certificate`), `subcategory`, `title`, `summary`, `purpose_md`, `when_to_use_md`, `who_can_issue_md`, `legal_requirements_md`, `common_errors_md`, `didactic_examples_md`, `mandatory_safety_notice`, `is_official_controlled_form`, `official_template_url`, `official_template_version`, `regulatory_effective_from`, `regulatory_superseded_at`, `supports_client_side_fill_mode`, `visibility`, `editorial_status`, `current_version`, `published_version_id`, `has_unpublished_changes`, `last_reviewed_at`, `last_reviewed_by`, `is_demo_placeholder`, `created_at`, `updated_at`.
- **`medical_document_fields`:** `id`, `document_guide_id` (cascade), `section_group`, `field_key`, `label`, `field_type` (`text | textarea | date | select | checkbox | icd10_reference | info_only`), `is_required`, `exclusive_physician_responsibility`, `guidance_text`, `common_pitfall`, `placeholder_hint`, `sort_order`.

---

### 4.10 Índice Unificado de Busca (`search_documents`)
- `id`, `entity_type` (`disease | medication | prescription | protocol | medical_document`), `entity_id`, `slug`, `visibility`, `title`, `subtitle`, `active_ingredient_name`, `brand_names` (`text[]`), `exact_aliases` (`text[]` GIN sem unicidade — siglas ambíguas), `popular_terms` (`text[]` GIN), `body_text`, `search_vector_pt` (`tsvector` com `immutable_unaccent` + `portuguese`), `search_vector_simple` (`tsvector` com `immutable_unaccent` + `simple`), índices `pg_trgm` em `title` e `active_ingredient_name`.

---

## 5. Matriz de Políticas `FORCE ROW LEVEL SECURITY` (via `set_config(..., true)`)

Todas as tabelas do schema `public` utilizam `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`, avaliando `current_setting('app.actor_role', true)` e `current_setting('app.actor_id', true)` configurados na mesma transação:

| Grupo de Tabelas | `app.actor_role = 'anon'` (ou vazio) | `app.actor_role = 'reader'` | `app.actor_role = 'editor'` | `app.actor_role IN ('clinical_reviewer', 'admin')` |
| --- | --- | --- | --- | --- |
| **`specialties`** | `SELECT` (`is_active = true`) | `SELECT` (`is_active = true`) | `SELECT` total | `SELECT` total; escrita restrita a `admin` |
| **`diseases`, `medications`, `prescription_templates`, `medical_document_guides`** | `SELECT` onde `published_version_id IS NOT NULL AND visibility = 'public_selected' AND is_demo_placeholder = false` | `SELECT` onde `published_version_id IS NOT NULL AND is_demo_placeholder = false` | `SELECT`/`INSERT`/`UPDATE` apenas de rascunhos (sem alterar `published_version_id`) | Leitura/escrita editorial completa e publicação (`published_version_id`) |
| **`content_versions`** | `SELECT` apenas versões de entidades publicadas `public_selected` | `SELECT` apenas versões de entidades publicadas | `SELECT` (sem `INSERT`) | `SELECT` + `INSERT` na publicação revisada; `UPDATE`/`DELETE` bloqueados por trigger + `REVOKE` |
| **`search_documents`** | `SELECT` (`visibility = 'public_selected'`) | `SELECT` todos os publicados | `SELECT` todos | `SELECT` + reindexação na transação de publicação |
| **`profiles`** | Bloqueado (`DENY`) | `SELECT`/`UPDATE` apenas onde `id = current_setting('app.actor_id', true)` (trigger impede alterar `role`) | Mesmo isolamento próprio | `admin` pode consultar e alterar `role` de terceiros (auditado em `audit_logs`) |
| **`user_favorites`, `user_history`** | Bloqueado (`DENY`) | `SELECT`/`INSERT`/`DELETE` apenas onde `user_id = current_setting('app.actor_id', true)` | Mesmo isolamento por titular | Mesmo isolamento por titular |
| **`audit_logs`, `editorial_impact_alerts`** | Bloqueado (`DENY`) | Bloqueado (`DENY`) | `SELECT` em `editorial_impact_alerts` | `SELECT` + resolução em `editorial_impact_alerts`; `audit_logs` append-only |
| **`source_organizations`, `source_organization_specialties`** | `SELECT` (apenas ativas) | `SELECT` (apenas ativas) | `SELECT` | `SELECT`, `INSERT`, `UPDATE` (gerido por `clinical_reviewer`/`admin`) |
| **`clinical_claims`, `claim_source_links`, `brazilian_applicability_assessments`** | `SELECT` apenas de doença `published` (`public_selected`) | `SELECT` de doença `published` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` apenas em rascunho não publicado | `SELECT`, `INSERT`, `UPDATE`, `DELETE` (congelados no `published_snapshot` ao publicar) |
| **`rename_entries`** | `SELECT` apenas `verification_status = 'verified'` | `SELECT` apenas `verified` | `SELECT` e `INSERT` (`pending_verification`) | `SELECT`, `INSERT`, `UPDATE` e aprovação documental |
| **`guideline_algorithms`** | `SELECT` apenas `is_clinically_reviewed = true` | `SELECT` apenas `is_clinically_reviewed = true` | `SELECT`, `INSERT`, `UPDATE` (rascunho não revisado) | `SELECT`, `INSERT`, `UPDATE`, aprovação (`is_clinically_reviewed`) |
| **`source_verification_logs`** | `SELECT` (transparência documental) | `SELECT` | `SELECT` + `INSERT` (append-only; `REVOKE UPDATE, DELETE` + trigger imutável) | `SELECT` + `INSERT` (append-only; `UPDATE`/`DELETE` bloqueados no banco) |
| **`scientific_monitoring_events`** | Bloqueado (`DENY`) | Bloqueado (`DENY`) | `SELECT` + `INSERT` (abertura de alerta) | `SELECT`, `INSERT`, `UPDATE` (verificação, impacto e resolução; nunca publica automaticamente) |

---

## 9. Camada de Inteligência Científica, Evidências e Integração SUS (Migração `0006`)

A migração `0006_scientific_intelligence_and_sus.sql` expande `public.sources` de forma retrocompatível (identificadores `pmid`, `pmcid`, `nct_id`, `issn`, `isbn`, `scope`, `evidence_category`, `journal_or_publisher`, `volume`, `issue`, `pages`, `verification_status`, `last_verified_at`, `superseded_by_source_id`, `retraction_note`, `evidence_appraisal`) e introduz 9 novas tabelas sob `ENABLE` e `FORCE ROW LEVEL SECURITY` (zero `SECURITY DEFINER`):
- `source_organizations` e `source_organization_specialties`: catálogo de sociedades médicas, periódicos, bases de indexação e instâncias oficiais brasileiras/SUS vinculadas às 29 especialidades (incluindo `guidelines_url` e ciclo de vida `is_active` sem exclusão de histórico — migração `0007_source_registry_lifecycle.sql`, que também adiciona `is_active` em `public.sources`).
- `clinical_claims` e `claim_source_links`: rastreabilidade exata por passagem na fonte (`document_page`, `viewer_page`, `section_label`, `subsection_label`, `paragraph_label`, `recommendation_number`, `table_label`, `figure_label`, `supplement_label`, `line_reference`, `deep_link_url`, `locator_instructions`, `precision`).
- `brazilian_applicability_assessments`: camada dedicada separando evidência internacional, sociedade brasileira, protocolo MS/PCDT, registro ANVISA, incorporação SUS/CONITEC e disponibilidade prática (8 estados de alinhamento).
- `rename_entries`: consulta estruturada da RENAME (CBAF, CESAF, CEAF, Hospitalar) com exigência de verificação documental.
- `guideline_algorithms`: algoritmos/fluxogramas com controle de origem (`authorized_original`, `external_link`, `clinbase_editorial_adaptation`, `didactic_flowchart`), revisão clínica e restrição de download/impressão (`allow_download_print`).
- `source_verification_logs`: trilha imutável append-only de verificações documentais reais (HTTP/DOI) separada da revisão clínica.
- `scientific_monitoring_events`: fila de monitoramento científico evoluída na migração `0008_continuous_scientific_monitoring.sql` com estados de triagem editorial (`detected`, `verified`, `impact_assessed`, `alert_opened`, `under_review`, `action_required`, `no_content_change`, `resolved`, `dismissed`), 5 níveis de impacto (`informative`, `low`, `moderate`, `high`, `critical`), deduplicação idempotente (`dedup_key`), vínculos com fonte anterior (`previous_source_id`), claims afetadas (`impacted_claim_ids`), capítulos afetados (`impacted_disease_ids`), disponibilidade de comparação (`comparison_availability`), responsável (`assigned_to`) e justificativa/histórico estruturado em `match_details` (`JSONB`). Política RLS `scientific_monitoring_triage_editor` permite que `editor` faça triagem sem fechar (`resolved`/`dismissed`), reservando encerramento definitivo a `clinical_reviewer` e `admin`. Descartar preserva integralmente registro e trilha de auditoria.
- `scientific_monitoring_runs`: tabela append/update auditável (migração `0008`, `ENABLE + FORCE RLS`, sem `DELETE` para `clinbase_app`) que registra cada execução do motor (`trigger_mode`, `triggered_by`, `providers`, `scope_filter`, `status`, contadores de descoberta/deduplicação/alertas e `provider_diagnostics`).
- **Migração `0009_monitoring_precision_and_system_actor.sql` (Etapa 7):** adiciona `match_confidence` (5 níveis), `evidence_tier` (7 níveis), `national_stage` (15 estágios oficiais CONITEC/MS/ANVISA/Sociedades BR) e `pharmacology_impact` em `scientific_monitoring_events`, além de políticas RLS de menor privilégio para o ator de sistema dedicado `system_monitor` (somente leitura do catálogo clínico/científico + escrita restrita em `runs` com `trigger_mode = 'scheduled'` e `triggered_by IS NULL`, `events` sem encerramento humano e `audit_logs` com `actor_id IS NULL`; **zero** escrita em `diseases`, `clinical_claims`, `sources`, `content_versions` ou `profiles`).
- **Migração `0010_pharmacology_official_catalog_and_ingestion.sql` (Etapa 9):** introduz a camada oficial de farmacologia brasileira separada de fichas clínicas revisadas (`pharmacology_ingestion_runs`, `active_ingredients`, `anvisa_regulatory_products`, `disease_active_ingredient_links`) e evolui `rename_entries` (`active_ingredient_id`, `match_confidence`, `ingestion_run_id`, `dedup_key`, `source_provenance`) e `medication_dosages` (`active_ingredient_id`, `source_id`, `source_location`, `clinical_review_status`). Todas as **40/40** tabelas públicas operam com `ENABLE` + `FORCE ROW LEVEL SECURITY` e **0 funções `SECURITY DEFINER`**. As políticas `TO clinbase_app` isolam registros `conflicting` (`anvisa_regulatory_products`), bloqueiam vazamento de capítulos em `draft` em `disease_active_ingredient_links` (`d.published_version_id IS NOT NULL`), e mantêm `public.medications` sob fluxo editorial estrito (`draft` até revisão clínica humana).
- **Migração `0011_stage10_pharmacology_identity_quarantine_monographs.sql` (Etapa 10):** evolui de forma retrocompatível as tabelas existentes (mantendo **40/40** tabelas públicas com `ENABLE` + `FORCE ROW LEVEL SECURITY` e **0 funções `SECURITY DEFINER`**):
  - `active_ingredients`: `identity_classification` (7 estados explícitos: `official_dcb_confirmed`, `official_anvisa_name`, `official_rename_name`, `documentary_match`, `probable_match`, `unverified`, `conflicting`), `identity_verification_method`, `identity_source_version`, `identity_verified_at`, `name_history` JSONB, `specialty_tags` e índices GIN `pg_trgm`;
  - `anvisa_regulatory_products`: quarentena explícita (`quarantine_status`, `quarantine_reason`, `quarantine_audit_note`, `quarantined_at`, `quarantine_resolved_at`, `quarantine_resolved_by`), histórico regulatório (`first_seen_run_id`, `last_seen_run_id`, `regulatory_history`), índices GIN `pg_trgm` e reforço da política RLS `anvisa_reg_products_select_policy` exigindo `quarantine_status IN ('none', 'resolved_confirmed')`;
  - `pharmacology_ingestion_runs`: `diff_summary` JSONB com diferenças entre execuções (`inserted`, `updated`, `unchanged`, `newlyQuarantined`, `missingFromLatest`);
  - `medications`, `medication_dosages`, `medication_sus_status` e `medication_interactions`: monografias estruturadas vinculadas via `active_ingredient_id` (`monograph_workflow_stage`, populações especiais, referências estruturadas), esquemas separados por indicação/objetivo terapêutico (`scheme_title`, `therapeutic_goal`, doses inicial/manutenção/alvo/ataque/titulação), detalhamento de acesso SUS/PCDT (com política adicional `medication_sus_status_select_verified_official` somente para registros `verified`) e base de interações por ID de princípio ativo (`evidence_level`, mecanismo, `editorial_status = 'draft'`).
- **Migração `0012_harden_pharmacology_child_rls.sql` (Etapa 12A — Hardening F-01 e F-03):** substitui as políticas `PERMISSIVE` legadas de `SELECT` (`0001`) e adiciona políticas `AS RESTRICTIVE FOR SELECT TO clinbase_app` (combinadas por `AND` no PostgreSQL, zero `SECURITY DEFINER`, mantendo `40/40` tabelas `public` com `ENABLE` + `FORCE ROW LEVEL SECURITY`) garantindo que usuários públicos (`anon`/`reader`) jamais acessem:
  - `medication_dosages` sem `clinical_review_status = 'clinically_reviewed'` + monografia pai publicada (`editorial_status = 'published' AND published_version_id IS NOT NULL`);
  - `medication_interactions` sem `editorial_status = 'published'` + monografia pai publicada;
  - `medication_sus_status` sem `verification_status = 'verified'` (eliminando o contorno via `OR` da política legada). Perfis editoriais (`editor`, `clinical_reviewer`, `admin`) preservam acesso integral de leitura e revisão.
