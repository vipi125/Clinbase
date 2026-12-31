# Decisões Técnicas (ADRs), Riscos e Validações Humanas — CLINBASE

**Versão:** 1.3 (Arquitetura de Referência — Cloudflare Workers + Hyperdrive + Neon PostgreSQL + Better Auth)  

---

## 1. Registro de Decisões Arquiteturais (ADRs)

| ID | Decisão | Origem | Alternativas Avaliadas | Justificativa da Recomendação |
| --- | --- | --- | --- | --- |
| **ADR-01** | Monólito modular em **Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS 4** | `[Fundador]` + `[Proposta Técnica]` | SPA Vite + API NestJS/FastAPI separada | Menor custo operacional, SSR rápido para páginas públicas selecionadas, fronteiras limpas (`domain`/`services`) e portabilidade total |
| **ADR-02** | **Cloudflare Workers via `@opennextjs/cloudflare` (OpenNext)** + **Cloudflare R2** (Fase 2+) | `[Fundador]` + `[Proposta Técnica]` | `vinext` (Vite+RSC); Vercel; Netlify | Publica na Cloudflare preservando o `next build` autêntico do Next.js 15 sem migrar framework/bundler agora; limite único de 64 MiB descomprimidos (Free e Paid); mantém portabilidade fora da Cloudflare |
| **ADR-03** | **Neon PostgreSQL (`aws-sa-east-1`, São Paulo) + Cloudflare Hyperdrive (`caching.disabled = true`)** *(substitui Supabase da v1.2.1)* | `[Fundador]` + `[Proposta Técnica]` | Supabase PostgreSQL; Cloudflare D1 (SQLite) | Mantém PostgreSQL completo no Brasil (JSONB, FTS português, `unaccent`, `pg_trgm`, `pgvector` futuro, triggers, RLS), adiciona ambientes independentes/branching e descarta D1 por incompatibilidade com FTS/RLS/JSONB nativos |
| **ADR-04** | **Drizzle ORM (`node-postgres` / `pg` por requisição via Hyperdrive) + Drizzle Kit com SQL explícito** | `[Fundador]` + `[Proposta Técnica]` | Prisma ORM; SQL puro | Aderência direta a `immutable_unaccent`, `tsvector`, `pg_trgm`, `FORCE RLS`, triggers e `set_config(..., true)`; migrações separadas do runtime via `DIRECT_DATABASE_URL` com aprovação manual em produção e estratégia **Expand/Contract** |
| **ADR-05** | **Better Auth + Drizzle Adapter (no próprio Neon, schema `auth` separado)** *(substitui Supabase Auth da v1.2.1)* | `[Fundador]` + `[Proposta Técnica]` | Supabase Auth; Clerk | Zero custo por MAU, dados de identidade no Brasil (`aws-sa-east-1`), zero vendor lock-in, transações atômicas próprias (`signUp`, sessões, reset de senha, LGPD) e separação de privilégios frente às tabelas clínicas |
| **ADR-06** | **Busca Médica Híbrida no PostgreSQL** (`portuguese` + `simple` + `immutable_unaccent` + `exact_aliases` + `pg_trgm`) atrás de `SearchProvider` | `[Fundador]` + `[Proposta Técnica]` | Algolia / Meilisearch / Typesense no dia 1 | Custo adicional zero no MVP, suporte explícito a siglas ambíguas, termos populares e diferenciação princípio ativo/nome comercial; expansível para `pgvector` na Fase 4 |
| **ADR-07** | **Painel Administrativo próprio (`/admin`)** com fluxo editorial e trava de fonte obrigatória | `[Fundador]` + `[Proposta Técnica]` | CMS genérico (Strapi, Sanity, Contentful) | Regras médicas sob medida (doses estruturadas, SUS por apresentação, regras de receituário, impacto cruzado de medicamentos, rollback revisado) |
| **ADR-08** | **Zero dados de pacientes (PHI) no servidor + IA bloqueada de publicação autônoma** | `[Fundador]` | Armazenar prontuários ou publicar via IA | Mantém o produto como plataforma de referência clínica; Modo de Preenchimento do Módulo 08 roda 100% client-side no navegador |
| **ADR-09** | **Identidade definitiva: CLINBASE** (nova identidade do projeto anteriormente denominado INSIGHTS) + Proposta A refinável + Modo Claro/Escuro desde o início | `[Fundador]` | Adiar Dark Mode ou manter nome provisório | Marca institucional em caixa alta; tema claro/escuro WCAG AA já entregue na Etapa 1.1 |
| **ADR-10** | **Versionamento por `published_snapshot` JSONB imutável + Rollback via revisão formal + Procedimento de manutenção excepcional** | `[Fundador]` + `[Proposta Técnica]` | Editar linhas publicadas in-place | Dupla trava no PostgreSQL (`REVOKE` + trigger), reconhecendo que administradores privilegiados (`clinbase_migrator`) não são bloqueados fisicamente — exigindo procedimento restrito/auditável para exceções legais e compatibilidade LGPD |
| **ADR-11** | **Defesa em profundidade: `ActorContext` (servidor) + `withActorTransaction()` (`set_config(..., true)`) + `FORCE RLS` + Roles separadas** | `[Fundador]` + `[Proposta Técnica]` | Confiar só na UI ou habilitar cache do Hyperdrive com RLS | Elimina vazamento no pooling transacional do Hyperdrive (cache desativado no binding principal), protege contra bugs de filtro e documenta explicitamente os limites do RLS frente a bugs de autenticação no servidor |
| **ADR-12** | **Acesso híbrido gratuito + Autodeclaração profissional sem verificação** | `[Fundador]` | Paywall ou exigir CRM no MVP | Consulta pública a conteúdos selecionados; cadastro gratuito sem assinatura e autodeclaração nunca apresentada como perfil verificado |
| **ADR-13** | **Urologia na taxonomia/piloto + Módulo 08 (Documentos Médicos) + Regras de Receituário na Farmacologia** | `[Fundador]` | Espalhar formulários pela biblioteca | 18 especialidades cadastradas (4 piloto: Cardiologia, Clínica Médica, Emergência e Urologia), `medication_dispensing_rules` com vigência regulatória e Módulo 08 com Modo de Aprendizagem e Modo de Preenchimento 100% client-side |

---

## 2. Análise de Riscos Técnicos (Atualizada v1.3)

| Risco | Severidade | Impacto | Mitigação Definida (v1.3) / Status |
| --- | --- | --- | --- |
| **Cache do Hyperdrive vazar dados sob RLS** | Crítica | Usuário B receber resultado em cache do Usuário A | **Mitigado por design:** `caching.disabled = true` obrigatório no binding principal do Hyperdrive + teste concorrente real antes de produção |
| **Vazamento de `set_config` entre transações no pooling do Hyperdrive** | Crítica | Contexto de papel/usuário contaminar requisição seguinte | **Mitigado por design:** toda consulta protegida roda em transação explícita via `withActorTransaction()` usando `set_config(..., true)` (3º parâmetro `true` = `SET LOCAL`) + validação em testes reais |
| **Bug em `getActorContext()` ou comprometimento do Worker forjar `app.actor_role`** | Alta | RLS confia no valor injetado por `clinbase_app` | **Risco residual gerenciado:** separar privilégios de `auth.*` vs. tabelas clínicas, nunca colocar `DIRECT_DATABASE_URL` no Worker, aplicar Zod allow-list, code review de segurança e testes negativos de chamadas diretas às APIs |
| **Manutenção privilegiada burlar trigger de imutabilidade em `content_versions`** | Média | Owner/superuser do banco pode desabilitar trigger | **Mitigado por governança:** `clinbase_migrator` isolada fora do Worker + procedimento restrito e auditável exigindo aprovação formal, backup prévio e reabilitação verificada |
| **Migração incompatível quebrar aplicação em produção** | Alta | Indisponibilidade durante deploy | **Mitigado por processo:** aprovação manual em produção, estratégia **Expand/Contract** e regra rígida de nunca publicar app dependendo de migração pendente |
| **Pausa/limite do plano Free em produção (Hyperdrive daily cap / Neon PITR 6h / cold start 5 min)** | Alta | Erros diários ou perda de janela de recuperação | **Mitigado por política:** planos gratuitos restritos a `dev`/`staging`; produção comercial exige **Workers Paid + Neon Launch/Scale (PITR 7–30 dias)** + `pg_dump` semanal criptografado em R2 |
| **Compatibilidade fina de `@opennextjs/cloudflare` + Better Auth + `pg` em `workerd`** | Média | Ajustes pontuais de polyfill/flags no bundle real do Worker | **Ainda pendente de validação prática:** será testado no **Bloco 1.2.1** e **Bloco 1.2.4** em `opennextjs-cloudflare preview` antes de qualquer homologação/produção |
| **Siglas médicas ambíguas e impacto cruzado de medicamentos** | Alta | Erro de consulta ou divergência entre fármaco e prescrição | `exact_aliases` sem unicidade + `ON DELETE RESTRICT` + `editorial_impact_alerts` |

### Restrições Operacionais da Proteção do Último Administrador (`public.profiles` — A1)
- **Nível de isolamento obrigatório:** transações que alterem, anonimizem ou excluam administradores em `public.profiles` (incluindo exclusões em cascata via `auth.auth_users`) devem utilizar **`READ COMMITTED`** (padrão do PostgreSQL e de `withActorTransaction`/`withAuthTransaction`) — não utilizar `REPEATABLE READ`, sob risco de reutilização de snapshot anterior ao commit concorrente.
- **Ordem de aquisição de locks:** não executar `SELECT ... FOR UPDATE` em `public.profiles` antes de adquirir o mecanismo de serialização do A1 (`trg_profiles_lock_admin_guard` / `pg_advisory_xact_lock`), evitando inversão de ordem de locks e deadlocks.

### Restrição Operacional do Cadastro Atômico (`auth.auth_users` — Migração 0003)
- **Proibição de cadastro direto via `clinbase_migrator`:** inserções diretas em `auth.auth_users` pela role `clinbase_migrator` não constituem um fluxo operacional suportado, pois o trigger atômico `trg_auth_users_create_initial_profile` (`SECURITY INVOKER`) insere em `public.profiles` sob `FORCE ROW LEVEL SECURITY`, dependendo da política RLS aplicável exclusivamente a `clinbase_auth` (`profiles_auth_insert_reader_only`). Todo cadastro de usuário deve ocorrer pelo fluxo Better Auth executando sob `clinbase_auth`.

---

## 3. Análise de Riscos Regulatórios, Jurídicos e Clínicos

> **Importante:** Esta análise tem caráter técnico-preventivo e **não substitui parecer jurídico ou regulatório especializado**.

- **ANVISA (SaMD — RDC nº 657/2022):** Biblioteca informacional sem PHI e sem recomendação individualizada automatizada mantém baixo risco no MVP; qualquer calculadora diagnóstica/terapêutica individualizada ou IA clínica futura exigirá avaliação regulatória prévia.
- **Responsabilidade clínica e documental (Módulo 08):** modelos oficiais versionados (ANVISA vigência 18/05/2026, Resolução CFM nº 2.381/2024, LME/CEAF e Manual da DO do MS); vedação de PDFs informais tentando imitar formulários controlados; trava na DO contra sugestões sem fundamentação clínica e contra assinatura em branco; separação clara entre LME e Relatório Médico para Demanda Judicial.
- **Direitos autorais:** redação 100% autoral com citação rigorosa das fontes primárias; proibição de copiar textos ou tabelas protegidas.
- **LGPD (Lei nº 13.709/2018):** residência de dados no Brasil (`Neon aws-sa-east-1`), zero PHI no servidor (Modo de Preenchimento 100% client-side), exclusão/anonimização de conta compatível com integridade de `content_versions`, proibição absoluta de copiar dados reais de produção para `dev` ou `staging`.
- **Verificação da marca `CLINBASE` `[Pendente]`:** ainda **não** há confirmação jurídica de disponibilidade — pendente checagem de domínios, redes sociais, busca no INPI e possíveis conflitos no setor médico/tecnológico.

---

## 4. Riscos e Questões Ainda Não Resolvidos (Abertos Antes da Produção)

1. **Validação empírica em runtime (`workerd`) do conjunto `@opennextjs/cloudflare` + Hyperdrive (`pg`) + Better Auth + `set_config(..., true)`** — será o foco de verificação técnica nos Blocos 1.2.1 e 1.2.4 antes de qualquer ambiente de homologação/produção.
2. **Provedor de e-mail transacional e domínio remetente** — confirmação de conta e recuperação de senha do Better Auth exigirão configuração de domínio verificado (SPF/DKIM/DMARC) em provedor como Resend antes de abrir para usuários reais.
3. **Verificação jurídica/comercial da marca `CLINBASE`** (domínio, redes sociais, INPI e conflitos).
4. **Operação de curadoria dos conteúdos-piloto reais** nas 4 especialidades (Cardiologia, Clínica Médica, Emergência e Urologia) e no Módulo 08.
5. **Parecer jurídico/regulatório pré-lançamento** (Termos de Uso, Política de Privacidade LGPD, política de retenção/anonimização de autoria editorial e enquadramento não-SaMD).
6. **Fonte comercial autorizada de preços de farmácias** (Fase 3).
