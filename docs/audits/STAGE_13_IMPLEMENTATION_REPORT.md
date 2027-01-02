# CLINBASE — ETAPA 13: RELATÓRIO DE IMPLEMENTAÇÃO
## Painel Editorial de Farmacologia, Revisão Clínica e Resolução de Quarentena

**Data:** `02/01/2027` (`America/Sao_Paulo`, UTC-3)  
**Branch:** `main`  
**Commit base preservado:** `0fd0d48fb0f0bec7c9a0b7adae61e4cfd16846df` (`0fd0d48`, Etapa 12C-B)  
**Banco conectado e validado:** `clinbase_dev` (Neon PostgreSQL, role `clinbase_app`, 13 migrations `0000`–`0012` — **nenhuma nova migration foi necessária**)  
**Operações remotas/produção:** Nenhuma (`git push`, `merge`, `deploy`, ingestão RENAME 2026/CMED/DCB e publicação automática **não executados**).

---

## 1. Resumo Executivo

A Etapa 13 entregou a camada operacional humana que faltava para o núcleo farmacológico da CLINBASE (`BL-05`): um painel editorial completo em `/admin/medicamentos`, telas dedicadas de revisão e impacto pré-publicação em `/admin/medicamentos/[id]`, e a evolução do console de quarentena em `/admin/sus` para resolução humana auditável.

Todas as operações operam sob a infraestrutura existente (Zero migrations adicionais, `40/40` tabelas `public` com `ENABLE + FORCE RLS`, `0` funções `SECURITY DEFINER`, `ActorContext` verificado no servidor, controle otimista de concorrência com `SELECT ... FOR UPDATE`, snapshots imutáveis em `content_versions` e trilha append-only em `audit_logs`).

**Nenhuma monografia, posologia, interação ou quarentena foi publicada ou modificada de forma persistente no banco `clinbase_dev`** — todos os testes de escrita real no PostgreSQL foram executados dentro de transações explícitas encerradas com `ROLLBACK`.

---

## 2. Matriz Honesta de Maturidade (Diferenciação Obrigatória)

| Dimensão | Status | Evidência Objetiva |
| --- | :---: | --- |
| **Implementado** | Sim | Regras determinísticas, serviço editorial/quarentena, 7 rotas API `/api/admin/*`, páginas `/admin/medicamentos`, `/admin/medicamentos/[id]`, `/admin/sus` e navegação em `AdminNav`/`/admin`. |
| **Testado automaticamente** | Sim | `npm run qa:gate` (5/5 etapas; Vitest **30/30 arquivos, 220/220 testes** incluindo `tests/unit/stage13-pharmacology-editorial.test.tsx`) + `npm run build` (`next build`). |
| **Validado em PostgreSQL real (`clinbase_dev`)** | Sim | `npm run qa:db-live` (8/8 checks) + bateria transacional real (`BEGIN ... ROLLBACK`) comprovando `approve → publish` com `content_versions`, imutabilidade de snapshot, isolamento pós-publicação da migration `0012` para `anon`, bloqueio RLS de `editor` na quarentena, preservação dos `2.257` ingredientes, rejeição de RENAME em `F-07` e guarda `IECA + ARNI`. |
| **Testado em navegador real (`localhost:3000`)** | Sim | Subagente `browser` testou: (a) `anon` redirecionado para `/entrar` e HTTP `401` nas APIs; (b) usuário `reader` bloqueado com `Acesso restrito · 403` na UI e HTTP `403` nas APIs; (c) usuário `clinical_reviewer` temporário (removido ao final) validando `/admin/medicamentos` (KPIs, filtro, abas F-07/Interações/Histórico), `/admin/medicamentos/[id]` (prévia de impacto, aprovação distinta de publicação), `/admin/sus` (busca `167250010` e `101070216`, sugestões investigativas) e viewport mobile `390×844` sem overflow horizontal. |
| **Aprovado clinicamente** | **Não** | Nenhuma das 21 monografias, 19 posologias ou 12 interações recebeu aprovação médica/farmacêutica humana real nesta etapa. |
| **Publicado** | **Não** | `0/21` monografias publicadas, `0/19` posologias `clinically_reviewed`, `0/12` interações publicadas e `137/137` itens de quarentena preservados para auditoria humana real. |

---

## 3. Funcionalidades e Fluxos Editoriais Implementados

1. **Painel de Farmacologia (`/admin/medicamentos` + `GET /api/admin/medications`):**
   - KPIs reais calculados do PostgreSQL: total de monografias (por estado: rascunho, em revisão, aprovadas, publicadas, rejeitadas), posologias pendentes (com destaque `F-07`), interações pendentes, fontes incompletas, registros em quarentena e pendências críticas.
   - Filtros combináveis: busca textual (medicamento, princípio ativo, indicação), status editorial, classe terapêutica, especialidade, fonte vinculada (incluindo *"Sem fonte vinculada"*), presença de pendência e data da última revisão.
   - Navegação por abas: **Monografias**, **Posologias / F-07**, **Interações**, **Fontes** e **Pendências e Histórico**.
2. **Revisão de Monografias e Prévia de Impacto (`/admin/medicamentos/[id]` + `GET/POST /api/admin/medications/[id](/workflow)`):**
   - Leitura clínica limpa de todos os campos existentes sem fabricar dados vazios.
   - **Prévia de impacto e verificação de integridade pré-publicação:** bloqueia aprovação/publicação quando houver pendências críticas (ausência de indicações/contraindicações/classe, ausência de fonte ativa não retratada, fonte retratada/superada, princípio ativo `conflicting`), exibe versão anterior, capítulos clínicos afetados e declara explicitamente quantas posologias/interações filhas permanecem retidas (sem auto-publicação).
   - **Aprovação distinta de publicação:** `approve` move para `monograph_workflow_stage = 'approved'` mantendo `editorial_status = 'in_review'`; somente `publish` (com `changeSummary` + confirmação explícita) cria snapshot imutável em `content_versions` (`entity_type = 'medication'`) e atualiza `published_version_id`.
   - Ações: `save_draft`, `submit_review`, `approve`, `request_changes`, `reject`, `publish` — todas com justificativa, controle de concorrência (`FOR UPDATE` + `expectedUpdatedAt` → `409`) e auditoria em `audit_logs`.
3. **Revisão de Posologias — Prioridade `F-07` (`POST /api/admin/medications/dosages/[id]/review`):**
   - Recupera e exibe a fonte anterior removida e o motivo da pendência a partir de `audit_logs` (para revisores/admin).
   - Validação estrita: **rejeita RENAME** como fonte suficiente para posologia (`422 RENAME_INSUFFICIENT_FOR_CLINICAL_VALIDATION`), rejeita fontes inativas/retratadas/superadas, exige URL/DOI/PMID, página/seção exata (bloqueia placeholders `[PENDENTE]`), confirmação explícita de correspondência clínica e justificativa.
   - Ações: `confirm_source`, `replace_source`, `keep_pending`, `reject`, `request_re_review`, sem reatribuir automaticamente nenhuma das 7 fontes removidas.
4. **Revisão de Interações Medicamentosas (`POST /api/admin/medications/interactions/[id]/review`):**
   - Integrada ao matcher estruturado da Etapa 12C-A (`buildPharmacologicalComposition`), diferenciando explicitamente **Interação confirmada e publicada**, **Regra editorial de classe** e **Candidato ainda não validado**, com aviso permanente de que ausência de interação cadastrada não significa ausência de risco.
   - **Regra especial IECA + ARNI (washout 36h):** destacada visualmente e protegida no servidor (exige fonte primária não-RENAME, localização exata, aprovação clínica prévia e publicação separada).
   - Ações: `save_association`, `submit_review`, `approve`, `request_changes`, `reject`, `publish`.
5. **Resolução Auditável de Quarentena (`/admin/sus` + `GET /api/admin/sus/quarantine` + `POST /api/admin/sus/quarantine/[id]/resolve`):**
   - Lista filtrável por status (`quarantined`, `resolved_confirmed`, `resolved_rejected`, `all`) e busca (reg. 9d, produto, titular, substância, motivo).
   - Exibe todos os identificadores regulatórios (`id`, `reg9`, `reg13`, `GGREM`, `cmedCompetence`), `regulatory_history` e possíveis correspondências (estritamente como sugestão investigativa, nunca fusão ou confirmação automática).
   - Ações restritas a `clinical_reviewer` e `admin` (enforced em código + `FORCE RLS`): `confirm_match`, `reject_match`, `keep_quarantined`, `request_investigation`, `link_existing_ingredient`. Rejeita justificativas baseadas apenas em similaridade textual (`422 TEXT_SIMILARITY_NOT_ALLOWED`), grava `regulatory_history` (`origin: "human_review"`) e `audit_logs`, e jamais apaga ou funde registros de `active_ingredients` (preservando os `6` pares de associações invertidas e `77` grupos de sais).

---

## 4. Permissões, Segurança e Ajustes Pós-Validação em Navegador

- **Matriz RBAC + RLS efetiva:**
  - `anon`: redirecionado para `/entrar` nas páginas `/admin/*`; HTTP `401` nas APIs `/api/admin/*`; `0` rascunhos/quarentenas visíveis no banco.
  - `reader`: `AdminAccessDenied` (`403`) nas páginas `/admin/*`; HTTP `403` nas APIs `/api/admin/*`; `0` rascunhos/quarentenas visíveis no banco.
  - `editor`: consulta `/admin/medicamentos` e `/admin/sus`, pode salvar rascunhos não publicados, enviar para revisão e registrar `keep_pending`/`request_re_review`, mas é **bloqueado (HTTP 403 + RLS)** de aprovar, rejeitar, publicar, confirmar fontes F-07, ler `audit_logs` ou resolver quarentena.
  - `clinical_reviewer` / `admin`: acesso completo aos fluxos de revisão, aprovação, publicação de snapshots imutáveis, resolução de quarentena e consulta de `audit_logs`.
- **Correções cirúrgicas aplicadas após a validação interativa em navegador:**
  1. Prefixo `[RENAME — INSUFICIENTE] ` posicionado no início dos rótulos `<option>` do seletor de fontes para evitar truncamento em títulos longos.
  2. Substituição de `Promise.all` sobre o mesmo `pg.Client` dentro de `withActorTransaction` por chamadas `await` sequenciais em `pharmacology-editorial-service.ts`, eliminando o aviso `DeprecationWarning` do `pg` v8/v9.

---

## 5. Riscos Residuais e Próxima Etapa Recomendada

- **Pendências clínicas humanas (não automatizáveis):** revisão médica/farmacêutica real das `21` monografias, vínculo das `7` fontes primárias ausentes (`F-07`, após cadastro das diretrizes de HAS, FA e Gestação em `/admin/fontes`), validação das `12` interações (incluindo IECA + ARNI) e triagem documental dos `137` itens em quarentena.
- **Pendência regulatória (`BL-03` / Etapa 12D):** atualização para **RENAME 2026**, **CMED vigente**, **Lista DCB consolidada (RDC nº 955/2024)** e tratamento controlado das `6` associações invertidas (`F-12`).
- **Observação menor de hidratação no cabeçalho:** `SessionAccountControl` exibe brevemente `"Entrar"` durante o SSR antes de hidratar o nome do usuário no cliente (comportamento pré-existente fora do escopo da Etapa 13; não compromete segurança server-side).
