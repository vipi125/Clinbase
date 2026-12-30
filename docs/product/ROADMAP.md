# Roadmap de Desenvolvimento — CLINBASE

**Versão:** 1.3 (Arquitetura de Referência — Cloudflare Workers + Hyperdrive + Neon PostgreSQL + Better Auth)  
**Princípio orientador `[Fundador]`:** Entregas pequenas, realistas, documentadas, testáveis e verificáveis — começando enxuto pelo núcleo clínico (biblioteca, farmacologia e prescrições) e evoluindo em seguida para o módulo dedicado de Documentos Médicos, sem comprometer segurança, qualidade nem capacidade de crescimento.

---

## Visão Macro das Fases

```mermaid
flowchart LR
    F0["Fase 0: Planejamento & Arquitetura v1.3"] --> F1A["Fase 1A: Núcleo MVP (Etapas 1.1–1.7)"]
    F1A --> F1B["Fase 1B: Módulo 08 — Documentos Médicos (Etapa 1.8)"]
    F1B --> F2["Fase 2: SUS Oficial, Protocolos Avançados e Fluxogramas"]
    F2 --> F3["Fase 3: Inteligência Econômica Regional"]
    F3 --> F4["Fase 4: Monitoramento Assistido por IA e Busca Semântica"]
```

---

## Fase 0 — Planejamento, Identidade e Revisão de Infraestrutura
- **Status:** Documentação consolidada em **v1.3** (Bloco 1.2.0 — Cloudflare Workers via OpenNext + Hyperdrive + Neon `aws-sa-east-1` + Better Auth + Drizzle + R2). Etapa 1.1 concluída, refinada editorialmente (Ondas 1–4) e sincronizada no GitHub. Aguardando aprovação para iniciar o **Bloco 1.2.1**.

---

## Fase 1 — MVP v0.1 (8 Etapas Incrementais e Verificáveis) `[Proposta Técnica]`

Cada etapa possui escopo fechado, testes automatizados e critérios objetivos de aceitação (ver [ACCEPTANCE_CRITERIA.md](../testing/ACCEPTANCE_CRITERIA.md)). O **Módulo 08 (Documentos Médicos)** já nasce previsto na taxonomia, navegação e schema de banco desde a Etapa 1.2, com implementação funcional dedicada na **Etapa 1.8**, logo após a consolidação das funcionalidades fundamentais de biblioteca, farmacologia e prescrições.

### Etapa 1.1 — Setup do Projeto, Identidade Visual (Proposta A), Modo Claro/Escuro, Refinamento Editorial e Shell Responsivo `[CONCLUÍDA]`
- Inicialização do projeto Next.js 15 (App Router) + React 19 + TypeScript estrito + Tailwind CSS 4 + `next-themes` + ESLint + Vitest.
- Aplicação dos tokens de cor e tipografia do **CLINBASE** para **tema claro e tema escuro** (WCAG AA em ambos), sem flash visual ao carregar.
- Implementação da direção conceitual **Proposta A**, shell responsivo, 4 especialidades-piloto (incluindo Urologia), rota `/documentos`, skill editorial `.agents/skills/clinbase-frontend-design` e refinamento anti-AI-design (Ondas 1–4), versionados no GitHub.

### Etapa 1.2 — Infraestrutura Cloudflare + Banco Neon (`v1.3`), Migrações, RLS, Acesso Híbrido e Better Auth
Executada em **5 blocos pequenos e verificáveis**:
- **Bloco 1.2.0 (Documentação v1.3 — CONCLUÍDO):** Alinhamento documental da arquitetura de referência Cloudflare Workers (`@opennextjs/cloudflare`) + Hyperdrive (`caching.disabled = true`) + Neon `aws-sa-east-1` + Drizzle + Better Auth + R2 + Expand/Contract.
- **Bloco 1.2.1 (Configuração Cloudflare + Dependências):** Instalação de `drizzle-orm`, `pg`, `zod`, `better-auth`, `drizzle-kit`, `@opennextjs/cloudflare` e `wrangler`; criação de `wrangler.jsonc` (`nodejs_compat`, `observability.enabled` + `traces.enabled`, placement próximo a `aws-sa-east-1`, binding Hyperdrive sem cache), `open-next.config.ts` e `.env.example`; validação de build local Next.js + OpenNext.
- **Bloco 1.2.2 (Schema Drizzle + Migrações SQL v1.3):** Schema completo dos 8 módulos + schema `auth` (Better Auth separado), função `immutable_unaccent`, roles `clinbase_migrator`/`clinbase_auth`/`clinbase_app`, triggers de imutabilidade em `content_versions` e proteção de `profiles.role`, `FORCE ROW LEVEL SECURITY` via `set_config(..., true)`, `CHECK` anti-ciclo e seed estrutural das 18 especialidades (sem dados médicos fictícios).
- **Bloco 1.2.3 (Better Auth, `ActorContext`, `withActorTransaction` e Telas):** Implementação do Better Auth com transações atômicas próprias, `getActorContext()`, `withActorTransaction()` (garantindo `set_config(..., true)` e queries protegidas na mesma transação), rotas `/entrar`, `/cadastro` e `/perfil` com autodeclaração (nunca apresentada como verificação), UF/município e tema.
- **Bloco 1.2.4 (Validação Real no Neon `dev` + Testes de Segurança, Pooling e Imutabilidade):** Execução das migrações via `DIRECT_DATABASE_URL` no ambiente independente `dev` (zero dados reais de produção), seed das 18 especialidades e bateria de testes reais validando: imutabilidade de `content_versions` sob `clinbase_app`, bloqueio de alteração de `profiles.role`, chamadas diretas negadas às APIs como `anon`/`reader`, isolamento concorrente de `set_config(..., true)` sob pooling transacional e login/cadastro no navegador.
- **Entregável verificável:** Infraestrutura Cloudflare + Neon + Better Auth + Drizzle validada ponta a ponta, com separação estrita de migrações vs. runtime e zero credencial administrativa no Worker.

### Etapa 1.3 — Painel Administrativo (Parte 1): Especialidades, Fontes, Doenças, Protocolos e Versionamento
- Painel `/admin` protegido por `ActorContext` + RBAC (`editor`, `clinical_reviewer`, `admin`).
- CRUD de Especialidades, Fontes/Referências, Doenças (árvore hierárquica com validação anti-ciclo), Seções modulares e Linhas Terapêuticas.
- Fluxo editorial completo (`draft` → `in_review` → `published` → `archived`), seleção de visibilidade (`public_selected` vs. `authenticated_only`), bloqueio de publicação sem referência vinculada, geração de **`published_snapshot` JSON imutável**, histórico de versões, **restauração controlada (rollback via nova revisão e publicação formal)** e gravação em `audit_logs`.
- **Entregável verificável:** Criação, edição sem afetar a versão no ar, publicação, snapshot imutável, rollback revisado e testes de acesso negado para `reader`/`editor`.

### Etapa 1.4 — Painel Administrativo (Parte 2): Farmacologia, Regras de Receituário, Prescrições e SUS Validado
- CRUD de Medicamentos, Apresentações, Posologias (com FKs opcionais para apresentação/doença e separação clara de dose por administração/diária/peso/máxima), Interações, **Requisitos de prescrição e dispensação (`medication_dispensing_rules`)** e Prescrições Estruturadas (vinculáveis a doenças e linhas terapêuticas).
- Cadastro de enquadramento SUS (habilitado apenas com fonte verificada) e alerta editorial de impacto cruzado quando um medicamento referenciado por doenças ou prescrições for atualizado.
- Integração da farmacologia, regras de receituário e prescrições ao motor de `published_snapshot` e versionamento.
- **Entregável verificável:** Fluxo editorial completo de medicamentos, regras de dispensação e prescrições com rastreabilidade, snapshot coerente sem alteração retroativa e detecção de dependências cruzadas.

### Etapa 1.5 — Experiência Clínica: Biblioteca, Navegação Hierárquica e Conteúdos-Piloto
- Sumário lateral hierárquico dinâmico carregado do banco (diferenciando especialidades com conteúdo publicado de especialidades em preparação).
- Página completa de Doença lendo do `published_snapshot` (blocos copiáveis, índice interno, linhas terapêuticas, selo editorial, histórico de alterações e referências).
- Regra de acesso híbrido em ação: consulta aberta para itens `public_selected` e convite limpo de cadastro gratuito para itens `authenticated_only`.
- Validação com **conteúdos-piloto reais** (fornecidos/revisados com fontes verificáveis) nas 4 especialidades-piloto: **Cardiologia, Clínica Médica, Emergência e Urologia** (sem limitar o sistema a elas).
- **Entregável verificável:** Leitura fluida em desktop/tablet/celular (claro e escuro), cópia limpa de blocos e controle de visibilidade verificado.

### Etapa 1.6 — Experiência Clínica: Catálogo Farmacológico, Regras de Receituário e Prescrições Copiáveis
- Catálogo pesquisável/filtrável de medicamentos + Ficha Farmacológica completa (incluindo a seção **Requisitos de prescrição e dispensação** com tipo de receituário, vias, retenção, validade, limite de quantidade, notificação específica, tratamento prolongado e versão vigente do modelo oficial) + Drawer rápido a partir de doenças e prescrições.
- Visualização de prescrições por contexto com diferenciação de doses (administração/diária/peso/máxima) e botões de **Copiar item** e **Copiar prescrição completa**.
- Exibição estrita de SUS e dados econômicos **apenas quando existirem dados reais e fontes confiáveis** (caso contrário, estado transparente).
- **Entregável verificável:** Integração bidirecional Doença ↔ Protocolo ↔ Prescrição ↔ Medicamento/Receituário testada de ponta a ponta.

### Etapa 1.7 — Busca Médica Global, Favoritos, Histórico e Prontidão do Núcleo MVP
- Busca Global unificada (`portuguese` + `simple` + `immutable_unaccent` + `exact_aliases` + `pg_trgm`) acessível no topo e por `Ctrl+K`:
  - Priorização de correspondência exata.
  - Agrupamento por categorias (Doenças, Medicamentos, Princípios ativos, Nomes comerciais, Protocolos, Prescrições e, na Etapa 1.8, Documentos Médicos).
  - Suporte a siglas ambíguas, sinônimos/termos populares e diferenciação explícita entre princípio ativo e nome comercial.
  - Filtragem automática de visibilidade (`anon` vs. autenticado).
- Favoritos e Histórico de consultas (exclusivos para usuários autenticados, com limpeza sob demanda).
- Auditoria de contraste WCAG AA (claro e escuro), testes de chamadas diretas às APIs/RLS, checklist de backups e deploy em ambiente de staging/piloto.
- **Entregável verificável:** Núcleo clínico do MVP pronto para validação com usuários-piloto reais.

### Etapa 1.8 — Módulo 08: Documentos e Formulários Médicos (Implementação Dedicada Pós-Núcleo)
- Painel editorial `/admin/documentos` para cadastrar, versionar (com vigência normativa e `published_snapshot`) e revisar guias de documentos oficiais vinculados a fontes verificáveis (ANVISA, CFM, Ministério da Saúde).
- Aba **`Documentos médicos`** (próxima de Prescrições) com busca própria e as 4 grandes áreas:
  1. Receituários e prescrições (integrado às regras de dispensação da farmacologia e versões vigentes ANVISA).
  2. Atestados e declarações médicas (Resolução CFM nº 2.381/2024).
  3. Laudos e solicitações de medicamentos (CEAF/PCDT/LME separados do Relatório Médico para Demanda Judicial).
  4. Declaração de Óbito (Manual do MS, sequência causal Parte I/II, IML/SVO e travas obrigatórias).
- Implementação dos dois modos obrigatórios em cada documento: **Modo de Aprendizagem** e **Modo de Preenchimento** (100% client-side na memória do navegador, comprovado por teste automatizado sem envio de dados de pacientes ao servidor).
- **Entregável verificável:** Módulo completo de Documentos Médicos funcionando com rastreabilidade normativa, modelos oficiais versionados e zero persistência de PHI.

---

## Fase 2 — Fontes Oficiais Brasileiras, Protocolos Avançados e Fluxogramas
- Ingestão assistida e estruturada de bases oficiais (após verificação técnica e legal de formato/licença): RENAME, CONITEC (PCDTs), CMED (teto regulatório claramente separado de preço real) e referências ANVISA.
- Expansão progressiva das demais especialidades cadastradas.
- Comparador lado a lado de medicamentos e alternativas terapêuticas.
- Fluxogramas e algoritmos clínicos interativos + pastas/coleções de favoritos e notas privadas do usuário.

---

## Fase 3 — Inteligência Econômica Regional (Módulo 06 Completo)
- Contratação/integração de fonte autorizada de preços praticados em farmácias por UF/município.
- Estimativa de custo por tratamento completo cruzando prescrição, apresentações comerciais e faixas regionais.
- Comparação econômica entre opções terapêuticas (genérico, similar, referência e disponibilidade validada no SUS).

---

## Fase 4 — Monitoramento Assistido por IA e Busca Semântica
- Busca híbrida (Full-Text + semântica via `pgvector` ou provedor dedicado acoplado à mesma interface `SearchProvider`, sem reconstruir o mecanismo de busca).
- Pipeline de monitoramento de atualizações de diretrizes, PCDTs, RENAME e bulas: IA identifica alterações e abre **proposta de revisão** na fila do `/admin`.
- **Barreira absoluta:** IA nunca publica alterações automaticamente; toda mudança exige revisão humana qualificada.
- Avaliação regulatória formal (ANVISA / RDC nº 657/2022) antes de qualquer recurso de suporte clínico individualizado.
