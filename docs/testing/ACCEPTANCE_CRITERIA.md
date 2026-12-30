# Critérios de Aceitação do MVP (v0.1) — CLINBASE

**Versão:** 1.2.1 (Revisão de Escopo — Urologia, Regras de Receituário e Módulo 08)  
*(Alinhado 1:1 com as 8 etapas do [ROADMAP.md](../product/ROADMAP.md) v1.2.1)*

Cada etapa só é considerada **concluída** quando todos os seus critérios objetivos forem verificados e testados.

---

## Etapa 1.1 — Setup, Identidade Visual (Proposta A), Modo Claro/Escuro e Shell Responsivo
- [ ] Projeto Next.js + TypeScript (`strict`) + Tailwind CSS + `next-themes` rodando localmente sem erros (exigindo apenas Node.js LTS no ambiente local; Git local não é pré-requisito para esta etapa).
- [ ] Direção visual **Proposta A** aplicada (wordmark `CLINBASE` + símbolo modular refinável, azul-petróleo profundo, verde-azulado, branco e cinzas frios).
- [ ] **Modo Claro e Modo Escuro** funcionais desde o início (incluindo opção Sistema), sem flash visual ao carregar e com contraste WCAG AA em ambos os temas.
- [ ] Shell principal responsivo em desktop (sumário lateral permanente recolhível), tablet e celular (drawer), com página inicial e aviso legal clínico.
- [ ] Lint, typecheck e testes de fumaça aprovados.

## Etapa 1.2 — Banco de Dados (v1.2.1), Migrações, RLS, Acesso Híbrido e Autenticação
- [ ] Migrações Drizzle/SQL executam de forma limpa do zero no PostgreSQL/Supabase (incluindo `immutable_unaccent`, `published_snapshot`, `visibility`, `CHECK` anti-ciclo, `editorial_impact_alerts`, `medication_dispensing_rules`, `medical_document_guides` e `medical_document_fields`).
- [ ] **Imutabilidade garantida no PostgreSQL:** trigger `BEFORE UPDATE OR DELETE` e permissões bloqueiam efetivamente qualquer `UPDATE` ou `DELETE` em `content_versions` (incluindo `published_snapshot`), verificados por teste automatizado direto no banco.
- [ ] Conexão da aplicação configurada via Supavisor (Transaction Pooler) e migrações via conexão direta.
- [ ] Matriz de políticas RLS + trigger de proteção de `profiles.role` ativas e validadas.
- [ ] Camada `ActorContext` implementada no servidor; cadastro/login gratuitos funcionando com perfil de **autodeclaração** (`estudante | interno | residente | médico`, nunca exibida como verificação profissional), UF/município e tema.
- [ ] Testes negativos de acesso não autorizado (chamadas diretas às APIs e PostgREST como `anon` e `reader`) aprovados.
- [ ] Seed estrutural cadastra as 18 especialidades (incluindo Urologia) sem nenhum dado clínico fictício apresentado como válido.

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
- [ ] Sumário lateral renderiza dinamicamente especialidades e árvores de doenças, diferenciando claramente especialidades cadastradas sem conteúdo publicado (em preparação) de conteúdos validados e publicados.
- [ ] Página de Doença lê exclusivamente do `published_snapshot` (blocos copiáveis, índice interno, linhas terapêuticas, selo editorial, histórico de alterações e referências).
- [ ] Acesso híbrido validado: visitantes anônimos consultam conteúdos `public_selected` e recebem convite claro de cadastro gratuito em itens `authenticated_only`.
- [ ] Experiência validada com conteúdos-piloto de **Cardiologia, Clínica Médica, Emergência e Urologia** (sem limitar a arquitetura às 4 especialidades e sem nenhum dado fictício exibido como válido).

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
