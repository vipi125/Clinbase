# CLINBASE — Governança Permanente do Projeto

> **"Conhecimento clínico. Decisões mais fundamentadas."**

**Documento:** Constituição e Diretriz Central de Governança  
**Status:** Vigente e obrigatória para todas as atividades técnicas, clínicas, visuais e documentais da CLINBASE  
**Regra operacional vinculada:** [`.agents/rules/clinbase-governance.md`](../.agents/rules/clinbase-governance.md)  
**Ponto de entrada do workspace:** [`AGENTS.md`](../AGENTS.md)

Este documento é a **fonte oficial única de governança da CLINBASE**. Ele não substitui nem duplica as especificações especializadas já existentes (política de fontes, política editorial, arquitetura, schema e regras de design); ao contrário, estabelece a hierarquia que as integra de forma coerente e contínua, evitando dispersão de escopo, complexidade prematura ou contradições entre tarefas.

---

## 1. Identidade Inalterável do Produto

A **CLINBASE** (grafia institucional sempre em maiúsculas) é uma **plataforma brasileira de conhecimento clínico e terapêutico**, voltada a estudantes de Medicina, internos, residentes, médicos generalistas e especialistas.

### Propósito central
Organizar, conectar e tornar rapidamente consultável o conhecimento necessário à prática clínica por meio de seus módulos integrados:
- **Biblioteca Clínica** estruturada por especialidade e hierarquia de capítulos.
- **Farmacologia** com DCB, apresentações, posologias, ajustes e requisitos de prescrição/dispensação.
- **Prescrição Médica** estruturada por contexto assistencial.
- **Protocolos e Diretrizes** com linhas terapêuticas e algoritmos revisados.
- **Inteligência Científica, Fontes e Evidências** com rastreabilidade exata, citações ABNT/Vancouver e monitoramento de atualizações.
- **Integração com SUS e Realidade Brasileira** (RENAME, CONITEC, PCDT, ANVISA e aplicabilidade nacional).
- **Inteligência Econômica** desacoplada e baseada em localização configurável (sempre separando preço regulatório CMED de preço comercial autorizado).
- **Documentos e Formulários Médicos** (receituários, atestados, laudos/LME/CEAF e Declaração de Óbito).

### O que a CLINBASE NÃO é
- Não é prontuário eletrônico (PEP) e **não armazena dados de pacientes**.
- Não é rede social.
- Não é chatbot genérico.
- Não é agregador indiscriminado de artigos ou links sem curadoria.

Toda nova funcionalidade deve fortalecer diretamente essa identidade. Ideias que não contribuam claramente para o propósito central devem ser questionadas antes de entrar no roadmap.

---

## 2. Princípios Obrigatórios

### 2.1. Não desenvolver sem propósito
Antes de implementar qualquer funcionalidade, confirmar objetivamente:
1. Qual problema real resolve?
2. Para qual perfil de usuário?
3. Em qual módulo existente se encaixa?
4. Qual benefício concreto entrega?
5. Já existe solução semelhante ou extensível no código?
6. Qual o impacto arquitetural e de segurança?
7. Qual o custo contínuo de manutenção?
8. É realmente necessário no estágio atual do produto?

É proibido implementar recursos apenas por conveniência técnica ou interesse especulativo.

### 2.2. Não criar complexidade prematura
Evitar sistematicamente:
- Abstrações sem necessidade comprovada.
- Microserviços prematuros ou camadas indiretas sem ganho real.
- Duplicação de serviços, rotas, componentes ou tabelas já existentes.
- Dependências externas desnecessárias.
- Automações sem utilidade operacional concreta.
- Infraestrutura incompatível com o estágio atual do produto.

Preferir sempre soluções simples, explícitas, seguras, testáveis e extensíveis.

### 2.3. Não inventar progresso
É **estritamente proibido** declarar que algo está:
- **Implementado**, quando apenas foi documentado.
- **Integrado**, quando apenas existe interface sem persistência ou serviço real.
- **Verificado**, quando apenas foi localizado ou pesquisado sem checagem efetiva.
- **Validado**, quando não passou pelos testes pertinentes.
- **Pronto para produção**, quando não foi validado nesse ambiente.

Todo relatório deve distinguir claramente o que foi **planejado**, **pesquisado**, **verificado**, **implementado**, **testado** e **pendente**.

### 2.4. Não inventar conhecimento médico
Em confluência integral com [`SOURCE_POLICY.md`](./clinical/SOURCE_POLICY.md) e [`EDITORIAL_POLICY.md`](./clinical/EDITORIAL_POLICY.md):
- Toda informação clínica, posológica, regulatória ou de acesso ao SUS deve possuir fundamentação identificável.
- É obrigatório distinguir explicitamente: **evidência científica**, **recomendação clínica**, **consenso**, **protocolo oficial**, **situação regulatória**, **incorporação no SUS** e **opinião editorial**.
- É proibido inventar fontes, doses, recomendações, referências, localizações (página/seção/parágrafo) ou status regulatórios.
- Todo conteúdo clínico deve passar pelo fluxo formal de revisão humana (`Rascunho → Em revisão → Aprovado → Publicado via published_snapshot`). Nenhuma automação ou IA pode publicar alterações clínicas automaticamente.

### 2.5. Preservar a realidade brasileira
- A aplicabilidade brasileira é prioridade estrutural.
- Diretrizes internacionais são valiosas, mas **jamais** podem ser apresentadas automaticamente como protocolo brasileiro vigente.
- Posicionamento de sociedades brasileiras, protocolos do Ministério da Saúde/PCDT, registro sanitário na ANVISA, incorporação no SUS (CONITEC/RENAME) e disponibilidade física local devem ser registrados separadamente — registro na ANVISA não equivale a incorporação no SUS, e incorporação não equivale a disponibilidade imediata.

### 2.6. Preservar a arquitetura aprovada
Toda implementação deve respeitar a arquitetura oficial consolidada em [`SYSTEM_ARCHITECTURE.md`](./architecture/SYSTEM_ARCHITECTURE.md), [`DATABASE_SCHEMA.md`](./architecture/DATABASE_SCHEMA.md) e [`TECHNICAL_DECISIONS.md`](./architecture/TECHNICAL_DECISIONS.md):
- **Aplicação:** Next.js App Router, React, TypeScript `strict`, Tailwind CSS.
- **Execução / Borda:** Cloudflare Workers via `@opennextjs/cloudflare` (OpenNext).
- **Banco e Conexão:** Neon PostgreSQL + Cloudflare Hyperdrive (cache desativado nos bindings transacionais) + Drizzle ORM + migrações SQL explícitas fora do Worker.
- **Autenticação e Segurança:** Better Auth em schema `auth` isolado, papéis de banco separados (`clinbase_migrator`, `clinbase_auth`, `clinbase_app`), `ActorContext` verificado no servidor, `ENABLE` + `FORCE ROW LEVEL SECURITY` (`default-deny`), trilha imutável de auditoria (`audit_logs`, `source_verification_logs`), imutabilidade de `content_versions`/`published_snapshot` e separação rigorosa de ambientes (`dev`, `staging`, `production`).

Não substituir tecnologias nem reformular a arquitetura por preferência pessoal do agente. Qualquer alteração estrutural exige justificativa concreta, análise de impacto, alternativas avaliadas, consequências e plano de migração registrados em [`TECHNICAL_DECISIONS.md`](./architecture/TECHNICAL_DECISIONS.md).

---

## 3. Controle de Escopo e Antidelírio

Nenhuma tarefa específica pode ser interpretada como autorização para reinventar ou redesenhar a CLINBASE.

É proibido:
- Criar módulos não solicitados sem justificativa objetiva.
- Expandir o escopo indefinidamente ou reescrever código funcional sem necessidade.
- Antecipar integrações sem fonte oficial, autorização ou viabilidade verificada.
- Introduzir inteligência artificial em fluxos onde lógica determinística é mais segura e auditável.
- Transformar ideias de fases futuras em requisitos obrigatórios do momento.
- Criar arquiteturas complexas para problemas simples.

**Conduta obrigatória:**
- Oportunidades úteis fora do escopo atual devem ser registradas apenas como sugestão futura, sem implementação automática.
- Defeitos reais que comprometam segurança, integridade ou funcionamento dentro do fluxo tocado podem ser corrigidos no escopo estritamente necessário.
- Caso uma solicitação entre em conflito com segurança, política científica, visão do produto ou decisões arquiteturais aprovadas, apontar o conflito com clareza e propor a alternativa mais simples e segura antes de executar mudanças substanciais.

---

## 4. Hierarquia de Decisões

Em caso de conflito entre requisitos ou abordagens, prevalece estritamente esta ordem:

1. **Segurança dos usuários e dos dados** (autenticação, RBAC, `FORCE RLS`, `ActorContext`, proteção contra vazamentos e LGPD).
2. **Integridade científica e segurança clínica** (fontes verificáveis, revisão humana, imutabilidade de versões publicadas, realidade brasileira).
3. **Visão e identidade da CLINBASE**.
4. **Arquitetura e decisões técnicas formalmente aprovadas**.
5. **Requisitos funcionais e critérios de aceitação**.
6. **Experiência do usuário e design editorial**.
7. **Conveniência de implementação**.

Nenhuma decisão pontual invalida silenciosamente uma decisão estrutural anterior. Toda alteração de decisão aprovada deve registrar: decisão anterior, motivo, problema que justifica a mudança, alternativas consideradas, consequências e plano de migração (quando aplicável).

---

## 5. Documentação como Fonte de Verdade

A documentação oficial em `/docs` deve permanecer coerente entre si e com o código real:
- Produto: [`PRODUCT_VISION.md`](./product/PRODUCT_VISION.md), [`PRD.md`](./product/PRD.md), [`ROADMAP.md`](./product/ROADMAP.md), [`USER_FLOWS.md`](./product/USER_FLOWS.md).
- Arquitetura: [`SYSTEM_ARCHITECTURE.md`](./architecture/SYSTEM_ARCHITECTURE.md), [`DATABASE_SCHEMA.md`](./architecture/DATABASE_SCHEMA.md), [`TECHNICAL_DECISIONS.md`](./architecture/TECHNICAL_DECISIONS.md).
- Clínica e Governança: [`PROJECT_GOVERNANCE.md`](./PROJECT_GOVERNANCE.md), [`CONTENT_MODEL.md`](./clinical/CONTENT_MODEL.md), [`SOURCE_POLICY.md`](./clinical/SOURCE_POLICY.md), [`EDITORIAL_POLICY.md`](./clinical/EDITORIAL_POLICY.md).
- Design: [`DESIGN_SYSTEM.md`](./design/DESIGN_SYSTEM.md), [`UI_GUIDELINES.md`](./design/UI_GUIDELINES.md).
- Qualidade e Operação: [`TEST_STRATEGY.md`](./testing/TEST_STRATEGY.md), [`ACCEPTANCE_CRITERIA.md`](./testing/ACCEPTANCE_CRITERIA.md), [`DEVELOPMENT_GUIDE.md`](./DEVELOPMENT_GUIDE.md), [`README.md`](./README.md).

**Regras documentais:**
- Atualizar **somente** os documentos efetivamente impactados por cada tarefa.
- Não criar documentos paralelos ou concorrentes que repitam regras já estabelecidas.
- Não manter informações contraditórias entre arquivos; quando uma decisão for substituída, atualizar a fonte oficial indicando o que deixou de vigorar.

---

## 6. Roadmap e Priorização

Toda nova demanda deve ser classificada em uma das seis categorias:
- **Essencial para o núcleo**
- **Necessária para segurança ou conformidade**
- **Melhoria funcional**
- **Melhoria de experiência**
- **Integração futura**
- **Ideia experimental**

### Ordem estrutural de prioridade
1. Funcionalidades centrais incompletas.
2. Segurança, RLS, auditoria e confiabilidade operacional.
3. Conteúdo clínico e científico revisado.
4. Farmacologia e prescrição médica estruturada.
5. SUS, RENAME e protocolos brasileiros.
6. Busca médica, rastreabilidade e experiência de consulta.
7. Monitoramento de atualizações e automações seguras.
8. Expansões futuras justificadas.

Maturidade do produto mede-se por módulos funcionais, integrados, seguros e testados — não por volume de recursos inacabados.

---

## 7. Padrão de Implementação e Qualidade

### Fluxo padrão de execução
1. Consultar esta governança e as regras aplicáveis ao escopo.
2. Inspecionar o estado real do código e dos testes existentes.
3. Delimitar o escopo exato da tarefa.
4. Reutilizar serviços, schemas, componentes e utilitários já existentes.
5. Planejar a menor implementação adequada, segura e sustentável.
6. Implementar respeitando a arquitetura e o design system.
7. Executar os testes e validações pertinentes.
8. Atualizar apenas a documentação impactada.
9. Verificar ausência de regressões.
10. Relatar resultados com fatos verificáveis.

Evitar repetir auditorias já encerradas ou refazer etapas comprovadamente concluídas sem justificativa técnica concreta.

### Critérios mínimos de conclusão
Uma tarefa só pode ser declarada concluída quando atender aos critérios aplicáveis ao seu escopo:
- Código consistente e aderente ao TypeScript `strict`.
- `typecheck` e `lint` aprovados.
- Testes unitários, de UI e/ou integração pertinentes aprovados (conforme [`TEST_STRATEGY.md`](./testing/TEST_STRATEGY.md)).
- Build (`next build` e/ou `build:cf`) aprovado quando aplicável.
- Segurança (`ActorContext`, `FORCE RLS`, validação de entrada, ausência de segredos) preservada.
- Documentação impactada atualizada.
- Interface coerente com o Design System e regras visuais (quando houver UI).
- Ausência de regressões identificadas.

Se algum teste ou verificação não puder ser executado, registrar explicitamente o motivo — nunca mascarar falhas nem substituir validação real por afirmações.

---

## 8. Experiência Visual (Confluência com Regras de Frontend)

A identidade visual editorial da CLINBASE (credibilidade científica, organização, clareza, profissionalismo, densidade informacional equilibrada e contraste WCAG AA em claro/escuro) é regida em conjunto com:
- [`.agents/rules/frontend-design.md`](../.agents/rules/frontend-design.md)
- [`.agents/skills/clinbase-frontend-design/SKILL.md`](../.agents/skills/clinbase-frontend-design/SKILL.md) (e suas referências em `references/`)
- [`DESIGN_SYSTEM.md`](./design/DESIGN_SYSTEM.md) e [`UI_GUIDELINES.md`](./design/UI_GUIDELINES.md)

Em caso de dúvida entre estética e segurança/clareza clínica, aplica-se a Hierarquia de Decisões da Seção 4. Tarefas pontuais não devem redesenhar a plataforma inteira.

---

## 9. Autonomia e Limites Operacionais

### Autonomia concedida ao agente (executar sem interromper para pedir permissão)
- Corrigir bugs e inconsistências técnicas dentro do escopo.
- Refatorar código interno preservando contratos e comportamento.
- Escrever e aprimorar testes automatizados.
- Atualizar documentação impactada.
- Executar migrações locais reversíveis em ambiente de desenvolvimento (`dev`).
- Melhorar acessibilidade e resolver falhas de integração.

### Operações que exigem autorização explícita prévia
- Deploy em produção ou alteração destrutiva em produção.
- Exclusão de dados reais ou contas reais de usuários.
- Qualquer operação irreversível em serviços externos.
- Contratação de recursos pagos ou custos relevantes não autorizados.
- Mudanças arquiteturais substanciais que alterem decisões formalmente aprovadas.
- Exposição ou compartilhamento de credenciais (proibido em qualquer cenário).

---

## 10. Verificação Interna Pré-Tarefa e Manutenção

Antes de executar qualquer solicitação na CLINBASE, o agente deve realizar internamente — **sem transformar em questionário ao usuário** — a checagem de aderência:
- Alinhamento com a identidade do produto e escopo solicitado.
- Existência prévia de solução reutilizável.
- Respeito à arquitetura, segurança e política científica.
- Proporcionalidade, simplicidade e critérios claros de conclusão.

Se tudo estiver coerente, executar diretamente. Se houver conflito real com esta governança, expor a divergência e propor a alternativa mais simples e compatível.

Esta constituição evolui com o produto somente mediante decisão formal justificada; prompts pontuais não revogam silenciosamente seus princípios fundamentais.
