# Estratégia de Testes e Qualidade — CLINBASE

**Versão:** 1.3 (Arquitetura de Referência — Cloudflare Workers + Hyperdrive + Neon PostgreSQL + Better Auth)  
**Princípio `[Fundador]`:** Nenhuma funcionalidade é considerada concluída sem testes executados e validados — e nenhuma operação é considerada segura apenas porque a interface não oferece acesso a ela.

---

## 1. Pirâmide de Testes (v1.3) `[Proposta Técnica]`

| Camada | Ferramentas & Ambiente | O que Valida |
| --- | --- | --- |
| **Análise Estática e Tipagem** | TypeScript (`strict`), ESLint, `wrangler types` | Contratos de domínio, tipos de `published_snapshot`, ausência de bypass do `ActorContext`, ausência de `DIRECT_DATABASE_URL` no bundle do Worker |
| **Testes Unitários** | Vitest | Validadores Zod (allow-list contra *mass assignment*), formatação de texto copiável de prescrições, máquina de estados editorial (`draft → in_review → published`), lógica de rollback, sanitização Markdown e ranqueamento de busca |
| **Testes de Integração (Banco, Auth, Pooling & Segurança)** | Vitest + Neon PostgreSQL (ambiente independente `dev`/`staging` com dados estruturais/fictícios) + `opennextjs-cloudflare preview` (`workerd`) + Hyperdrive (`caching.disabled = true`) | Migrações Drizzle + SQL (`immutable_unaccent`, `CHECK`, roles `clinbase_migrator`/`clinbase_auth`/`clinbase_app`), transações do Better Auth, **`FORCE RLS` + `default-deny`**, **isolamento concorrente de `ActorContext` no Hyperdrive**, imutabilidade de `content_versions`, `published_snapshot`, alertas de impacto cruzado, **chamadas diretas às APIs** e Busca Médica Híbrida |
| **Testes End-to-End (E2E)** | Playwright | Jornadas reais em desktop e mobile, em **modo claro e modo escuro**: consulta pública (`public_selected`), convite para cadastro gratuito, cadastro/login/logout/reset (Better Auth), autodeclaração, busca `Ctrl+K`, doença → prescrição → medicamento, cópia, favoritos/histórico, ciclo editorial + rollback no `/admin` e Modo de Preenchimento 100% client-side (Zero PHI) |
| **Acessibilidade e Contraste** | Playwright + auditoria WCAG AA | Contraste ≥ 4.5:1 em **ambos os temas (claro e escuro)**, navegação integral por teclado e ausência de flash de tema ao carregar |

---

## 2. Testes Obrigatórios de Infraestrutura, Segurança e Banco (v1.3)

### 2.1 Autenticação e Sessões (Better Auth + Drizzle)
- **Cadastro atômico (`signUp`):** confirmar criação simultânea de `auth.auth_users`, `auth.auth_accounts`, `public.profiles` (sempre iniciando com `role = 'reader'`) e `auth.auth_sessions`; forçar falha simulada na criação de `profiles` deve executar rollback completo sem deixar usuário órfão em `auth.auth_users`.
- **Ciclo de sessão:** login emite cookie `HttpOnly`, `Secure` e `SameSite=Lax`; logout e revogação invalidam a sessão no PostgreSQL imediatamente; cookies adulterados ou expirados resultam em `ActorContext` anônimo (`anon`).
- **Troca e recuperação de senha:** consumo único do token em `auth.auth_verifications` + atualização do hash + revogação das sessões anteriores ocorrem na mesma transação; reutilizar o mesmo token falha.
- **Cabeçalhos de borda (Cloudflare Workers):** validar leitura de IP via `cf-connecting-ip` para auditoria/rate limit.

### 2.2 Autorização por Perfil (RBAC)
- Validar a matriz completa dos 5 perfis (`anon`, `reader`, `editor`, `clinical_reviewer`, `admin`):
  - `anon`: acessa apenas conteúdos publicados `public_selected` (`is_demo_placeholder = false` em produção).
  - `reader`: acessa conteúdos publicados e apenas seus próprios `profiles`, `user_favorites` e `user_history`; bloqueado em qualquer operação editorial/administrativa.
  - `editor`: cria/edita rascunhos e submete para `in_review`, mas **falha com `403` ao tentar inserir em `content_versions` ou publicar (`published_version_id`)**.
  - `clinical_reviewer`: revisa, aprova e publica (`INSERT` em `content_versions` + atualização de `published_version_id`), mas **falha com `403` ao tentar alterar `profiles.role`**.
  - `admin`: gerencia papéis (com proteção contra rebaixamento do último `admin` ativo) e registra evento obrigatório em `audit_logs`.

### 2.3 RLS e `default-deny` (PostgreSQL `FORCE ROW LEVEL SECURITY`)
- Executar consultas diretas no Neon usando a role de runtime **`clinbase_app`** (`NOBYPASSRLS`):
  - Sem executar `set_config('app.actor_role', ..., true)` / `set_config('app.actor_id', ..., true)` na transação, consultas a `profiles`, `user_favorites`, `user_history`, `audit_logs` e rascunhos devem retornar **zero linhas** (`default-deny`).
  - Com `app.actor_role = 'anon'`, `SELECT` em `diseases`/`medications`/`prescription_templates`/`medical_document_guides` retorna exclusivamente registros publicados com `visibility = 'public_selected'`.

### 2.4 Acesso Direto às APIs (Route Handlers e Server Actions)
- Disparar chamadas HTTP diretas (sem passar pela interface) contra todos os endpoints clínicos, de perfil e administrativos simulando `anon`, `reader` e `editor`:
  - `anon` chamando `/api/*` ou Server Action de item `authenticated_only`, `draft`, `in_review`, favoritos, histórico ou `/admin` → bloqueado (`401`/`403`/`404`) sem vazar payload.
  - `reader` chamando rotas administrativas (`publish`, `createDisease`, `updateRole`, `resolveImpactAlert`) → `403 Forbidden`.
  - `editor` chamando `publish()` ou `archive()` → `403 Forbidden`.

### 2.5 IDOR e *Mass Assignment*
- **IDOR:** Usuário A autenticado tentando ler, alterar ou excluir `user_favorites`, `user_history` ou `profiles` passando o `id`/`user_id` do Usuário B em chamadas diretas à API deve ser bloqueado tanto no serviço (`ActorContext`) quanto pelo RLS no PostgreSQL.
- ***Mass Assignment*:** Enviar `{ role: 'admin' }`, `{ published_version_id: '...' }` ou campos não permitidos no body de atualização de perfil/rascunho deve ser rejeitado pela allow-list **Zod** no servidor; tentativa direta no banco via `clinbase_app` de alterar `profiles.role` deve ser bloqueada pela **trigger `BEFORE UPDATE ON profiles`** e pelas políticas RLS.

### 2.6 Separação entre Schema `auth` e Schema `public`
- Validar por teste automatizado de privilégios no PostgreSQL que:
  - A role `clinbase_app` **não** possui permissão `SELECT`/`UPDATE`/`DELETE` em `auth.auth_accounts` (hashes de senha) nem `auth.auth_verifications`.
  - A role `clinbase_auth` **não** possui permissão de escrita em tabelas clínicas (`diseases`, `medications`, `prescription_templates`, `content_versions`, `medical_document_guides`, `audit_logs`).
  - Nenhuma variável/segredo do Cloudflare Worker (`wrangler.jsonc` / env runtime) contém `DIRECT_DATABASE_URL` ou credenciais de `clinbase_migrator`.

### 2.7 Integridade das Transações
- **Publicação atômica:** forçar falha intermediária durante `EditorialService.publish()` (ex.: erro simulado na reindexação de `search_documents`) deve reverter toda a transação — sem deixar `content_versions` órfã, `published_version_id` inconsistente nem `audit_logs` parcial.
- **Exclusão/anonimização LGPD:** validar atomicidade na revogação de sessões, limpeza de `user_favorites`/`user_history` e anonimização em `profiles`/`auth_*` preservando integridade histórica clínica.

### 2.8 Isolamento Concorrente do `ActorContext` com Hyperdrive
- **Teste obrigatório antes de produção (Bloco 1.2.4 e homologação):** disparar dezenas de requisições **simultâneas** passando pelo **Cloudflare Hyperdrive (`caching.disabled = true`)** alternando usuários com papéis distintos (`anon`, `reader` A, `reader` B, `clinical_reviewer`):
  - Comprovar que `withActorTransaction()` executa `set_config('app.actor_id', $1, true)` e `set_config('app.actor_role', $2, true)` sempre na **mesma transação** que as consultas protegidas.
  - Comprovar **zero vazamento** de dados privados, favoritos, rascunhos ou contexto de sessão entre conexões reutilizadas pelo pooling transacional do Hyperdrive.
  - Confirmar ausência de resultados em cache de um usuário sendo servidos a outro.

### 2.9 Imutabilidade de `content_versions` e Proteção de `published_snapshot`
- **Imutabilidade no banco (Etapa 1.2):** tentar executar `UPDATE` ou `DELETE` diretamente em `content_versions` (incluindo `published_snapshot`) usando `clinbase_app` deve falhar tanto por `REVOKE UPDATE, DELETE` quanto pela trigger `BEFORE UPDATE OR DELETE` (`RAISE EXCEPTION`). Mesmo teste em `audit_logs`.
- **Leitura estrita de capítulos clínicos (`Bloco B` — `tests/unit/library-chapter.test.ts`, `tests/unit/library-chapter-ui.test.tsx` e integração real no Neon `clinbase_dev`):**
  - Confirmar leitura exclusiva de `content_versions.published_snapshot` via `published_version_id` (zero consultas a `disease_sections`, `therapeutic_lines` ou `audit_logs`).
  - Confirmar que snapshot malformado/ausente ou com `entityId` divergente retorna `invalid_snapshot` (`503`), nunca recorrendo a dados parciais de tabelas operacionais.
  - Confirmar que `authenticated_only` nunca vaza título, resumo ou corpo para `anon` em HTML, `generateMetadata` ou `GET /api/library/[slug]/[diseaseSlug]` (`401`/`404`, `Cache-Control: no-store`).
  - Confirmar bloqueio de `is_demo_placeholder = true` em produção, degradação controlada em falha de referências (`referencesLoadFailed`), cópia limpa por bloco e retorno **HTTP `404` real** nos cabeçalhos de `/biblioteca/[slug]` e `/biblioteca/[slug]/[diseaseSlug]`.
- **Proteção de `published_snapshot` (Etapas 1.3 e 1.4):**
  - Editar rascunho de doença, medicamento, prescrição ou documento médico já publicado **não pode alterar** o conteúdo servido aos leitores até nova publicação formal.
  - Cada snapshot preserva os **IDs das versões específicas** de medicamentos, apresentações, posologias, regras de receituário e referências vigentes no instante da publicação; atualizar um medicamento posteriormente **não altera retroativamente** snapshots já publicados de doenças ou prescrições.
  - Restaurar `v1` a partir de `v2` carrega rascunho vinculado a `restored_from_version_id`, exige revisão e publicação formal, gera `v3` e mantém `v1` e `v2` intactas.

### 2.10 Migrações e Compatibilidade entre Versões
- **Migração do zero:** aplicar todo o histórico de migrações Drizzle + SQL via `DIRECT_DATABASE_URL` (`clinbase_migrator`) em um banco/branch limpo de teste e verificar criação de extensões, schemas, roles, triggers, constraints e políticas RLS.
- **Compatibilidade Expand/Contract:** em mudanças de schema que alterem ou removam colunas, validar em homologação que a versão anterior da aplicação continua operando após a migração *Expand* (antes do deploy do novo Worker) e que o pipeline bloqueia deploy de aplicação dependente de migração não aplicada.
- **Higiene de ambientes:** verificar que ambientes `dev` e `staging` contêm exclusivamente dados estruturais (18 especialidades) e registros fictícios (`is_demo_placeholder = true`), nunca cópias de produção.

---

## 3. Casos de Teste Específicos do Domínio Médico

1. **Fluxo de impacto cruzado de medicamentos (Etapa 1.4):** publicar alteração em um medicamento referenciado por doenças ou prescrições gera automaticamente alertas rastreáveis em `editorial_impact_alerts` identificando cada item dependente e sua `target_published_version_id`; exclusão física do medicamento é bloqueada (`ON DELETE RESTRICT`).
2. **Rastreabilidade obrigatória:** tentar publicar doença, medicamento, prescrição ou guia de documento médico sem ao menos 1 fonte vinculada em `content_sources` falha no servidor.
3. **Busca médica híbrida e siglas ambíguas (Etapa 1.7):**
   - `"hipertensao"` (sem acento) retorna `"Hipertensão Arterial"`.
   - Sigla ambígua (ex.: `"IRA"`) retorna **todas** as entidades cadastradas com aquele alias (ex.: *Injúria Renal Aguda* e *Insuficiência Respiratória Aguda*) com especialidade desambiguadora.
   - Busca por nome comercial categoriza em `Nomes comerciais` diferenciando explicitamente o nome comercial do princípio ativo (DCB).
   - Busca por termo popular retorna a condição associada; busca como `anon` nunca retorna `authenticated_only` nem `draft`.
4. **Fidelidade do botão Copiar:** preservar integralmente medicamento, apresentação, concentração, dose por administração, diária, por peso, máxima, unidade, via, frequência, duração e quantidade.
5. **Exibição estrita de SUS/Preços e bloqueio de placeholders:** SUS e preços só aparecem com dados reais/fontes válidas; `is_demo_placeholder = true` nunca é exposto em produção.
6. **Requisitos de prescrição e dispensação (Etapas 1.4 e 1.6):** validar campos de `medication_dispensing_rules` (tipo de receituário, vias, retenção, validade, limite de quantidade, notificação e vigência normativa) e garantir que modelos com `regulatory_superseded_at` expirada nunca sejam exibidos como vigentes.
7. **Garantia Zero PHI no Modo de Preenchimento do Módulo 08 (Etapa 1.8):** teste E2E interceptando a rede durante o preenchimento de um rascunho de documento médico confirma **zero requisições de envio de dados de pacientes ao servidor** e limpeza ao sair da página; documentos com `is_official_controlled_form = true` não expõem gerador informal de PDF substitutivo.

---

## 4. Regra de Execução em Cada Etapa `[Fundador]`

Antes de encerrar qualquer etapa ou bloco do roadmap:
1. Executar `typecheck` + `lint` + testes unitários/integração aplicáveis (e testes em `opennextjs-cloudflare preview` quando houver mudança de runtime/banco).
2. Verificar manualmente os fluxos afetados (desktop e mobile, temas claro e escuro).
3. Documentar arquivos alterados, resultados dos testes e distinção clara entre **implementado**, **simulado** e **planejado**.

---

## 9. Cobertura de Testes da Camada de Inteligência Científica e SUS

- **Unitários (`tests/unit/scientific-evidence.test.ts` e `tests/unit/scientific-evidence-ui.test.tsx`):**
  - Formatação ABNT (NBR 6023) e Vancouver (ICMJE), incluindo `et al.` e não invenção de campos ausentes.
  - Rastreabilidade de localização exata, parcial e não verificada (`formatSourceLocationSummary`).
  - Bloqueio SSRF e classificação real de respostas HTTP (200/403/404) na verificação documental.
  - Schemas Zod `.strict()` contra mass assignment em afirmações, vínculos, aplicabilidade brasileira, RENAME, algoritmos e eventos de monitoramento.
  - Retrocompatibilidade e congelamento no `parseDiseasePublishedSnapshot` (sanitização de URLs inseguras).
  - UI: `EvidenceReferencePanel` (cópia ABNT/Vancouver, retratação, última verificação), `BrazilianApplicabilityBanner` (8 estados e distinção ANVISA/SUS), `AlgorithmViewer` (aviso obrigatório de adaptação CLINBASE, zoom e respeito a `allowDownloadPrint`).
- **Integração real no Neon PostgreSQL (`clinbase_dev`):**
  - Verificação de `ENABLE` + `FORCE ROW LEVEL SECURITY` nas 9 tabelas da migração `0006`.
  - Bloqueio real de `UPDATE`/`DELETE` em `source_verification_logs` para `clinbase_app`.
  - Isolamento por perfil (`anon`, `reader`, `editor`, `clinical_reviewer`) em `rename_entries`, `guideline_algorithms`, `clinical_claims`, `scientific_monitoring_events` e `scientific_monitoring_runs`.
  - **Monitoramento Contínuo (Etapa 6):** testes automatizados (`tests/unit/stage6-continuous-monitoring.test.tsx`) cobrindo descoberta, deduplicação (DOI/PMID/URL/título), bloqueio de falso positivo entre especialidades, não promoção de preprint/estudo observacional a diretriz, classificação de retratação como `critical`, diferenciação Brasil × Internacional, resiliência a falhas externas (HTTP `429`, `5xx`, timeout, JSON malformado), proteção SSRF, RLS/RBAC (`anon`/`reader`/`editor`/`admin`) e UI (`MonitoringConsole`), complementados por verificação real no Neon `clinbase_dev` com reexecução idempotente e preservação de `published_snapshot`.
  - **Cobertura das 29 Especialidades, Inteligência Nacional e Agendamento (Etapa 7):** testes automatizados (`tests/unit/stage7-coverage-and-brazilian-intelligence.test.tsx`) cobrindo 100% das 29 especialidades (68 clusters com `excludeTerms`), seleção seletiva de claims sem associação indiscriminada, rejeição de datas futuras corrompidas, parsers dos 4 conectores brasileiros (CONITEC, MS RSS, ANVISA Dados Abertos, OpenAlex BR), isolamento do ator `system_monitor` na migração `0009` e UI de Matriz de Cobertura + Visão Nacional, complementados por execução real no Neon `clinbase_dev` (incluindo `handleScheduledScientificMonitoring` e prova RLS de bloqueio de escrita em `diseases`).
  - **Testes Adversariais, Confiabilidade do Agendamento e Busca Publicada (Etapa 8):** suíte adversarial dedicada (`tests/unit/stage8-adversarial-and-validation.test.tsx`) cobrindo desambiguação clínica (`respiratory depression` × TDM, HAP/VAP × PAC, ASCO Próstata × Mama, ATS TB × PAC), bloqueio de promoção de estudos observacionais/diagnósticos/epidemiológicos/comentários/highlights a diretriz, diferenciação de periódico brasileiro comum vs. diretriz oficial, rebaixamento de mudança isolada de ETag/metadado ANVISA, prevenção de execuções concorrentes e fechamento garantido como `failed` em falhas inesperadas, além de busca publicada RLS (`GET /api/library/search`) e execução operacional real das 29 especialidades no Neon `clinbase_dev`.
  - **Farmacologia Oficial Brasileira, RLS 0010 e Prescrição Zero-PHI (Etapa 9):** suíte dedicada (`tests/unit/stage9-pharmacology-and-prescription.test.tsx`) cobrindo parsing CSV oficial ANVISA/CMED, conversão BRL em centavos, decomposição de apresentações, abort em cabeçalho incompatível, reconciliação `official_id_confirmed` vs. isolamento de `conflicting` e deduplicação, classificação de tarjas/alta vigilância, auditoria estática de `ENABLE/FORCE RLS` na Migration `0010` sem `SECURITY DEFINER`, separação explícita de teto CMED vs. preço comercial no catálogo e verificação de prescrição estruturada sem geração automática de doses e sem requisições `POST`/envio de PHI ao servidor — complementada por prova real de RLS via `clinbase_app` no Neon `clinbase_dev` e inspeção visual desktop/mobile.
  - **Expansão Nacional, Identidade DCB, Quarentena, Monografias e Esquemas Revisados (Etapa 10):** suíte dedicada (`tests/unit/stage10-national-pharmacology-monographs.test.tsx`) cobrindo parser oficial DCB (`buildOfficialDcbIndex`), classificação honesta de identidade (nunca declara `official_dcb_confirmed` sem lista DCB independente), quarentena explícita de conflitos ANVISA × CMED com justificativa documental, mapeamento multi-especialidade, auditoria estática da Migration `0011` (`quarantine_status`, índices `pg_trgm`, `0` `SECURITY DEFINER`), renderização segura de `<MonographSections />` e trava dupla em `<PrescriptionBuilderClient />` (bloqueio de esquemas `draft_extracted` vs. aplicação controlada somente de `clinically_reviewed` publicado com zero PHI), além de prova real de idempotência (`26.634` registros) e `FORCE RLS` no Neon `clinbase_dev` (`anon` vs. `admin`) e validação visual desktop/mobile.
