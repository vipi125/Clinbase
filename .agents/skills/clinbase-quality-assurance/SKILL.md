---
name: clinbase-quality-assurance
description: Garantia de qualidade determinística da CLINBASE cobrindo typecheck, lint, Vitest, auditoria RLS, builds Next.js e Cloudflare/OpenNext, prevenção de regressões e inspeção visual desktop/mobile. Usar ao validar entregas ou investigar falhas de teste/build.
---

# CLINBASE — Quality Assurance & Verification

Referências canônicas: `docs/testing/TEST_STRATEGY.md` e `docs/testing/ACCEPTANCE_CRITERIA.md`.

## Níveis Proporcionais de Validação (Economia de Tempo e Créditos)

1. **Mudança localizada (1–2 arquivos de UI/serviço sem DB/build):**
   - Rodar primeiro somente o teste alvo (`npx vitest run tests/unit/<alvo>`) + `npm run typecheck`.
2. **Entrega padrão de feature ou correção (`qa:gate`):**
   - Executar `npm run qa:gate` (roda em sequência: `qa:db-static` → `qa:docs-env` → `typecheck` → `lint` → `vitest run`).
3. **Entrega de etapa, migration, RLS ou pré-release (`qa:full`):**
   - Encerrar eventual `next dev` antes do build (evita lock `.next` no Windows).
   - Executar `npm run qa:full` (`qa:gate` + `qa:db-live` no Neon `dev` + `npm run build` + `npm run build:cf`).
4. **Inspeção visual no navegador (somente quando houver mudança visual/fluxo UI):**
   - Subir `npm run dev` (daemon), delegar verificação objetiva ao subagente `browser` (`Model: "flash"`) em Desktop (`1280×800`) e Mobile (`390×844`) checando HTTP 200, console errors e `scrollWidth <= innerWidth`, e encerrar o daemon após validar.

## Regras Práticas no Ambiente Windows (PowerShell 5.1)

- Prefixar PATH quando necessário: `$env:PATH = "C:\Program Files\nodejs;$env:APPDATA\npm;D:\programs instalados\Git\cmd;" + $env:PATH`.
- Usar `npm.cmd` / `npx.cmd` e encadear verificando `$LASTEXITCODE` (nunca `&&` em PowerShell 5.1).
- Nunca declarar validação sem execução real; registrar exatamente os comandos executados e seus códigos de saída.
