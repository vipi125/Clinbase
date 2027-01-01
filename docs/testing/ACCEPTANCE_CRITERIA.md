# Critérios de Aceitação do MVP (v0.1) — CLINBASE

**Versão:** 1.3 (Arquitetura de Referência — Cloudflare Workers + Hyperdrive + Neon PostgreSQL + Better Auth)  
*(Alinhado 1:1 com as 8 etapas do [ROADMAP.md](../product/ROADMAP.md) v1.3)*

Cada etapa só é considerada **concluída** quando todos os seus critérios objetivos forem verificados e testados.

---

## Etapa 1.1 — Setup, Identidade Visual (Proposta A), Modo Claro/Escuro, Refinamento Editorial e Shell Responsivo `[CONCLUÍDA]`
- [x] Projeto Next.js 15 + React 19 + TypeScript (`strict`) + Tailwind CSS 4 + `next-themes` rodando localmente sem erros.
- [x] Direção visual **Proposta A** aplicada e refinamento editorial anti-AI-design concluído (Ondas 1–4).
- [x] **Modo Claro e Modo Escuro** funcionais desde o início (incluindo opção Sistema), sem flash visual ao carregar e com contraste WCAG AA em ambos os temas.
- [x] Shell principal responsivo em desktop (sumário lateral permanente recolhível), tablet e celular (drawer), página inicial editorial, 4 especialidades-piloto (incluindo Urologia), rota `/documentos` e aviso legal clínico.
- [x] Lint, typecheck, testes de fumaça (`6/6`), build de produção (30 rotas) e versionamento no GitHub aprovados.

## Etapa 1.2 — Infraestrutura Cloudflare + Banco Neon (`v1.3`), Migrações, RLS, Acesso Híbrido e Better Auth
- [ ] **Runtime Cloudflare Workers (`@opennextjs/cloudflare`):** `wrangler.jsonc` configurado com `nodejs_compat`, `observability.enabled = true`, `observability.traces.enabled = true`, placement próximo a `aws-sa-east-1`, build local OpenNext validado e **zero credenciais administrativas ou `DIRECT_DATABASE_URL` no Worker**.
- [ ] **Migrações Drizzle + SQL explícito (separadas do runtime):** executam de forma limpa do zero via `DIRECT_DATABASE_URL` (`clinbase_migrator`) no ambiente independente `dev` do Neon `aws-sa-east-1` (incluindo schema `auth`, `immutable_unaccent`, `published_snapshot`, `visibility`, `CHECK` anti-ciclo, `editorial_impact_alerts`, `medication_dispensing_rules`, `medical_document_guides` e `medical_document_fields`).
- [ ] **Separação de privilégios e Better Auth:** tabelas e privilégios do Better Auth (`schema auth`) separados das tabelas clínicas; operações críticas (`signUp`, sessões, troca/reset de senha, exclusão LGPD) executando em transações próprias atômicas.
- [ ] **Hyperdrive + Transações + `FORCE RLS`:** binding principal configurado com `caching.disabled = true`; toda consulta/escrita clínica roda em `withActorTransaction()` executando `set_config('app.actor_id', ..., true)` e `set_config('app.actor_role', ..., true)` (3º parâmetro `true`) na **mesma transação** com a role `clinbase_app` (`NOBYPASSRLS`); **teste concorrente real valida ausência de vazamento entre requisições no pooling transacional**.
- [ ] **Imutabilidade garantida para a role de runtime no PostgreSQL:** trigger `BEFORE UPDATE OR DELETE` + `REVOKE UPDATE, DELETE` bloqueiam efetivamente qualquer alteração ou exclusão em `content_versions` (incluindo `published_snapshot`) sob `clinbase_app`, verificados por teste automatizado direto no banco; somente `clinical_reviewer` e `admin` podem inserir/publicar novas versões; limites frente a manutenção privilegiada e procedimento auditável documentados.
- [x] **Perfil em duas etapas, verificação de e-mail e `ActorContext`:** `getActorContext()` validando sessão Better Auth no servidor + lendo `profiles.role`; cadastro simples (`/cadastro`) seguido de personalização opcional não bloqueante (`/completar-perfil`), `/conta` ampliada e `/conta/configuracoes` por seções independentes; suporte às 7 categorias profissionais autodeclaradas (CRM opcional somente para médicos, nunca exibido como validação profissional), localização padrão (CEP com consulta assistida + preenchimento manual, UF, município, bairro), seleção múltipla livre entre todas as 18 especialidades e 7 módulos; isolamento estrito entre usuários via `FORCE RLS`; transporte de e-mail honesto (captura local autenticada em `dev`, integração pronta para provedor transacional em produção com rate-limit de reenvio).
- [x] **Testes negativos de acesso não autorizado:** chamadas HTTP diretas às APIs e testes diretos de banco como `anon` e `reader` validados (incluindo tentativa de escalação de privilégio, mass assignment e leitura/escrita de perfis de terceiros).
- [x] **Ambientes independentes e seed estrutural:** seed cadastra as 18 especialidades (todas com igual relevância estrutural; 4 áreas usadas apenas como frentes iniciais de validação de curadoria) sem nenhum dado clínico fictício; nenhuma cópia de dados reais de produção em `dev`/`staging`; fluxo de migração com aprovação manual e estratégia **Expand/Contract** aplicada (`0004`).

## Etapa 1.3 — Painel Admin (Parte 1): Especialidades, Fontes, Doenças, Protocolos e Versionamento
- [ ] CRUD de Especialidades, Fontes, Doenças (árvore hierárquica com validação anti-ciclo), Seções e Linhas Terapêuticas protegido por `ActorContext` + RBAC.
- [ ] Fluxo `draft` → `in_review` → `published` → `archived` e controle de `visibility` (`public_selected` / `authenticated_only`) funcionando.
- [ ] Bloqueio no servidor impede publicação sem ao menos 1 fonte identificável vinculada.
- [ ] Publicação gera `published_snapshot` JSONB imutável em `content_versions` preservando os IDs das versões específicas de medicamentos, apresentações, posologias e referências utilizados no momento da publicação, gravando `audit_logs`; editar item publicado não afeta a versão servida aos leitores (coberto por teste automatizado).
- [ ] Restauração de versão anterior (rollback) carrega rascunho vinculado a `restored_from_version_id`, preserva integralmente o histórico e exige nova revisão e publicação formal (`vN+1`).

## Etapa 1.4 — Painel Admin (Parte 2): Farmacologia, Regras de Receituário, Prescrições e SUS Validado
- [ ] CRUD de Medicamentos, Apresentações, Posologias (com FKs opcionais para apresentação/doença e separação de dose por administração/diária/peso/máxima), Interações, **Requisitos de prescrição e dispensação (`medication_dispensing_rules`)** e Prescrições Estruturadas (vinculáveis a doenças e linhas terapêuticas).
- [ ] Publicação de medicamento/prescrição gera `published_snapshot` coerente preservando IDs de versões específicas de medicamentos, apresentações, posologias, regras de receituário e referências; **teste automatizado confirma que atualizar um medicamento posteriormente não altera retroativamente snapshots já publicados de doenças ou prescrições**.
- [ ] Atualizar medicamento referenciado por doenças ou prescrições gera alertas rastreáveis em `editorial_impact_alerts` identificando claramente cada item dependente e sua versão publicada pendente de revisão editorial (coberto por teste automatizado); exclusão física de medicamento referenciado é bloqueada (`ON DELETE RESTRICT`).
- [ ] Enquadramento SUS só pode ser marcado como exibível quando houver fonte verificada associada.

## Etapa 1.5 — Experiência Clínica: Biblioteca, Navegação Hierárquica e Conteúdos-Piloto
- [x] Biblioteca (`/biblioteca` e `/biblioteca/[slug]`) renderiza dinamicamente as 18 especialidades cadastradas e árvores de doenças conectadas ao PostgreSQL (`HYPERDRIVE` + `FORCE RLS`), diferenciando claramente especialidades sem conteúdo publicado de conteúdos validados e retornando **HTTP `404` real** para especialidades inexistentes.
- [x] Página de Capítulo Clínico (`/biblioteca/[slug]/[diseaseSlug]` e `GET /api/library/[slug]/[diseaseSlug]`) lê exclusivamente do `published_snapshot` (seções copiáveis em texto limpo, índice lateral/recolhível, linhas terapêuticas estruturadas, metadados/versão publicada, histórico público sem dados privados, referências rastreáveis em nova aba, tratamento de snapshot inválido/falha de referências e **HTTP `404` real** para capítulos inexistentes ou não publicados).
- [x] Acesso híbrido validado: visitantes anônimos consultam conteúdos `public_selected` e recebem convite claro de cadastro gratuito em itens `authenticated_only`, sem vazamento de HTML, metadados ou API (`401`/`404`), e placeholders são bloqueados em produção.
- [x] Experiência validada com capítulo clínico real de ponta a ponta (*ICFEr*, `v1`, `public_selected`) e expansão equilibrada para as **29 especialidades cadastradas** (Primeira Onda preparada em `draft` com fontes reais verificadas, afirmações clínicas inline e avaliações brasileiras — **zero publicação automática** e zero dados fictícios exibidos como válidos).

## Etapa 1.6 — Experiência Clínica: Catálogo Farmacológico, Regras de Receituário e Prescrições Copiáveis
- [ ] Catálogo pesquisável/filtrável + Ficha Farmacológica completa (incluindo a seção **Requisitos de prescrição e dispensação** com tipo de receituário, vias, retenção, validade, limite de quantidade, notificação específica, tratamento prolongado, dados obrigatórios e versão oficial vigente do modelo) + Drawer rápido a partir de doenças e prescrições.
- [ ] Modelos regulatórios expirados (`regulatory_superseded_at`) nunca são apresentados como vigentes.
- [ ] Prescrições exibem claramente dose por administração, diária, por peso, máxima e unidade, com botões **Copiar item** e **Copiar prescrição completa** preservando 100% dos dados.
- [ ] Módulos SUS e Inteligência Econômica exibem informações **exclusivamente** quando houver fontes confiáveis e dados reais (estado transparente quando ausentes).

## Etapa 1.7 — Busca Médica Global, Favoritos, Histórico e Prontidão do Núcleo MVP
- [ ] Busca global (`Ctrl+K` + barra superior) priorizando correspondência exata, agrupada por categorias (Doenças, Medicamentos, Princípios ativos, Nomes comerciais, Protocolos, Prescrições).
- [ ] Suporte testado a **siglas ambíguas** (retornando todos os significados cadastrados com desambiguação), sinônimos/termos populares, acentos, erros de digitação e diferenciação explícita entre princípio ativo e nome comercial.
- [ ] Filtragem de visibilidade validada na busca (`anon` vê apenas `public_selected`; autenticado vê todos os publicados).
- [ ] Favoritos e histórico de consultas (com limpeza sob demanda) funcionando para usuários autenticados.
- [ ] Suíte completa (unitários, integração de busca/segurança/APIs diretas e E2E em desktop/mobile nos modos claro e escuro) executada e aprovada.

## Etapa 1.8 — Módulo 08: Documentos e Formulários Médicos
- [ ] Aba **Documentos médicos** posicionada na navegação principal logo após Prescrições, com busca própria e as 4 áreas organizadas (Receituários, Atestados/Declarações, Laudos/CEAF/LME e Relatório Judicial separados, e Declaração de Óbito).
- [ ] Painel `/admin/documentos` publicando guias e campos via `published_snapshot` imutável com fonte normativa obrigatória (ANVISA, CFM nº 2.381/2024, MS/LME/CEAF, Manual da DO) e controle de vigência (`regulatory_effective_from` / `regulatory_superseded_at`).
- [ ] Cada documento oferece **Modo de Aprendizagem** e **Modo de Preenchimento** funcional.
- [ ] **Garantia Zero PHI comprovada por teste automatizado:** dados digitados pelo profissional no Modo de Preenchimento permanecem 100% no navegador (zero requisições de gravação de dados de pacientes ao servidor).
- [ ] Documentos oficiais controlados (`is_official_controlled_form = true`, como DO e receituários controlados) exibem aviso e link/referência oficial vigente sem gerar PDFs informais substitutivos; Declaração de Óbito exibe trava permanente contra assinatura em branco e nunca sugere causas de morte sem fundamentação clínica.

### Inteligência Científica, Evidências, Algoritmos e Integração SUS
- [ ] Todas as 29 especialidades médicas cadastradas possuem cobertura de organizações científicas verificadas ou com status documental real registrado em `source_verification_logs` (append-only, `UPDATE`/`DELETE` bloqueados no PostgreSQL).
- [ ] Referências exibem formatação **ABNT (NBR 6023)** e **Vancouver (ICMJE)** com botões de cópia, identificadores (DOI/PMID/PMCID/NCT), localização exata/parcial/não verificada e data de **última verificação documental** separada da revisão clínica.
- [ ] Verificação documental de URLs bloqueia vetores SSRF (localhost, loopback, IPs privados e esquemas não HTTP(S)) e sinaliza retratações/falhas no monitoramento sem alterar automaticamente capítulos publicados.
- [ ] Camada de **Aplicabilidade Brasileira** distingue explicitamente os 8 estados de alinhamento, exibindo avisos oficiais sem confundir registro ANVISA, incorporação SUS/CONITEC e disponibilidade imediata; RENAME pública exibe apenas registros com `verification_status = 'verified'`.
- [ ] Visualizador de **Algoritmos/Fluxogramas** oferece zoom, bloqueia impressão quando `allow_download_print = false` e exibe obrigatoriamente `"Adaptação editorial CLINBASE — não é reprodução oficial do documento original."` para adaptações editoriais.
- [ ] Afirmações rastreáveis, aplicabilidade brasileira e algoritmos revisados são congelados no `published_snapshot` ao publicar o capítulo e protegidos por `FORCE ROW LEVEL SECURITY` nas 9 tabelas da migração `0006`.
- [ ] Painel `/admin/fontes` gerencia o catálogo de organizações, periódicos e bases científicas com filtros por especialidade, categoria, país/escopo e status documental, exibe indicadores reais (incluindo especialidades com cobertura < 3 fontes sem percentuais inventados), consulta histórico imutável de verificações e permite desativar/reativar organizações e fontes sem excluir histórico.
- [x] Recomendações clínicas vinculadas a uma seção (`clinical_claims.section_id`) são exibidas **inline** na respectiva seção do capítulo publicado e na pré-visualização editorial (`ChapterClaimCard`), trazendo **Fundamentação científica** (diretriz, instituição, versão/ano, classificação original, página/seção exatas, cópia ABNT/Vancouver, última verificação e alerta de atualização posterior) lado a lado com **Aplicabilidade no Brasil** vinculada à própria afirmação (documento nacional correspondente, ANVISA, SUS e divergências).
- [x] Painel editorial (`/admin/biblioteca` e `/admin/biblioteca/doencas`) expõe os **12 indicadores objetivos de maturidade científica** para as **29 especialidades** (sem pontuação global artificial e sem regra automática de 5 anos para obsolescência): fontes cadastradas/verificadas/vigentes, afirmações com/sem fonte, localizações `exact`/`partial`/`unverified`, aplicabilidade brasileira fundamentada vs. pendente, atualizações identificadas (`superseded`/`retracted`/eventos de monitoramento) e estágio explícito de revisão clínica humana.
- [x] **Consolidação da Qualidade Científica (Etapa 4):** guardas executáveis no servidor exigem localizador estruturado para `precision = 'exact'`, documento nacional brasileiro específico e ativo para `alignment_status = 'aligned'` e justificativa documental para `divergent`; substituições formais de fontes (`markSourceSuperseded`) gravam `source_verification_logs` + `scientific_monitoring_events` sem alterar snapshots publicados nem publicar rascunhos automaticamente.
