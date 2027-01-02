# Arquitetura de Sistema — CLINBASE

**Versão:** 1.3 (Arquitetura de Referência — Cloudflare Workers + Hyperdrive + Neon PostgreSQL + Better Auth)  
**Status:** Consolidada no Bloco 1.2.0 — aguardando aprovação para iniciar o Bloco 1.2.1  

---

## 1. Diagnóstico do Ambiente e Estado Atual

- **Workspace definitivo:** `C:\Projetos\clinbase` (repositório oficial: `https://github.com/vipi125/Clinbase`, branch `main`).
- **Estado do código:** Etapa 1.1 concluída e refinada editorialmente (Next.js 15 + React 19 + TypeScript `strict` + Tailwind CSS 4 + `next-themes` + Vitest, 30 rotas pré-renderizadas).
- **Estado da infraestrutura externa nesta etapa:** Nenhum projeto Neon, conta externa ou banco foi criado; nenhuma dependência de banco/auth/deploy foi instalada ainda.

---

## 2. Princípios Arquiteturais `[Fundador]` + `[Proposta Técnica]`

1. **Cloudflare Workers + PostgreSQL externo como arquitetura de referência:** combinar entrega rápida em borda com todo o poder relacional, textual e de integridade do PostgreSQL (sem substituir PostgreSQL por D1).
2. **Baixo custo inicial sem comprometer segurança ou crescimento:** começar enxuto usando planos iniciais apenas em ambientes não-produtivos, com transição obrigatória para planos pagos e backups reais antes da produção.
3. **Independência entre conteúdo e interface:** todo conhecimento clínico reside no PostgreSQL e é acessado exclusivamente via `src/domain` e `src/services`.
4. **Integridade de versões clínicas (`published_snapshot`):** leitores visualizam apenas estados congelados e revisados; edições em andamento nunca contaminam o conteúdo no ar.
5. **Defesa em profundidade real e honesta:** `ActorContext` (servidor) + Zod (allow-list) + transações com `set_config(..., true)` + `FORCE ROW LEVEL SECURITY` no PostgreSQL — reconhecendo explicitamente o papel e os limites de cada camada.
6. **Independência entre região de infraestrutura e localização geográfica do usuário:** a região do banco Neon (`aws-sa-east-1`) e o placement do Worker atendem exclusivamente a critérios de infraestrutura (latência, residência de dados no Brasil e disponibilidade). A localização usada em consultas de preços de medicamentos é estritamente um atributo de negócio configurável pelo usuário (CEP, município e UF) ou informado temporariamente na consulta — jamais acoplado à localização do servidor ou fixado em São Paulo.

---

## 3. Stack Técnica Aprovada (v1.3) `[Fundador]`

> **Regra de governança tecnológica `[Fundador]`:** Nenhuma tecnologia abaixo será trocada sem justificativa formal, comparativo de vantagens/desvantagens e análise de impacto em custos.

| Camada | Tecnologia Aprovada (v1.3) | Observação Arquitetural |
| --- | --- | --- |
| **Aplicação Web & Servidor** | **Next.js 15 (App Router) + React 19 + TypeScript (`strict`) + Tailwind CSS 4 + `next-themes`** | Preserva `next build` autêntico e portabilidade total |
| **Hospedagem & Runtime** | **Cloudflare Workers** via **`@opennextjs/cloudflare` (OpenNext)** | Flag `nodejs_compat`, `observability.enabled = true`, `observability.traces.enabled = true`, placement próximo a `aws-sa-east-1` |
| **Banco de Dados** | **Neon PostgreSQL (`aws-sa-east-1`)** | Decisão de **infraestrutura** (latência, disponibilidade e residência de dados no Brasil — independente da localização dos usuários/preços); extensões `pgcrypto`, `unaccent`, `pg_trgm`, futuro `pgvector` |
| **Conexão Edge → Banco** | **Cloudflare Hyperdrive** (`caching.disabled = true` no binding principal) | Transaction pooling seguro para RLS; nunca usar cache padrão de 60s em rotas com contexto de usuário |
| **ORM & Driver** | **Drizzle ORM (`drizzle-orm/node-postgres` + `pg`)** | Cliente instanciado por requisição (nunca singleton global no Worker) |
| **Migrações SQL** | **Drizzle Kit + SQL explícito** via `DIRECT_DATABASE_URL` | Fora do Worker e fora do Hyperdrive; executadas pela role privilegiada `clinbase_migrator` |
| **Autenticação** | **Better Auth + Drizzle Adapter** (no próprio Neon PostgreSQL) | Tabelas e privilégios separados das tabelas clínicas; cookies `HttpOnly`; header `cf-connecting-ip`; e-mail transacional via Resend (ou equivalente) |
| **Armazenamento (Fase 2+)** | **Cloudflare R2** | S3-compatível, zero taxa de egress |
| **Repositório e CI/CD** | **GitHub (`vipi125/Clinbase`)** + GitHub Actions + Cloudflare Workers Builds | Migrações aprovadas manualmente antes de deploy de produção |

---

## 4. Diagrama da Infraestrutura de Referência (v1.3)

```mermaid
flowchart TB
    Dev["GitHub (vipi125/Clinbase)"]
    Dev -->|"git push (PR / staging / main)"| CFBuilds["Cloudflare Workers Builds"]
    Dev -->|"Migrações DDL (Aprovação manual em prod)"| NeonDirect

    subgraph Edge["Cloudflare (Workers + Placement próximo a sa-east-1)"]
        CFBuilds --> Worker["Cloudflare Worker\n(Next.js 15 + React 19 via @opennextjs/cloudflare\nnodejs_compat + Logs & Traces)"]
        Worker -->|"Auth: Better Auth (transações próprias)"| HDAuth["Hyperdrive Auth / Runtime\n(caching.disabled = true)"]
        Worker -->|"Clínico: ActorContext + withActorTransaction()"| HDMain["Hyperdrive Principal\n(caching.disabled = true — role: clinbase_app)"]
        Worker -. "Fase 2+" .-> R2["Cloudflare R2\n(Anexos/Imagens + Backups pg_dump)"]
    end

    subgraph Mail["E-mail Transacional"]
        Worker -->|"Confirmação / Reset de senha"| Resend["Resend (ou SMTP/API)"]
    end

    subgraph Neon["Neon PostgreSQL — aws-sa-east-1 (São Paulo)"]
        HDAuth --> NeonProd
        HDMain -->|"BEGIN -> set_config(..., true) -> RLS -> COMMIT"| NeonProd[("Ambiente Produção (Isolado)\nSchema auth (Better Auth) | Schema public (Clínico)\nTriggers + FORCE RLS + JSONB + FTS")]
        NeonDirect["DIRECT_DATABASE_URL (Não-poolado)\nRole: clinbase_migrator (Owner)"] --> NeonProd
        NeonStg[("Ambiente Homologação (Independente)\nApenas dados estruturais/fictícios")]
        NeonDev[("Ambiente Dev Local (Independente)\nApenas dados estruturais/fictícios")]
    end
```

---

## 5. Hyperdrive, Pooling Transacional e Transações com `ActorContext`

### 5.1 Comportamento do Pooling Transacional no Hyperdrive
- O Cloudflare Hyperdrive opera em **modo de pooling transacional** (*transaction pooling*): cada transação SQL pode reutilizar uma conexão física TCP já aberta no pool do Hyperdrive e devolvê-la imediatamente ao pool após `COMMIT` ou `ROLLBACK`.
- **Consequências obrigatórias no código:**
  1. **Zero singletons globais no Worker:** em `workerd`, sockets não sobrevivem entre requisições; cada requisição cria sua instância `pg.Client` conectada a `env.HYPERDRIVE.connectionString` e chama `client.end()` em bloco `finally`.
  2. **Proibição de estado de sessão global:** é proibido executar `SET` sem `LOCAL`, criar tabelas temporárias de sessão, usar `LISTEN/NOTIFY` ou depender de *prepared statements* nomeados entre transações.
  3. **Cache desabilitado no binding principal (`caching.disabled = true`):** o cache padrão de `SELECT` do Hyperdrive (até 60s) baseia-se no texto SQL e ignora variáveis de sessão `set_config`; mantê-lo ativo junto com RLS poderia servir dados de um usuário para outro. Portanto, o binding principal nasce com **`caching.disabled = true`**. Otimizações de cache público serão feitas exclusivamente na camada HTTP/CDN em rotas explicitamente públicas (`public_selected`) sem dados pessoais.

### 5.2 Execução Atômica do `ActorContext` + RLS (`withActorTransaction`)
Toda consulta ou escrita nas tabelas clínicas executa obrigatoriamente dentro de `withActorTransaction(actor, fn)`:
1. Abre transação explícita (`BEGIN`) na instância `pg.Client` da requisição.
2. Injeta o contexto do ator **exclusivamente para aquela transação**, usando `set_config` com o **terceiro parâmetro igual a `true`** (equivalente a `SET LOCAL`):
   ```sql
   SELECT set_config('app.actor_id', $1, true);
   SELECT set_config('app.actor_role', $2, true);
   ```
3. Executa todas as consultas/mutações Drizzle usando o mesmo handle transacional `tx`.
4. Executa `COMMIT` (ou `ROLLBACK` em caso de erro), momento em que o PostgreSQL limpa automaticamente `app.actor_id` e `app.actor_role` antes que a conexão retorne ao pool do Hyperdrive.
- **Validação obrigatória antes da produção:** esta estratégia será validada com **testes reais contra Neon + Hyperdrive** (Bloco 1.2.4 e homologação), incluindo requisições concorrentes de dois usuários distintos comprovando isolamento total e ausência de vazamento de contexto no pool.

---

## 6. Segurança, Autenticação (Better Auth), `ActorContext` e Limites do RLS

> **Regra fundamental `[Fundador]`:** Nenhuma operação é considerada segura apenas porque a interface (UI) oculta um botão ou rota.

### 6.1 Separação entre Better Auth e Tabelas Clínicas
- **Isolamento estrutural:** as tabelas do Better Auth (`auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications` em schema dedicado `auth` ou agrupamento isolado com privilégios específicos) são separadas das tabelas clínicas (`diseases`, `medications`, `prescription_templates`, `content_versions`, `medical_document_guides`, etc.) e dos dados de perfil/produtividade (`profiles`, `user_favorites`, `user_history`).
- **Operações do Better Auth que exigem transação própria (atômica):**
  1. **Cadastro (`signUp`):** inserção em `auth_users` + `auth_accounts` + criação inicial do registro correspondente em `profiles` (com `role = 'reader'` fixo) + emissão da sessão em `auth_sessions`. Falha em qualquer passo reverte toda a operação.
  2. **Login e rotação/revogação de sessão (`signIn`, `signOut`, `revokeOtherSessions`):** criação ou invalidação consistente em `auth_sessions`.
  3. **Recuperação e alteração de senha (`resetPassword`, `changePassword`):** consumo único do token em `auth_verifications` + atualização do hash de credencial + revogação das sessões ativas anteriores na mesma transação.
  4. **Exclusão de conta (LGPD):** revogação de todas as sessões + remoção de `user_favorites` e `user_history` + remoção/anonimização dos dados pessoais em `profiles` e `auth_*`.

### 6.2 Obtenção e Validação do `ActorContext`
1. Construído **exclusivamente no servidor** via `getActorContext(requestHeaders)`:
   - Valida o cookie de sessão (`HttpOnly`, `Secure`, `SameSite=Lax`) consultando `auth_sessions` / `auth_users` via Better Auth no PostgreSQL.
   - Se não autenticado ou sessão expirada/revogada → `{ kind: 'anonymous', actorId: null, role: 'anon' }`.
   - Se autenticado → lê `profiles.role` diretamente do PostgreSQL e retorna `{ kind: 'authenticated', actorId, role }`.
2. `role` e `actorId` **jamais** são lidos de body, query params, headers do cliente ou cookies não verificados.
3. A configuração do Better Auth no Cloudflare Workers usa `cf-connecting-ip` para auditoria/rate limit e segredos armazenados exclusivamente como **Wrangler/Cloudflare Secrets**.
4. **Transporte transacional de e-mail (verificação e recuperação de senha):** desacoplado em `src/auth/email-transport.ts`, pronto para provedor HTTPS (`RESEND_API_KEY` + `EMAIL_FROM` via segredos em produção) com controle de frequência de reenvio (`cooldown` de 60s), falha fechada em erros de entrega (nunca simulando sucesso) e, exclusivamente em desenvolvimento local sem provedor configurado, captura segura autenticada restrita ao próprio titular (`/api/dev/mail-outbox`, retornando `404` em produção e sem exibir tokens em páginas públicas).
5. **Privacidade do perfil e separação de localização:** `public.profiles` e `public.profile_specialty_interests` operam sob `FORCE RLS` garantindo isolamento estrito entre usuários (`GET/PATCH /api/account/profile` validados com Zod allow-list estrita e `requireAuthenticatedActor`). A consulta assistida de CEP (`/api/location/cep/[cep]`) usa fontes públicas brasileiras sem armazenar dados temporários e sem inventar dados em falha; a localização padrão salva no perfil permanece separada da localização temporária utilizada em consultas futuras de preços regionais.

### 6.3 Separação de Credenciais (Zero Credencial Administrativa no Worker)
- **`clinbase_migrator` (`DIRECT_DATABASE_URL`):** owner do banco, usada **apenas** no CLI local de desenvolvimento ou no pipeline CI/CD de migrações. **Proibido** configurar `DIRECT_DATABASE_URL` ou credenciais de `clinbase_migrator` no Cloudflare Worker.
- **`clinbase_app` (Hyperdrive principal):** role de runtime **sem `SUPERUSER`, sem `BYPASSRLS`, sem `CREATEROLE` e sem privilégios `UPDATE`/`DELETE` em `content_versions` e `audit_logs`**.
- **`clinbase_auth` (opcional/recomendado se isolado em binding próprio ou privilégios granulares sobre `auth.*`):** restringe manipulação de credenciais/tokens de sessão ao módulo de autenticação, sem acesso de escrita em tabelas clínicas.

### 6.4 Limites Reais das Garantias de RLS e da Role de Runtime (Transparência Técnica)
É fundamental documentar com honestidade o que o RLS com `clinbase_app` **garante** e o que ele **não substitui**:
- **O que o RLS + `clinbase_app` GARANTE:**
  - Protege contra bugs de consulta na camada de serviços (ex.: esquecer um filtro `WHERE user_id = ...` ou `WHERE visibility = 'public_selected'`).
  - Garante que uma conexão `clinbase_app` sem `set_config` válido **falhe fechada (default-deny)**, retornando zero registros privados/rascunhos.
  - Impede que a role de runtime execute `UPDATE`/`DELETE` em `content_versions` e `audit_logs` ou altere `profiles.role` indevidamente.
- **Limites que o RLS NÃO resolve sozinho:**
  - Como o servidor Next.js/Worker é a camada confiável que executa `set_config('app.actor_role', ...)`, **um bug na própria função `getActorContext()`** (que atribuísse erroneamente `role = 'admin'`) faria o PostgreSQL aceitar esse papel dentro daquela transação.
  - Um comprometimento total do código do Worker ou do segredo de sessão do Better Auth permitiria forjar chamadas pela camada de aplicação.
  - Portanto, a segurança real depende da **combinação**: validação estrita de `getActorContext()` + esquemas Zod allow-list + RBAC nos serviços + `withActorTransaction()` com RLS + testes automatizados negativos em chamadas diretas às APIs.

### 6.5 Proteção de Dados dos Usuários e Garantia Zero PHI
- **Zero dados de pacientes (PHI) no servidor:** nem o núcleo clínico nem o **Módulo 08 (Documentos Médicos)** enviam ou armazenam dados de pacientes no Neon. O **Modo de Preenchimento** roda 100% na memória efêmera do navegador (client-side), sem chamadas de gravação ao backend.
- Dados pessoais dos usuários (nome, e-mail, categoria autodeclarada, localização padrão por CEP/município/UF, favoritos, histórico) residem no Brasil (`aws-sa-east-1`), isolados por `user_id` via RLS, com exclusão/limpeza sob demanda (LGPD). Eventual geolocalização automática futura será estritamente opt-in (mediante autorização explícita do usuário), convertida em CEP/município/UF sem persistir coordenadas precisas de GPS sem necessidade.

### 6.6 Contexto Geográfico de Consulta (`LocationContext`) e Arquitetura Desacoplada de Fornecedores de Preços (Módulo 06)
- **Separação de contextos geográficos:**
  1. **Localização padrão da conta (persistida em `public.profiles`):** CEP, município (com código IBGE) e UF, configurável e alterável a qualquer momento nas configurações da conta.
  2. **Localização temporária de consulta (efêmera):** parâmetro explícito na consulta/interface que sobrescreve o filtro regional apenas naquela visualização, sem alterar a localização padrão salva na conta.
  3. **Geolocalização automática (evolução futura — Fase 3):** acionada exclusivamente sob autorização explícita do usuário no navegador para preencher CEP/município/UF.
- **Arquitetura extensível de fornecedores (desacoplada do núcleo clínico):**
  - A Biblioteca Clínica (Módulo 01) e a Farmacologia (Módulo 02) não conhecem nem dependem de nenhuma rede de farmácia. Toda consulta comercial passa por uma camada dedicada de orquestração e adaptadores plugáveis (`PharmacyPriceProvider`), permitindo adicionar, substituir ou remover fornecedores sem impacto no núcleo clínico.
  - **Redes candidatas em avaliação (não confirmadas):** prioridade inicial no Sul do Brasil (*Farmácias São João*, *Panvel*, *Farmácias Associadas*) e possíveis expansões nacionais (*Pague Menos*, *Droga Raia*). Cada adaptador só é ativado após verificação formal do mecanismo autorizado (API oficial, parceria B2B, feed homologado ou agregador autorizado) — **proibido scraping sem verificação jurídica e autorização prévia**.

```mermaid
flowchart LR
    UI["Ficha Farmacológica / Comparador\n(LocationContext: CEP/Município/UF\npadrão ou temporário)"] --> Orch["RegionalPriceAggregator\n(Seleção por cobertura + cache + validade)"]

    Orch --> CMED["CMEDRegulatoryProvider\n(Teto regulatório PMC por UF/ICMS — separado)"]
    Orch --> Reg["PharmacyProviderRegistry\n(Adaptadores plugáveis — desacoplados)"]

    Reg --> A1["Adaptador Candidato 1\n(ex.: São João — Sul)"]
    Reg --> A2["Adaptador Candidato 2\n(ex.: Panvel — Sul)"]
    Reg --> A3["Adaptador Candidato 3\n(ex.: Associadas — Sul)"]
    Reg --> AN["Adaptadores Futuros\n(ex.: Pague Menos, Droga Raia, Agregadores)"]

    A1 --> Norm["MedicationOfferNormalizer\n(1. Match idêntico: ativo+conc+forma+apres+fabricante\n2. Grupos separados: genéricos e similares equivalentes)"]
    A2 --> Norm
    A3 --> Norm
    AN --> Norm

    Norm --> Out["Resposta Canônica Comparável\n• CMED separado de preços comerciais\n• Idênticos vs. alternativas equivalentes em grupos separados\n• Condições: normal / promo / fidelidade / convênio\n• Estados: disponível / indisponível / sem preço /\n  não encontrado / fora de cobertura\n• Menor preço encontrado nas fontes consultadas"]
```

- **Contratos obrigatórios da camada de preços:**
  1. **Cobertura geográfica variável (inclusive por loja em redes associativas):** cada adaptador declara sua matriz de cobertura (UF, município, faixas de CEP ou estabelecimento associado, sem presumir tabela comercial única para toda a rede); o orquestrador só consulta fontes aplicáveis e nunca recorre silenciosamente a São Paulo.
  2. **Normalização farmacológica em dois níveis:**
     - *Produtos comercialmente idênticos:* comparação direta somente quando houver equivalência integral em **princípio ativo (DCB), concentração, forma farmacêutica, apresentação e fabricante** (e EAN/registro ANVISA quando disponível) — **fabricantes diferentes nunca são tratados como o mesmo produto**.
     - *Alternativas farmacêuticas equivalentes:* opções **genéricas**, **similares** e de **referência** com mesmo princípio ativo, concentração, forma farmacêutica e apresentação compatível podem ser exibidas em **grupos separados**, sempre com identificação clara de categoria e fabricante.
  3. **Condições comerciais explícitas:** cada oferta separa **preço normal, preço promocional, desconto de fidelidade, convênio/PBM e outras condições**, preservando origem, fornecedor, localização consultada, abrangência geográfica, data/hora da coleta (`collected_at`) e validade (`expires_at`).
  4. **Quatro estados negativos distintos:** o contrato distingue explicitamente `no_price_reported` (ausência de preço), `product_not_found` (produto não encontrado no catálogo da rede), `confirmed_unavailable` (indisponibilidade confirmada/sem estoque) e `out_of_coverage` (ausência de cobertura da fonte para o CEP/município).
  5. **Isolamento de falhas e comparação honesta:** erro, timeout ou remoção de um fornecedor não afeta a leitura clínica nem as demais redes; o comparador pode destacar o **menor preço encontrado entre as redes consultadas**, nunca afirmando que se trata do menor preço existente no mercado e mantendo CMED em bloco separado.

---

## 7. Versionamento Clínico, Imutabilidade e Procedimento Excepcional

### 7.1 `published_snapshot`, Vínculos Cruzados e Quem Pode Versionar/Publicar
- **Papéis sobre versões:**
  - **Criar/editar rascunhos:** `editor`, `clinical_reviewer`, `admin`.
  - **Inserir novas versões em `content_versions` e publicá-las (`published_version_id`):** exclusivamente **`clinical_reviewer` e `admin`** (nunca `editor` sozinho, nunca `reader`, nunca `anon`, nunca IA autônoma).
- **Conteúdo do `published_snapshot` (JSONB imutável):** captura seções de doenças, linhas terapêuticas, medicamentos e apresentações, posologias/ajustes, `medication_dispensing_rules`, prescrições/itens, guias de documentos médicos e referências resolvidas **com os IDs das versões específicas vigentes no instante da publicação**. Atualizações futuras em um medicamento não alteram retroativamente snapshots publicados e geram alertas em `editorial_impact_alerts`.
- **Leitura estrita de capítulos publicados (`/biblioteca/[slug]/[diseaseSlug]` e `GET /api/library/[slug]/[diseaseSlug]`):** implementada em `src/services/library/chapter-service.ts` + `snapshot.ts` sobre `getServerActorContext()` e `withActorTransaction()` via `HYPERDRIVE` (`clinbase_app` + `FORCE RLS`). A leitura consome exclusivamente `public.content_versions.published_snapshot` via `published_version_id`, nunca consultando `disease_sections` ou `therapeutic_lines` operacionais; bloqueia `is_demo_placeholder = true` em produção; retorna estado controlado `invalid_snapshot` (`503`) em snapshot corrompido; retorna `requires_auth` (`401`, `Cache-Control: no-store`, `robots: noindex` e zero vazamento de metadados/conteúdo) quando o acesso anônimo encontra conteúdo restrito; e preserva **HTTP `404` real** nos cabeçalhos das rotas dinâmicas `/biblioteca/[slug]` e `/biblioteca/[slug]/[diseaseSlug]` (sem `loading.tsx` no segmento dinâmico provocando streaming `HTTP 200` antes de `notFound()`).
- **Restauração (rollback):** carrega o snapshot anterior como rascunho (`restored_from_version_id`), preserva 100% do histórico e exige nova revisão e publicação formal (`vN+1`).

### 7.2 Limites da Imutabilidade no Banco e Procedimento de Manutenção Excepcional
- A dupla trava (trigger `BEFORE UPDATE OR DELETE ON content_versions` + `REVOKE UPDATE, DELETE` de `clinbase_app`) impede alterações por qualquer fluxo da aplicação.
- **Limite explícito:** triggers e permissões de runtime **não impedem fisicamente** que um administrador privilegiado (`clinbase_migrator`/owner/superuser do banco) desabilite triggers ou execute manutenção direta no PostgreSQL.
- **Procedimento restrito e auditável de manutenção excepcional** (restrito a obrigação legal/judicial ou incidente crítico de segurança/dados pessoais):
  1. Aprovação formal documentada do responsável pelo produto e validação jurídica quando aplicável.
  2. Criação prévia de ponto de restauração/backup no Neon e exportação do registro afetado.
  3. Execução controlada via script SQL versionado (nunca comando ad-hoc não registrado), gravando motivo, responsável, timestamp e referência do incidente em log de auditoria externa e em `audit_logs`.
  4. Reativação imediata da trigger de imutabilidade e verificação pós-manutenção confirmando que o bloqueio está ativo novamente.
- **Retenção e eliminação legal de dados (LGPD):** `content_versions` não armazena PHI; caso um ex-editor ou revisor solicite eliminação de dados pessoais sob LGPD, o procedimento remove/anonimiza os dados identificáveis da conta em `auth_*` e `profiles`, preservando a integridade clínica do `published_snapshot` e atendendo obrigações legais de rastreabilidade conforme orientação jurídica.

---

## 8. Busca Médica Global (Híbrida e Extensível)

Mantida integralmente a estratégia da v1.2.1 sobre PostgreSQL (`Neon aws-sa-east-1`):
- `immutable_unaccent`, `search_vector_pt` (`portuguese`), `search_vector_simple` (`simple`), `exact_aliases` (GIN sem restrição de unicidade para **siglas ambíguas**), `popular_terms`, separação estrutural `active_ingredient_name` vs. `brand_names` e índices `pg_trgm`.
- 6 categorias na busca global (Doenças, Medicamentos, Princípios ativos, Nomes comerciais, Protocolos, Prescrições) + busca própria em Documentos Médicos, tudo encapsulado atrás da interface `SearchProvider` (expansível para `pgvector` ou motor dedicado na Fase 4 sem reconstruir o mecanismo).

---

## 9. Estratégia de Ambientes, Migrações, Deploy e Backups

### 9.1 Três Ambientes Independentes (Zero Cópia de Produção)
| Ambiente | Hospedagem Cloudflare | Banco Neon (`aws-sa-east-1`) | Política de Dados |
| --- | --- | --- | --- |
| **Desenvolvimento Local** | `next dev` + validação `opennextjs-cloudflare preview` (`workerd`) | Ambiente/branch `dev` independente | **Dados estruturais (29 especialidades ativas, evoluídas de 18 iniciais), dados regulatórios oficiais em validação e conteúdos em curadoria de desenvolvimento (`clinbase_dev`)** |
| **Homologação (Staging)** | Worker `clinbase-staging` (isolado, recomendado atrás de Cloudflare Access) | Ambiente/branch `staging` independente (Hyperdrive staging próprio) | **Apenas dados estruturais e fictícios** — **PROIBIDO copiar dados reais de produção** |
| **Produção** | Worker `clinbase-prod` + domínio próprio na Cloudflare | Projeto/branch `prod` independente (plano pago obrigatório, Hyperdrive prod próprio) | Apenas dados reais de usuários e conteúdos clínicos revisados (`is_demo_placeholder = false`) |

> **Status nesta etapa:** Nenhum projeto Neon foi criado e nenhum plano pago foi contratado.

### 9.2 Migrações, Expand/Contract e Ordenação de Deploy
1. **Separação total:** migrações rodam exclusivamente fora do Worker (CLI local em `dev`, GitHub Actions em `staging`/`prod`) via `DIRECT_DATABASE_URL` (`clinbase_migrator`).
2. **Aprovação manual em produção:** pipeline de produção exige aprovação humana explícita (*GitHub Environment Protection Rule*) após revisão do SQL gerado.
3. **Estratégia Expand/Contract para mudanças incompatíveis:**
   - *Expand:* adicionar nova coluna/tabela/índice de forma retrocompatível (código antigo e novo funcionam simultaneamente).
   - *Migrate:* atualizar código e migrar/preencher dados sem indisponibilidade.
   - *Contract:* remover estrutura legada apenas em migração posterior, após deploy estável da nova versão.
4. **Ordenação rígida de deploy:** **nunca** publicar uma versão da aplicação que dependa de migração ainda não aplicada. Ordem obrigatória: `Revisão SQL → Backup/Checkpoint Neon → Migração Expand → Verificação de Schema → Deploy do Cloudflare Worker → Smoke Tests`.

### 9.3 Custos, Limitações, Backups e Dependências Externas

> **Transparência obrigatória:** A operação em produção **não é gratuita**. Planos gratuitos servem exclusivamente para desenvolvimento e testes iniciais; valores exatos devem ser confirmados nas páginas oficiais dos provedores antes da contratação.

| Serviço | Desenvolvimento / Testes (Free) | Limitações do Free | Produção Comercial |
| --- | --- | --- | --- |
| **Cloudflare Workers + Hyperdrive** | Plano Free (limite 64 MiB descomprimidos; Hyperdrive sem taxa extra de egress) | Teto diário de requisições do Worker e de queries do Hyperdrive (retorna erro até 00:00 UTC se excedido) | **Workers Paid** obrigatório (eleva limites de CPU, observabilidade e remove teto restrito do Hyperdrive) |
| **Neon PostgreSQL (`aws-sa-east-1`)** | Plano Free (1 GB storage, 100 CU-h/mês, scale-to-zero em 5 min, 10 branches) | **PITR de apenas 6 horas** (inadequado para produção) e cold start após ociosidade | **Neon Launch ou Scale** (uso sob demanda; **PITR contínuo de 7 a 30 dias** + opção de compute sempre ativo) |
| **Resend (E-mail transacional)** | Faixa gratuita inicial | Limite diário/mensal baixo | Plano compatível com volume de cadastros/recuperação |
| **Cloudflare R2 (Fase 2+)** | Faixa gratuita inicial (0 egress) | Limites mensais gratuitos | Cobrança por armazenamento/operações sem taxa de egress |
| **Domínio (`.com.br` / `.med.br`)** | `*.workers.dev` nos testes iniciais | Não adequado para lançamento final | Registro anual + DNS Cloudflare |

- **Estratégia de Backup e Recuperação de Desastres:**
  - **Camada 1 (Neon Instant Restore / PITR contínuo via WAL):** 7 dias (Launch) ou 30 dias (Scale) em produção (RPO na casa de segundos/minutos).
  - **Camada 2 (Independência de provedor):** rotina semanal automatizada de `pg_dump` criptografado salvo em bucket privado no **Cloudflare R2** com política de retenção.
  - **Teste de restauração (trimestral):** restauração validada em ambiente efêmero isolado (destruído imediatamente após o teste — nunca reaproveitado como `dev` ou `staging`, mantendo a regra de não copiar produção para ambientes de desenvolvimento).
  - **Contingência de lock-in:** PostgreSQL padrão + migrações SQL Drizzle + Next.js padrão (OpenNext) + Better Auth open-source permitem migrar tanto o banco quanto a hospedagem sem reescrever o produto.

---

## 10. Arquitetura da Camada de Inteligência Científica, Evidências e SUS

- **Separação estrita de três estágios:**
  1. **Descoberta bibliográfica (`src/services/evidence/discovery-service.ts`):** consulta assistida via APIs oficiais (Crossref, PubMed E-utilities, Europe PMC, ClinicalTrials.gov v2 e OpenAlex) sem importar ou publicar conteúdo automaticamente.
  2. **Verificação documental real (`POST /api/admin/sources/[id]/verify` e `scripts/db/verify-catalog-urls.mjs`):** checagem HTTP/Crossref com proteção SSRF (bloqueio de localhost, loopback, IPs privados e esquemas não HTTP(S)), gravando histórico imutável em `public.source_verification_logs` (`last_verified_at` distinto de `last_reviewed_at`).
  3. **Revisão clínica e congelamento em snapshot (`publishDisease`):** afirmações rastreáveis (`clinical_claims` + `claim_source_links`), avaliações de aplicabilidade brasileira (`brazilian_applicability_assessments`) e algoritmos revisados (`guideline_algorithms`) são congelados de forma imutável dentro do `published_snapshot` ao publicar cada versão do capítulo.
- **Superfícies de acesso:**
  - **Consulta pública/autenticada (`/evidencias` e `GET /api/evidence/search`):** busca por especialidade (29 especialidades), organização, escopo, categoria de evidência, fontes com formatação **ABNT (NBR 6023)** e **Vancouver (ICMJE)**, RENAME verificada e visualizador de algoritmos com zoom e controle de licença.
  - **Leitor do capítulo (`/biblioteca/[slug]/[diseaseSlug]`):** exibe seção integrada de Aplicabilidade Brasileira, Afirmações com localização exata, Algoritmos e Referências com cópia ABNT/Vancouver lidos exclusivamente do `published_snapshot`.
  - **Painel editorial (`/admin/fontes`, `/admin/evidencias`, `/admin/sus`, `/admin/monitoramento`):** operado exclusivamente via `ActorContext` + `withActorTransaction` + `FORCE RLS`, sem alteração automática de capítulos publicados.

### 10.1. Motor de Inteligência Científica e Monitoramento Contínuo (Etapa 6)
- **Fluxo ponta a ponta:** `Execução controlada (scientific_monitoring_runs) → Descoberta externa (Europe PMC, PubMed, Crossref, OpenAlex, ClinicalTrials.gov) + Auditoria Crossref de retratações → Deduplicação idempotente (DOI/PMID/NCT/URL/título) → Correspondência explicável (organização, especialidade, fonte anterior, capítulos e claims) → Comparação documental de versões + Diferenciação Brasil × Internacional → Persistência em scientific_monitoring_events → Triagem editorial auditável em /admin/monitoramento`.
- **Controles obrigatórios de segurança e resiliência:** bloqueio SSRF (`validateSafeExternalHttpUrl`), timeout (`AbortController`), retry limitado (`429`/`5xx`), limites rígidos por provedor (`maxPerProvider <= 10`), sanitização de metadados externos (dados externos são tratados como não confiáveis), idempotência via `dedup_key`, `Cache-Control: no-store`, zero segredos no cliente e separação explícita entre informação extraída da fonte, análise determinística automatizada (`aiSuggestion: null`, ponto de extensão opcional sem inferência clínica) e decisão humana.
- **Execução manual e agendamento futuro:** execução manual operacional em `/admin/monitoramento` (`POST /api/admin/monitoring/run`) e serviço reutilizável `executeScientificMonitoringRun()`. Para agendamento automático futuro na Cloudflare sem serviços pagos adicionais, basta adicionar `triggers.crons` em `wrangler.jsonc` e um handler `scheduled` no entrypoint Worker com ator de sistema dedicado (`trigger_mode = 'scheduled'`) após provisionamento do ambiente alvo.

### 10.2. Expansão das 29 Especialidades, Inteligência Nacional e Agendamento Seguro (Etapa 7)
- **Taxonomia operacional (`src/services/evidence/specialty-taxonomy.ts`):** 29 perfis de busca especializados e 68 clusters clínicos estáveis (PT/EN + intervenções/fármacos + `excludeTerms` contra falsos positivos).
- **Conectores nacionais oficiais (`src/services/evidence/brazilian-discovery-service.ts`):** `conitec_portal` (JSON Volto oficial), `ms_rss` (RSS 1.0 oficial do Ministério da Saúde filtrado por relevância clínica), `anvisa_dados_abertos` (`HEAD` leve em `ETag`/`Last-Modified` de Registros, Restrições e VigiMed, com sinalização `pharmacology_impact`) e `br_societies_openalex` (OpenAlex `country_code:BR` restrito a periódicos médicos brasileiros oficiais). Limitações públicas respeitadas sem contorno: alertas HTML ANVISA (`HTTP 403` anti-bot), BVS/LILACS e SciELO Search (`HTTP 403` WAF) e DOU (sem API pública filtrada por portarias clínicas).
- **Agendamento recorrente preparado (`src/workers/scheduled-monitoring.ts`):** `handleScheduledScientificMonitoring()` utiliza exclusivamente o ator de sistema dedicado `system_monitor` (nunca identidade administrativa humana), rotaciona lotes controlados de especialidades respeitando limites do Cloudflare Workers e permanece bloqueado por padrão (`CLINBASE_ENABLE_SCHEDULED_MONITORING !== 'true'`) até habilitação formal fora de produção local.
