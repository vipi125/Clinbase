---
name: clinbase-release-validation
description: Checklist reutilizável de validação final pré-commit e pré-entrega na CLINBASE (orquestra qa:full, integridade de snapshots, segurança, documentação e higiene do Git). Invocar via /clinbase-release-validation ao concluir um bloco ou etapa.
---

# CLINBASE — Release & Pre-Commit Validation

**Objetivo:** consolidar e validar uma entrega antes de criar commit local, com o menor número de passos e máxima garantia técnica, clínica e de segurança.

## Pré-condições

- Todas as alterações planejadas concluídas (nenhum servidor `next dev` travando `.next`).
- Nenhuma credencial ou arquivo `.env.local` / `.dev.vars` adicionado ao índice do Git.

## Skills Relacionadas

- `clinbase-quality-assurance` (gates e builds)
- `clinbase-security-audit` (quando houve mudança em auth/RLS/APIs)

## Sequência de Execução

1. **Gate completo determinístico:**
   - Executar `npm run qa:full` (`qa:db-static` + `qa:docs-env` + `typecheck` + `lint` + `vitest` + `qa:db-live` + `build` + `build:cf`).
   - Se qualquer etapa falhar, corrigir a causa raiz antes de re-executar.
2. **Inspeção visual (se houve mudança de UI):**
   - Validar rotas afetadas em desktop (`1280×800`) e mobile (`390×844`) via subagente `browser` (`Model: "flash"`).
3. **Documentação cirúrgica:**
   - Atualizar apenas os arquivos de `docs/` efetivamente impactados (sem duplicar conteúdo de skills).
4. **Higiene do Git e limites de segurança:**
   - Conferir `git status -u` e `git diff --stat`.
   - Confirmar que nenhum segredo entrou no diff (já coberto por `qa:docs-env`).
   - Criar commit local descritivo preservando commits locais anteriores.
   - **Nunca** executar `git push`, `deploy`, alteração em `staging`/`production`, publicação clínica automática ou operações destrutivas (`reset --hard`, `rebase -i`, `push --force`) sem autorização explícita.

## Critérios de Conclusão

- `npm run qa:full` finalizado com exit code `0`.
- `40/40` tabelas públicas com `ENABLE/FORCE RLS` e `0` `SECURITY DEFINER` confirmados.
- `published_snapshot` imutável intacto e zero publicação clínica automática.
- Árvore limpa com commit local criado e hash reportado.
