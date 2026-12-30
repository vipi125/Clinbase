# Arquitetura de Sistema — CLINBASE

**Versão:** 1.2.1 (Revisão de Escopo — Urologia, Regras de Receituário e Módulo 08)  
**Status:** Etapa 1.1 concluída; revisão documental de escopo consolidada antes do início da Etapa 1.2  

---

## 1. Diagnóstico do Ambiente Atual

Na inspeção do ambiente local realizada em `2026-12-26`:
- **Workspace definitivo confirmado:** `C:\Users\Fernando\.gemini\antigravity\scratch\clinbase` (todos os 15 arquivos em `/docs` preservados; projeto greenfield, sem código de aplicação criado ainda).
- **Pré-requisitos locais (instalação manual pelo fundador antes da Etapa 1.1):** Apenas **Node.js (LTS)** é necessário para iniciar a Etapa 1.1 e visualizar a interface localmente (Git local não é obrigatório para iniciar a Etapa 1.1). A partir da Etapa 1.2 será necessário um projeto no Supabase.
- **Recomendação de caminho definitivo antes do `npm install`:** Mover a pasta `clinbase` para fora do diretório temporário `scratch` — recomendação: `C:\Projetos\clinbase` (caminho curto, sem espaços ou acentos, ideal para `node_modules` no Windows).

---

## 2. Princípios Arquiteturais `[Fundador]` + `[Proposta Técnica]`

1. **Baixo custo inicial sem comprometer segurança ou crescimento:** Começar enxuto, evitando serviços redundantes, mas mantendo fronteiras técnicas limpas e backups reais em produção.
2. **Independência entre conteúdo e interface:** Todo conhecimento clínico reside no PostgreSQL e é servido exclusivamente via camada de domínio/serviços (`src/domain` e `src/services`), nunca acoplado a componentes React.
3. **Integridade de versões clínicas (`published_snapshot`):** Leitores sempre visualizam um estado coerente e imutável publicado; rascunhos em edição nunca contaminam o conteúdo em produção.
4. **Defesa em profundidade real (nunca confiar apenas na UI):** Nenhuma operação é considerada segura apenas porque um botão ou rota não aparece na interface; validação obrigatória via `ActorContext` no servidor + **Row Level Security (RLS)** no Supabase.
5. **Extensibilidade sem reconstrução:** Especialidades dinâmicas, mecanismo de busca encapsulado (`SearchProvider`) e tabelas preparadas para SUS oficial, preços regionais e futuro monitoramento assistido por IA.

---

## 3. Stack Técnica Confirmada (v1.2) `[Fundador]` + `[Proposta Técnica]`

> **Regra de governança tecnológica `[Fundador]`:** Nenhuma tecnologia abaixo será trocada sem apresentação prévia de justificativa técnica, comparativo de vantagens/desvantagens e impacto nos custos.

- **Aplicação Web e Backend:** **Next.js (App Router) + React + TypeScript (`strict`) + Tailwind CSS + shadcn/ui (Radix UI) + `next-themes`** (tema claro/escuro/sistema sem flash visual — custo zero).
- **Banco de Dados, Auth e Storage:** **PostgreSQL gerenciado via Supabase** + **Supabase Auth** + **Supabase Storage** + **Supavisor (Connection Pooler — Transaction Mode, porta 6543)** nativo do Supabase para estabilidade em ambiente serverless (conexão direta usada apenas nas migrações CLI).
- **ORM e Migrações:** **Drizzle ORM + Migrações SQL explícitas** (permite usar `immutable_unaccent`, `tsvector`, `pg_trgm`, constraints `CHECK`, políticas RLS e CTEs recursivas sem atrito).
- **Busca Global (MVP):** **PostgreSQL Híbrido** (`portuguese` + `simple` + `immutable_unaccent` + `exact_aliases` GIN + `pg_trgm`) encapsulado atrás da interface `SearchProvider`.
- **Painel Administrativo:** Próprio em `/admin`, construído dentro do mesmo monólito modular e protegido por `ActorContext` + RBAC.

---

## 4. Diagrama de Arquitetura de Alto Nível

```mermaid
flowchart TB
    subgraph Client["Navegador (Desktop / Tablet / Celular — Claro & Escuro)"]
        PublicUI["Consulta Pública (public_selected)"]
        AuthUI["Área Autenticada (Favoritos, Histórico, Perfil)"]
        AdminUI["Painel Editorial /admin"]
    end

    subgraph Server["Camada de Aplicação (Next.js Server)"]
        AuthGuard["Validação de Sessão Supabase Auth -> ActorContext"]
        Services["Camada de Serviços (src/services) — RBAC & Zod"]
        EditorialSvc["Motor Editorial (published_snapshot + Rollback + Impacto Cruzado)"]
        SearchSvc["SearchProvider (Busca Médica Híbrida)"]
    end

    subgraph Data["Supabase (PostgreSQL + Auth + Storage + Supavisor)"]
        Auth["Supabase Auth (JWT / Cookies HttpOnly)"]
        Pooler["Supavisor Transaction Pooler (porta 6543)"]
        PG[("PostgreSQL + RLS\n(Tabelas Normalizadas + content_versions.published_snapshot + search_documents)")]
        Storage["Supabase Storage"]
    end

    subgraph Future["Fases Futuras (Desacopladas)"]
        GovJobs["Fase 2: Pipelines Oficiais (RENAME/CONITEC/ANVISA/CMED)"]
        EconAPI["Fase 3: Provedor Autorizado de Preços Regionais"]
        AIReview["Fase 4: IA Copiloto (Apenas Sugestões na Fila de Revisão)"]
    end

    PublicUI --> AuthGuard
    AuthUI --> AuthGuard
    AdminUI --> AuthGuard
    AuthGuard --> Auth
    AuthGuard --> Services
    Services --> EditorialSvc
    Services --> SearchSvc
    Services --> Pooler
    EditorialSvc --> Pooler
    SearchSvc --> Pooler
    Pooler --> PG
    Services --> Storage

    GovJobs -.-> EditorialSvc
    EconAPI -.-> PG
    AIReview -. "nunca publica direto" .-> EditorialSvc
```

---

## 5. Versionamento Clínico, `published_snapshot` e Vínculos Cruzados

### 5.1 Estratégia de Snapshot Imutável (`published_snapshot`)
Para manter o MVP enxuto **e** garantir integridade absoluta do conteúdo clínico estruturado:
- As tabelas normalizadas (`diseases`, `disease_sections`, `therapeutic_lines`, `medications`, `medication_presentations`, `medication_dosages`, `medication_interactions`, `prescription_templates`, `prescription_items`, `medication_sus_status`, `content_sources`) representam o **espaço de trabalho editorial (rascunho estruturado)** e mantêm integridade referencial rigorosa para buscas, relacionamentos e validações.
- No instante da publicação formal (`clinical_reviewer` ou `admin`), o serviço `EditorialService.publish()` executa uma **transação atômica** que:
  1. Valida pré-requisitos obrigatórios (≥ 1 fonte identificável em `content_sources`, data, revisão humana, campos posológicos válidos).
  2. Monta um **JSON estruturado imutável (`published_snapshot`)** versionado por `snapshot_schema_version`, contendo o estado completo e coerente da entidade naquele instante:
     - **Doença:** metadados + especialidade + hierarquia + todas as `disease_sections` ordenadas + `therapeutic_lines` (com resumo dos medicamentos vinculados) + prescrições relacionadas (resumo + IDs) + todas as referências resolvidas (título, instituição, ano, URL, detalhe da citação).
     - **Medicamento:** ficha completa + todas as `medication_presentations` + todas as `medication_dosages` (com ajustes renal/hepático, gestação/lactação e monitoramento) + `medication_interactions` + **`medication_dispensing_rules` (requisitos de prescrição e dispensação com vigência regulatória)** + enquadramento SUS validado (se houver) + todas as referências resolvidas.
     - **Prescrição:** cabeçalho/contexto/população + todos os `prescription_items` completos (com nome, apresentação, concentração, doses por administração/diária/peso/máxima, via, frequência, duração, quantidade, orientações e ID/versão do medicamento referenciado) + referências resolvidas.
     - **Documento Médico (Módulo 08):** guia completo do Modo de Aprendizagem + definição estruturada de `medical_document_fields` + versão oficial vigente (`official_template_version`, `regulatory_effective_from`, `official_template_url`) + travas regulatórias (`is_official_controlled_form`, `mandatory_safety_notice`) + referências resolvidas.
  3. Grava novo registro em `content_versions` (`UNIQUE (entity_type, entity_id, version_number)`), atualiza `published_version_id`, limpa `has_unpublished_changes = false`, reindexa `search_documents` e registra em `audit_logs`.
- **Leitura pública/clínica:** Páginas clínicas renderizam **exclusivamente** a partir do `published_snapshot` apontado por `published_version_id`. Assim, editar um rascunho no `/admin` **nunca** altera nem derruba o conteúdo publicado no ar.

### 5.2 Tratamento de Vínculos Cruzados (Quando um Medicamento Referenciado Muda)
Um medicamento (`medication_id`) pode ser referenciado por dezenas de doenças (`therapeutic_line_medications`) e prescrições (`prescription_items`). Para equilibrar **segurança atualizada** com **integridade histórica**:
1. **Navegação ao vivo para a ficha farmacológica:** Ao clicar em um medicamento dentro de uma doença ou prescrição, o usuário sempre abre a **última versão publicada** da ficha farmacológica daquele `medication_id` (garantindo que contraindicações, alertas da ANVISA ou ajustes renais recém-revisados estejam sempre visíveis).
2. **Integridade histórica preservada:** O `published_snapshot` da doença/prescrição guarda `medication_id`, `medication_version_at_publish` e os dados exatos da prescrição/item válidos no momento em que aquela doença/prescrição foi aprovada.
3. **Detecção automática de impacto editorial (Alerta Cruzado):** Sempre que um medicamento sofre nova publicação (ex.: mudança de dose máxima, contraindicação, retirada de apresentação ou alteração de SUS), o `EditorialService` consulta todas as `therapeutic_line_medications` e `prescription_items` ligadas àquele `medication_id` e cria automaticamente **alertas de revisão de impacto** (`editorial_impact_alerts` ou flag de pendência na fila do `/admin`), indicando aos revisores quais doenças e prescrições dependem daquele fármaco e precisam ser conferidas.
4. **Proteção referencial:** Medicamentos referenciados por linhas terapêuticas ou prescrições publicadas **não podem ser excluídos fisicamente** (`ON DELETE RESTRICT`); devem ser arquivados (`archived`) após revisão dos itens dependentes.

### 5.3 Restauração de Versão Anterior (Rollback Controlado)
- Restaurar uma versão anterior `vK` **nunca sobrescreve** `vK` nem apaga versões posteriores (`vK+1 ... vN`).
- O fluxo obrigatório é:
  1. Um `editor`, `clinical_reviewer` ou `admin` seleciona `vK` e aciona **"Carregar versão para rascunho de restauração"**.
  2. O sistema popula o rascunho estruturado com os dados de `vK` (validando se todos os `medication_id` e `source_id` ainda existem ou sinalizando itens arquivados), marca `restored_from_version_id = vK.id` e mantém `vN` intacta no ar.
  3. O rascunho restaurado passa obrigatoriamente por **revisão clínica (`in_review`)**, justificativa (`change_summary`) e **publicação formal** por `clinical_reviewer` ou `admin`, gerando uma nova versão imutável **`vN+1`**.

---

## 6. Segurança, `ActorContext`, RLS e Proteção de APIs

> **Regra fundamental `[Fundador]`:** Nenhuma operação é considerada segura apenas porque a interface (UI) oculta o botão ou redireciona a rota. Toda garantia de segurança deve operar no servidor e no banco de dados.

### 6.1 Obtenção e Validação do `ActorContext` (Servidor)
1. Toda Server Action, Route Handler (`/api/*`) e função de leitura/escrita em `src/services` recebe um objeto **`ActorContext`** construído **exclusivamente no servidor** via `getActorContext()`:
   - Lê e valida o token de sessão nos cookies `HttpOnly` usando `supabase.auth.getUser()` (nunca `getSession()` isoladamente, pois `getUser()` revalida a autenticidade do JWT junto ao servidor de autenticação do Supabase).
   - Se não houver sessão válida, retorna `{ kind: 'anonymous', userId: null, role: 'anon' }`.
   - Se autenticado, consulta a tabela `profiles` no PostgreSQL (fonte única da verdade para `role`) e retorna `{ kind: 'authenticated', userId, role, isActive }`.
2. **Proibição absoluta:** `role`, `userId` ou flags administrativas **jamais** são lidos de `req.body`, query strings, headers customizados do cliente ou claims mutáveis de `user_metadata`.

### 6.2 Proteção das Operações Administrativas
- **Camada 1 (Guard de entrada):** Layout `/admin` e middleware verificam `ActorContext` antes de renderizar páginas administrativas.
- **Camada 2 (Autorização na camada de serviço):** Cada método em `src/services/admin/*` exige explicitamente o conjunto mínimo de papéis permitidos (ex.: `requireRole(actor, ['clinical_reviewer', 'admin'])` para `publish()` e `archive()`; `requireRole(actor, ['admin'])` para alteração de papéis).
- **Camada 3 (Validação de payload):** Todos os inputs passam por esquemas **Zod** estritos no servidor com listas explícitas de campos permitidos (*allow-list*), impedindo *mass assignment* (ex.: um usuário enviar `{ role: 'admin' }` na atualização do próprio perfil).
- **Camada 4 (Auditoria):** Toda mutação administrativa e alteração de papel registra `actor_id`, `action`, `entity_type`, `entity_id`, `metadata` e timestamp em `audit_logs` (append-only).

### 6.3 Prevenção de Alteração Indevida de Papéis e Permissões
- **No banco (RLS + Trigger):**
  - Política `UPDATE` em `profiles` permite que um usuário edite apenas o próprio registro (`auth.uid() = id`) **E** uma trigger `BEFORE UPDATE ON profiles` bloqueia qualquer alteração na coluna `role` caso o executor não seja um administrador autorizado (ou exige que a alteração de `role` ocorra exclusivamente via serviço administrativo auditado).
  - Apenas usuários com papel `admin` podem alterar o `role` de outro usuário, com proteção adicional impedindo que o último `admin` ativo rebaixe a si mesmo (evitando lockout).
- **Separando Drizzle (Servidor) de PostgREST (API pública do Supabase):**
  - Como o Drizzle conecta ao PostgreSQL com credencial de servidor (que bypassa RLS por padrão), **nenhum componente de UI chama Drizzle diretamente** — todo acesso passa por `src/services` com `ActorContext` obrigatório.
  - Em paralelo, as políticas **RLS do Supabase** permanecem habilitadas e rigorosamente configuradas em **todas as tabelas** do schema `public`, garantindo que chamadas diretas à API REST do Supabase (`https://<projeto>.supabase.co/rest/v1/...` usando a chave `anon` ou o JWT de um usuário `reader`) recebam bloqueio total para rascunhos, tabelas editoriais, `audit_logs` e dados de terceiros.

### 6.4 Proteção dos Dados dos Usuários (LGPD) e Garantia Zero PHI no Modo de Preenchimento
- **Zero dados de pacientes (PHI) no servidor:** Nem o núcleo clínico nem o **Módulo 08 (Documentos Médicos)** enviam ou armazenam dados identificáveis de pacientes no backend.
- **Arquitetura do Modo de Preenchimento (100% client-side):** Quando o profissional preenche um rascunho de documento (atestado, LME, relatório médico para demanda judicial, etc.), todos os campos informados ficam exclusivamente em estado efêmero na memória do navegador para pré-visualização, cópia ou impressão local — zero requisições de gravação (`POST`/`PUT`) contendo dados de pacientes, com limpeza automática ao sair da página e aviso explícito de privacidade.
- Dados pessoais do usuário (nome, e-mail, categoria autodeclarada, UF/município, favoritos, histórico) isolados por `user_id = auth.uid()` tanto no RLS quanto nos serviços.
- Sessões protegidas com cookies `HttpOnly`, `Secure` e `SameSite=Lax`, TLS obrigatório em trânsito e criptografia em repouso gerenciada pelo Supabase.
- Sanitização estrita na renderização de Markdown (`rehype-sanitize`), cabeçalhos HTTP de segurança (CSP, `X-Content-Type-Options`, `Referrer-Policy`) e rate limiting nas rotas de autenticação e busca.

### 6.5 Como Serão Testados Acessos Não Autorizados
Na suíte automatizada de testes (ver [TEST_STRATEGY.md](../testing/TEST_STRATEGY.md)):
- Testes de integração disparando **chamadas HTTP diretas** contra `/api/*`, Server Actions e endpoints REST do Supabase simulando 4 perfis: `anon`, `reader`, `editor` e `clinical_reviewer`.
- Cenários obrigatórios: `anon` tentando ler `authenticated_only` ou `draft`; `reader` tentando criar/editar/publicar conteúdo; `editor` tentando publicar sem ser revisor; `reader` tentando alterar seu próprio `profiles.role` para `admin` via payload direto ou PostgREST; usuário A tentando ler ou apagar favoritos/histórico do usuário B.

---

## 7. Arquitetura da Busca Médica Global (Híbrida e Extensível)

### 7.1 Estratégia Técnica no PostgreSQL (MVP)
- **Função auxiliar `immutable_unaccent(text)`:** Criada via migração SQL para permitir indexação performática sem erro do PostgreSQL.
- **Tabela derivada `search_documents`** atualizada transacionalmente na publicação de qualquer entidade, contendo:
  - `exact_aliases` (`text[]`, normalizados em minúsculas sem acento, índice `GIN`) — armazena siglas (`ic`, `ira`, `iam`, `bav`, `has`, `dpoc`), códigos CID-10 e correspondências exatas prioritárias.
  - `popular_terms` (`text[]`) — termos populares e leigos úteis (ex.: `"pressão alta"`, `"açúcar no sangue"`, `"dor no peito"` conforme curadoria).
  - `active_ingredient_name` (`text`) e `brand_names` (`text[]`) — **separados estruturalmente** para diferenciar princípio ativo de nome comercial nos resultados.
  - `search_vector_pt` (`tsvector` com `immutable_unaccent` + dicionário `portuguese`) — para títulos clínicos e corpo textual.
  - `search_vector_simple` (`tsvector` com `immutable_unaccent` + dicionário `simple`, sem stemming) — preserva integridade de nomes comerciais, DCB e termos farmacológicos.
  - Índices `GIN (title gin_trgm_ops)` e `GIN (active_ingredient_name gin_trgm_ops)` para tolerância a erros de digitação.

### 7.2 Regras de Ranqueamento, Categorias e Siglas Ambíguas
1. **Prioridade 1 (Peso Máximo):** Correspondência exata em `exact_aliases`, título exato, princípio ativo exato ou nome comercial exato.
2. **Prioridade 2:** Prefixo / match em `search_vector_simple` (DCB / nomes comerciais / siglas) e `popular_terms`.
3. **Prioridade 3:** Relevância `ts_rank` em `search_vector_pt` (título > sinônimos > corpo).
4. **Prioridade 4:** Similaridade por trigramas (`pg_trgm`) para corrigir erros de digitação.
5. **Suporte explícito a siglas ambíguas:** O índice **não impõe unicidade** sobre `exact_aliases`. Se `ira` pertence tanto a *Injúria Renal Aguda (Clínica Médica)* quanto a *Insuficiência Respiratória Aguda (Emergência)*, **ambos** retornam no topo com desambiguação clara (especialidade + subtítulo).
6. **Agrupamento em 6 categorias na resposta:**
   - `Doenças`
   - `Medicamentos`
   - `Princípios ativos` *(diferenciando explicitamente a substância/DCB)*
   - `Nomes comerciais` *(exibindo: "Nome Comercial → Princípio Ativo")*
   - `Protocolos`
   - `Prescrições`
7. **Filtro de visibilidade embutido:** Para `anon`, a consulta filtra obrigatoriamente `visibility = 'public_selected'` (ou retorna marcação controlada conforme regra de UX sem vazar texto restrito); para usuários autenticados, busca sobre todos os conteúdos publicados.
8. **Expansão futura sem reconstrução:** Toda a UI consome exclusivamente a interface `SearchProvider` (`src/services/search/provider.ts`). No futuro (Fase 4), poderemos adicionar busca vetorial (`pgvector`) ou trocar o backend por Meilisearch/Typesense mantendo o mesmo contrato de resposta.

---

## 8. Estrutura de Diretórios Proposta `[Proposta Técnica]`

```text
clinbase/
├── docs/                           # Documentação viva v1.2
│   ├── product/
│   ├── architecture/
│   ├── design/
│   ├── clinical/
│   └── testing/
├── src/
│   ├── app/                        # Rotas Next.js (App Router)
│   │   ├── (public)/               # Entrada institucional, entrar, cadastro, termos
│   │   ├── (clinical)/             # Biblioteca, medicamentos, prescrições, busca, favoritos, histórico, perfil
│   │   ├── (admin)/                # Painel editorial protegido por ActorContext + RBAC
│   │   └── api/                    # Route Handlers validados por ActorContext + Zod
│   ├── components/
│   │   ├── ui/                     # Primitivos do Design System (claro & escuro)
│   │   ├── layout/                 # Shell, sumário hierárquico, topbar, alternador de tema
│   │   ├── clinical/               # Blocos copiáveis, prescrição, badge SUS, histórico de versões
│   │   └── admin/                  # Editores modulares, fila de revisão, rollback e alertas de impacto
│   ├── domain/                     # Entidades, tipos de snapshot, contratos SearchProvider e validadores Zod
│   ├── services/                   # Camada de serviços (ActorContext obrigatório)
│   │   ├── auth/
│   │   ├── clinical/
│   │   ├── editorial/              # Publicação, published_snapshot, rollback, impacto cruzado
│   │   └── search/                 # SearchProvider + implementação PostgreSQL híbrida
│   ├── db/                         # Schema Drizzle, conexão (Supavisor + direta), migrações SQL e seeds
│   └── lib/                        # Supabase SSR client, sanitização Markdown, formatação de cópia
├── tests/
│   ├── unit/
│   ├── integration/                # Inclui testes de busca (siglas ambíguas) e segurança (API direta + RLS)
│   └── e2e/
└── .env.example
```

---

## 9. Custos, Infraestrutura, Backups e Dependências Externas

> **Princípio de transparência `[Fundador]`:** Embora várias ferramentas ofereçam planos gratuitos úteis durante o desenvolvimento, **a operação em produção do CLINBASE NÃO deve ser classificada como gratuita**. Valores exatos de fornecedores variam ao longo do tempo e deverão ser conferidos nos sites oficiais no momento da contratação.

### 9.1 Custos de Desenvolvimento (Fase de Construção Local e Staging)
- **Ferramentas locais:** Node.js LTS, Git, Next.js, Drizzle ORM, Tailwind CSS, Vitest, Playwright — software open-source sem custo de licença.
- **Ambiente de desenvolvimento/staging:** Pode iniciar nos planos gratuitos de hospedagem (Vercel Hobby / equivalente) e banco de dados (Supabase Free) **exclusivamente para testes internos** — lembrando que licenças "Hobby" geralmente restringem uso comercial.

### 9.2 Planos Gratuitos e Suas Limitações Reais
| Serviço | Limitações Conhecidas dos Planos Gratuitos (Exigem Upgrade para Produção) |
| --- | --- |
| **Supabase Free** | Pausa automática do banco após inatividade (~7 dias), limite restrito de armazenamento (ex.: ~500 MB de banco / 1 GB Storage), **sem backups diários automáticos gerenciados nem Point-in-Time Recovery (PITR)**, limites reduzidos de e-mails de autenticação por hora. |
| **Vercel Hobby** | Restrito a uso não comercial; limites menores de execuções serverless, banda e builds simultâneos. |
| **E-mail Transacional (ex.: Resend Free)** | Limite diário/mensal baixo de envios (recuperação de senha e confirmação de conta) e restrição de domínios. |

### 9.3 Custos Estimados de Produção (Operação Comercial Inicial)
Para operar o CLINBASE em produção real com estabilidade, conformidade e sem pausas inesperadas, planejar orçamento recorrente mínimo nas seguintes linhas:
1. **Banco de Dados e Auth (Supabase Pro ou equivalente gerenciado):** Plano pago obrigatório para eliminar pausa automática, habilitar backups diários gerenciados, maior limite de conexões/armazenamento e SLA mais confiável.
2. **Hospedagem Web (Vercel Pro ou VPS/Cloudflare comercial):** Necessário para uso comercial, tráfego de usuários reais, domínio próprio e logs de produção.
3. **Domínio (`.com.br` / `.med.br`) e DNS:** Custo anual fixo baixo.
4. **E-mail transacional dedicado (SMTP/API):** Plano inicial pago ou faixa compatível com volume de cadastros/recuperação de senha (evita bloqueios de entregabilidade).
5. **Monitoramento de erros e disponibilidade (ex.: Sentry / Uptime):** Faixa inicial gratuita ou plano básico conforme crescimento.

### 9.4 Custos de Crescimento e Armazenamento
- **Crescimento de texto clínico e snapshots:** Conteúdo textual estruturado e `published_snapshot` em JSONB ocupam pouco espaço por documento (na casa de dezenas de KB), escalando de forma muito econômica por milhares de tópicos.
- **Principais vetores futuros de custo:**
  - Aumento de tráfego simultâneo e leituras pesadas (mitigado por cache HTTP/CDN das páginas públicas selecionadas e leitura otimizada via `published_snapshot`).
  - Armazenamento de imagens/fluxogramas/anexos em Storage (Fase 2+).
  - Expansão de `audit_logs` e `user_history` em alto volume (mitigado por política de retenção e particionamento futuro).
  - Contratação de base/parceria de preços regionais de farmácias (Fase 3) e consumo de APIs de IA por tokens (Fase 4).
  - **Custo operacional não-técnico principal:** Curadoria médica contínua e assessoria jurídica/regulatória.

### 9.5 Backups e Recuperação de Desastres
- **Em produção (obrigatório antes de abrir a usuários reais):**
  - Backups automáticos diários habilitados no plano pago do Supabase (e avaliação de **Point-in-Time Recovery — PITR** quando houver base ativa de usuários/curadoria).
  - Rotina periódica complementar de exportação lógica (`pg_dump`) armazenada em local secundário criptografado (para independência de provedor).
  - **Teste de restauração obrigatório:** Realizar ao menos um teste trimestral de restauração em ambiente isolado (backup não testado não garante recuperação).
  - Metas iniciais recomendadas para produção: **RPO ≤ 24h** (com backup diário; evoluindo para minutos com PITR) e **RTO ≤ 4h**.

### 9.6 Mapa de Dependências de Serviços Externos
| Dependência | Criticidade no MVP | Risco de Lock-in | Plano de Contingência |
| --- | --- | --- | --- |
| **Supabase PostgreSQL** | Alta | Baixo (PostgreSQL padrão + migrações SQL Drizzle) | Migração via `pg_dump`/migrações para RDS, Neon ou PostgreSQL próprio |
| **Supabase Auth** | Alta | Médio | Abstraído atrás de `src/services/auth` e `ActorContext` |
| **Hospedagem Next.js (Vercel)** | Média | Baixo (Next.js roda em Node/Docker/VPS) | Deploy alternativo em container Docker/VPS ou outro provedor |
| **Provedor de E-mail Transacional** | Média | Muito baixo (SMTP/API padrão) | Troca simples por variável de ambiente |
| **Fontes Governamentais (Fase 2)** | Não usado no MVP | Externo/Público | Ingestão desacoplada; falha externa nunca afeta leitura do sistema |
| **Provedor de Preços (Fase 3) e IA (Fase 4)** | Não usado no MVP | Médio | Interfaces desacopladas; degradação graciosa sem interromper a biblioteca clínica |
