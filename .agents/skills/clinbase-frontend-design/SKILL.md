---
name: clinbase-frontend-design
description: Diretrizes autorais de design editorial, auditoria visual anti-AI-design e padrões de componentes para a interface do CLINBASE. Usar antes de auditar, criar ou refatorar páginas e componentes em src/.
---

# CLINBASE Frontend Design Skill

Esta skill orienta o design e a revisão crítica da interface do **CLINBASE** — plataforma brasileira de conhecimento clínico e terapêutico (*"Conhecimento clínico. Decisões mais fundamentadas."*).

## Quando usar esta skill

- Ao realizar auditorias visuais de páginas e componentes existentes.
- Ao projetar novos módulos (Biblioteca Clínica, Farmacologia, Prescrições, Documentos Médicos, Painel Editorial).
- Ao refatorar telas que apresentem aparência genérica de template SaaS ou clichês de UI gerada por IA.

## Referências obrigatórias

Leia os guias de apoio conforme a tarefa:
1. [visual-identity.md](./references/visual-identity.md) — Essência da marca CLINBASE, Proposta A, paleta em modo claro e escuro, tipografia editorial e proporção de cores.
2. [component-guidelines.md](./references/component-guidelines.md) — Regras de composição para barra superior, sumário lateral, página inicial, listas de especialidades/módulos, blocos clínicos copiáveis, prescrições e documentos médicos.
3. [anti-ai-design.md](./references/anti-ai-design.md) — Checklist objetivo de padrões genéricos ("AI slop") proibidos e suas substituições editoriais no CLINBASE.

## Fluxo obrigatório de auditoria e refinamento progressivo

1. **Auditar antes de editar:** Inspecionar cada rota/componente contra o checklist de `anti-ai-design.md` e `component-guidelines.md`, listando problemas concretos (arquivo + padrão genérico + impacto na leitura clínica).
2. **Corrigir progressivamente (componente por componente ou tela por tela):** Nunca reescrever toda a aplicação de uma só vez. Priorizar:
   - Fase A: Superfície principal, ritmo de página, cabeçalho e eliminação de meta-jargão/duplicações.
   - Fase B: Página inicial editorial (substituir grades clonadas por hierarquia tipográfica, índices e listas limpas).
   - Fase C: Páginas internas (`/documentos`, `/biblioteca`, `/biblioteca/[slug]` e estados vazios honestos).
   - Fase D: Polimento de microdetalhes (foco, contraste claro/escuro, mobile e testes).
3. **Validar objetivamente:** Após cada lote de refinamento, rodar `typecheck`, `lint`, `test`, `build` e inspeção visual em desktop (claro + escuro) e mobile (`390px`).
