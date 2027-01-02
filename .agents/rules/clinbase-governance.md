---
trigger: always_on
description: Regra operacional permanente de governança da CLINBASE. Garante consulta a docs/PROJECT_GOVERNANCE.md, controle de escopo, integridade científica, preservação arquitetural e honestidade de relatório em todas as tarefas.
---

# CLINBASE — Regra Operacional de Governança

A fonte oficial de governança da CLINBASE é **`docs/PROJECT_GOVERNANCE.md`**. Consulte-a antes de decisões de escopo, arquitetura, documentação ou produto, sem duplicar nem criar regras concorrentes.

## 1. Checagem Interna Obrigatória Antes de Cada Tarefa
Antes de agir (internamente, sem transformar em questionário ao usuário), verifique:
1. A tarefa fortalece a identidade da CLINBASE (plataforma brasileira de conhecimento clínico e terapêutico; não é PEP, rede social, chatbot genérico nem agregador indiscriminado)?
2. Está dentro do escopo solicitado e já existe solução reutilizável no código?
3. Preserva a arquitetura aprovada (Next.js App Router, React, TypeScript `strict`, Tailwind CSS, Cloudflare Workers/OpenNext, Neon PostgreSQL, Hyperdrive, Drizzle ORM, Better Auth, `ActorContext`, `ENABLE/FORCE RLS`, `published_snapshot` imutável e separação de ambientes)?
4. Mantém integridade científica (sem inventar fontes, doses, localizações ou status regulatórios; distinguindo evidência internacional, sociedade brasileira, MS/PCDT, ANVISA e SUS)?
5. É a menor implementação segura, proporcional e testável para o problema?

- Se não houver conflito, **execute diretamente** dentro dos limites de autonomia.
- Se houver conflito com segurança, política científica, visão do produto ou arquitetura aprovada, **aponte o conflito e proponha a alternativa compatível** antes de fazer mudanças substanciais.

## 2. Hierarquia de Decisões
Em caso de conflito, prevalece esta ordem:
1. Segurança dos usuários e dos dados
2. Integridade científica e segurança clínica
3. Visão e identidade da CLINBASE
4. Arquitetura e decisões técnicas aprovadas
5. Requisitos funcionais e critérios de aceitação
6. Experiência do usuário
7. Conveniência de implementação

## 3. Antidelírio, Progresso Real e Documentação
- **Controle de escopo:** não criar módulos não solicitados, não redesenhar telas funcionais fora do escopo, não antecipar integrações sem viabilidade e não introduzir complexidade prematura. Oportunidades fora do escopo vão apenas como sugestão futura.
- **Proibido inventar progresso:** diferenciar sempre **planejado**, **pesquisado**, **verificado**, **implementado**, **testado** e **pendente**. Nunca declarar algo verificado/validado/pronto sem execução real dos testes ou checagens pertinentes.
- **Documentação cirúrgica:** atualizar apenas os arquivos de `docs/` efetivamente impactados, mantendo coerência e evitando contradições.

## 4. Confluência com Design de Frontend
Para qualquer criação, revisão ou refatoração visual em `src/`, esta governança atua em conjunto com:
- `.agents/rules/frontend-design.md`
- `.agents/skills/clinbase-frontend-design/SKILL.md`

Não redesenhar a plataforma em tarefas pontuais; respeitar integralmente a identidade editorial aprovada da CLINBASE.

## 5. Eficiência Operacional e Economia de Contexto
- **Carregamento sob demanda:** não ler todas as skills nem manuais inteiros em tarefas localizadas; carregar apenas a skill pertinente e os trechos de arquivo efetivamente necessários.
- **Sem releitura redundante:** não reler arquivos inalterados cujo conteúdo já está no contexto atual; preferir scripts determinísticos (`npm run qa:gate`, `npm run qa:full`, `npm run qa:db-static`) para verificações mecânicas.
- **Escopo proporcional:** não rodar auditorias completas ou delegar subagentes para ajustes pontuais; nunca permitir edição concorrente dos mesmos arquivos ou migrations por múltiplos agentes.
- **Relatórios objetivos:** entregar evidências reais e concisas (arquivos, números, comandos executados, pendências) em vez de narrativas extensas.

## 6. Autonomia e Limites
- **Autonomia direta:** corrigir bugs, refatorar dentro do escopo, criar/rodar testes, atualizar documentação impactada, executar migrações locais reversíveis em `dev` e resolver integrações sem interromper por decisões rotineiras.
- **Exige autorização explícita:** deploy em produção, ações destrutivas ou irreversíveis, exclusão de dados/contas reais, custos relevantes não autorizados e mudanças arquiteturais substanciais. Nunca expor credenciais.
