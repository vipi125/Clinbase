# CLINBASE — ETAPA 11 (ANEXO 3): AUDITORIA DE SEGURANÇA, RLS, PRESCRIÇÃO ZERO-PHI E FORENSE TÉCNICA

**Método:** consultas live 100% `BEGIN TRANSACTION READ ONLY` + `ROLLBACK` no Neon `clinbase_dev` + auditoria independente somente-leitura pelo subagente `clinbase-security-auditor`.

---

## 1. Cobertura Real de RLS, Roles e Imutabilidade em `clinbase_dev`

### 1.1 Metadados de Catálogo PostgreSQL (`PASS`)
- **`public` (`40` tabelas):** `40/40` com `relrowsecurity = true` (`ENABLE RLS`) e `40/40` com `relforcerowsecurity = true` (`FORCE RLS`).
- **`auth` (`4` tabelas — `auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications`):** isoladas por privilégios de schema/role (sem `GRANT` para `clinbase_app`).
- **Funções `SECURITY DEFINER`:** **`0`** nos schemas `public` e `auth`.
- **Triggers de imutabilidade e proteção de privilégio ativos (`tgenabled = 'O'`):**
  - `content_versions` → `trg_content_versions_immutable` (`prevent_immutable_mutation`) + `clinbase_app` possui apenas `{INSERT, SELECT}` (sem `UPDATE`/`DELETE`).
  - `audit_logs` → `trg_audit_logs_immutable` (`prevent_immutable_mutation`) + `clinbase_app` possui apenas `{INSERT, SELECT}`.
  - `source_verification_logs` → `trg_source_verification_logs_immutable` (`prevent_immutable_mutation`) + `clinbase_app` possui apenas `{INSERT, SELECT}`.
  - `profiles` → `trg_profiles_lock_admin_guard`, `trg_profiles_protect_role`, `trg_profiles_verify_last_admin_after_delete`, `trg_profiles_verify_last_admin_after_update`.
- **Isolamento bidirecional entre `clinbase_app` e `clinbase_auth` (testado live):**
  - `clinbase_app` tentando `SELECT` em `auth.auth_users` / `auth.auth_accounts` → **`42501` (`permission denied`)**.
  - `clinbase_auth` tentando `SELECT` em `public.diseases` → **`42501` (`permission denied`)**; acessa `auth.auth_users` normalmente (`1` usuário dev).

### 1.2 Matriz Live de Visibilidade por `app.actor_role` (Consultas Reais em `clinbase_dev`)

| Tabela / Filtro | `anon` | `reader` | `editor` | `clinical_reviewer` | `admin` | `system_monitor` | `invalid_role` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `diseases` (total / rascunhos) | `1` / **`0`** | `1` / **`0`** | `29` / `28` | `29` / `28` | `29` / `28` | `29` / `28` | **`0`** / **`0`** |
| `content_versions` | `1` | `1` | `1` | `1` | `1` | `1` | **`0`** |
| `medications` (total / draft) | **`0`** / **`0`** | **`0`** / **`0`** | `21` / `21` | `21` / `21` | `21` / `21` | `21` / `21` | **`0`** / **`0`** |
| `medication_dosages` (total / não rev.) | **`0`** / **`0`** | **`0`** / **`0`** | `19` / `19` | `19` / `19` | `19` / `19` | `0` / `0` | **`0`** / **`0`** |
| `medication_interactions` (total / draft) | **`0`** / **`0`** | **`0`** / **`0`** | `12` / `12` | `12` / `12` | `12` / `12` | `0` / `0` | **`0`** / **`0`** |
| `medication_sus_status` (total / pending) | **`0`** / **`0`** | **`0`** / **`0`** | `10` / `10` | `10` / `10` | `10` / `10` | `0` / `0` | **`0`** / **`0`** |
| `anvisa_regulatory_products` (total / quarentena) | `26.497` / **`0`** | `26.497` / **`0`** | `26.634` / `137` | `26.634` / `137` | `26.634` / `137` | `26.634` / `137` | **`0`** / **`0`** |
| `pharmacology_ingestion_runs` | **`0`** | **`0`** | `6` | `6` | `6` | `6` | **`0`** |
| `scientific_monitoring_events` | **`0`** | **`0`** | `148` | `148` | `148` | `148` | **`0`** |
| `audit_logs` | **`0`** | **`0`** | **`0`** | `860` | `860` | **`0`** | **`0`** |
| `profiles` | **`0`** | **`0`** | **`0`** | **`0`** | `1` | **`0`** | **`0`** |

---

## 2. Vulnerabilidades Latentes de RLS e Serviços Pré-Publicação

### 2.1 `F-01` (`CRITICAL`) — Vazamento Latente de `medication_dosages` e `medication_interactions` ao Publicar uma Monografia
- **Políticas afetadas (`drizzle/migrations/0001_roles_triggers_rls_and_indexes.sql:1230-1286`):**
  - `medication_dosages_select_policy` libera `SELECT` para `anon`/`reader` mediante `EXISTS (SELECT 1 FROM medications m WHERE m.id = medication_dosages.medication_id AND m.published_version_id IS NOT NULL ...)`, **sem exigir `medication_dosages.clinical_review_status = 'clinically_reviewed'`**.
  - `medication_interactions_select_policy` aplica o mesmo padrão, **sem exigir `medication_interactions.editorial_status = 'published'`**.
- **Serviço afetado (`src/services/pharmacology/pharmacology-service.ts:446-485`):** `getPharmacologyDetailBySlug` também consulta `medicationDosages` e `medicationInteractions` sem filtrar `clinicalReviewStatus` ou `editorialStatus` quando `!isEditorialViewer`.
- **Por que hoje não vaza:** porque `21/21` monografias em `medications` possuem `published_version_id IS NULL`. Assim que a 1ª monografia (ex.: Carvedilol) for publicada, qualquer esquema `draft_extracted` ou interação `draft` associada a ela passará a ser retornada pelo PostgreSQL e pela API pública `/api/pharmacology/[slug]`.

### 2.2 `F-03` (`HIGH`) — Contorno por `OR` em `medication_sus_status`
- `medication_sus_status_select_policy` (`0001:1344-1359`) é permissiva e libera `SELECT` quando `medications` está publicada sem verificar `verification_status = 'verified'`. No PostgreSQL, políticas `PERMISSIVE` são combinadas com `OR`, anulando a trava `verification_status = 'verified'` de `medication_sus_status_select_verified_official` (`0011:255-268`) assim que a monografia pai for publicada. Além disso, `pharmacology-service.ts:499-502` não filtra `verificationStatus = 'verified'` para leitores públicos.

### 2.3 `F-18` (`LOW` — Corrigido na Etapa 11)
- `scripts/qa/audit-live-rls.mjs:154` verificava `clinical_review_status <> 'reviewed'`, quando a constraint real da migração `0010` é `('unreviewed', 'draft_extracted', 'clinically_reviewed')`. Corrigido para `'clinically_reviewed'` durante esta auditoria e revalidado contra `clinbase_dev`.

---

## 3. Auditoria do Construtor de Prescrição Zero-PHI (`/prescricoes`)

| Requisito Auditado | Arquivo / Evidência | Status |
| --- | --- | --- |
| **Zero PHI enviado ao servidor** | `PrescriptionBuilderClient.tsx`: sem campos de paciente, sem `POST`/`PUT`/`PATCH`, sem Server Actions, sem `localStorage`/`sessionStorage`; apenas `GET /api/pharmacology/search` (`L235`) e `GET /api/pharmacology/${slug}` (`L206, 250, 405`). Estado 100% em memória do navegador. | `PASS` |
| **Seleção explícita de apresentação vinculada ao princípio ativo** | `PrescriptionBuilderClient.tsx:269, 317-321, 717-733`; apresenta somente produtos `none`/`resolved_confirmed` retornados pela API. | `PASS` |
| **Trava dupla para esquemas revisados (sem posologia automática não revisada)** | `PrescriptionBuilderClient.tsx:153-160, 284-293, 791-798`: exige `hasPublishedClinicalMonograph && clinicalReviewStatus === 'clinically_reviewed'`; edição manual sempre preservada. | `PASS` |
| **Alertas de alta vigilância e controle especial** | `PrescriptionBuilderClient.tsx:675-687, 735-743, 1236-1245` + `src/services/pharmacology/constants.ts:154-218`. | `PASS` |
| **Aviso de cobertura parcial de interações** | `PrescriptionBuilderClient.tsx:559-564, 1094-1124` e `MonographSections.tsx:255-259` informam explicitamente que a checagem cobre apenas pares publicados/cadastrados. | `PASS` |
| **Detecção de interações entre itens na prescrição** | `PrescriptionBuilderClient.tsx:177-179` usa `other.activeIngredientName.toLowerCase().split(" ")[0]` (gera falso negativo para sais como `"Maleato de Enalapril"` → `"maleato"`, afetando inclusive o par Enalapril + Sacubitril/Valsartana!). Além disso, `L199-223` (`?medicamento=`) não popula `knownPublishedInteractions`. | `MEDIUM` (`F-14`) |
| **Higiene de estado local ao adicionar/editar** | `handleAddOrSaveItem` (`L364-372`) não limpa `appliedScheme`; `handleStartEdit` (`L387-419`) não ressincroniza `selectedProductId` se o mesmo princípio ativo já está selecionado. | `LOW` (`F-19`) |

---

## 4. Forense das Inconsistências Técnicas Históricas (Seção 10)

### 4.1 Snapshot ICFEr: `19.733` vs. `20.072` Bytes (`PASS` — Integridade Comprovada)
Consulta forense direta sobre `public.content_versions` (`id = 09d76d59-3f5e-4645-99e9-bf311ecd5c18`, `entity_id = 959070c5-11f1-4158-8989-8e41c4894cc7`, `version_number = 1`, `published_at = 2026-12-31T23:27:15.723Z`):

| Métrica Medida no Mesmo Registro Imutável | Valor Exato | Explicação Técnica |
| --- | ---: | --- |
| `character_length(published_snapshot::text)` | **`19.733` chars** | Comprimento em **caracteres Unicode** (`length()` no PostgreSQL), reportado em relatórios anteriores. |
| `octet_length(published_snapshot::text)` | **`20.072` bytes** | Comprimento em **bytes UTF-8** da mesma serialização `jsonb::text` (`+339` bytes devido a caracteres multibyte em português: acentos, `ç`, `—`, `–`, `≤`, `≥`). |
| `JSON.stringify(published_snapshot).length` | `19.179` chars | Serialização compacta em JavaScript (sem espaços após `:` e `,` inseridos pelo `jsonb::text` do PostgreSQL). |
| `Buffer.byteLength(JSON.stringify(...), 'utf8')` | `19.518` bytes | Bytes UTF-8 da serialização compacta JS. |
| `SHA-256` (JSON compacto UTF-8) | `0dd3a4100fa7b952ddd30365149742d5d03d4877310569b34fd9bc5ce7290650` | Assinatura criptográfica verificável do snapshot v1. |

**Conclusão:** **não** são versões diferentes e **não** houve qualquer alteração de conteúdo. A diferença decorre estritamente de método de medição (`character_length` vs. `octet_length` UTF-8).

### 4.2 Erros de DNS / Serviços Google (`PASS` — Sem Dependência em Runtime)
- **Evidência direta nos logs da sessão (`transcript.jsonl`):**
  - Linhas `4428–4430`: `Post "https://daily-cloudcode-pa.googleapis.com/v1internal:streamGenerateContent?alt=sse": dial tcp: lookup daily-cloudcode-pa.googleapis.com...` (3 tentativas transitórias de resolução DNS no cliente do agente/IDE).
  - Linhas `167` e `1914`: duas desconexões TCP transitórias no mesmo endpoint de inferência.
- **Impacto na CLINBASE:**
  - Afetaram exclusivamente o transporte externo do agente durante a sessão de desenvolvimento; nenhuma tarefa da CLINBASE foi declarada concluída sem execução real (todas foram retomadas e validadas).
  - No código-fonte da CLINBASE (`src/`), há **zero** chamadas em runtime a APIs ou DNS Google. A única referência é `next/font/google` em `src/app/layout.tsx:3, 7-26`, que baixa as fontes exclusivamente em **build-time** (`next build`) e as embute localmente no bundle servido pelo Cloudflare Worker.
