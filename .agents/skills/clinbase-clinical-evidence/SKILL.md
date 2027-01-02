---
name: clinbase-clinical-evidence
description: Pesquisa, verificação e rastreabilidade científica de capítulos clínicos, diretrizes brasileiras e internacionais, afirmações (claims) e aplicabilidade no SUS na CLINBASE. Usar ao criar, auditar ou atualizar capítulos, fontes, claims ou monitoramento científico.
---

# CLINBASE — Clinical Evidence & Traceability Runbook

Referências canônicas (ler apenas quando houver dúvida normativa):
- `docs/clinical/SOURCE_POLICY.md`
- `docs/clinical/EDITORIAL_POLICY.md`
- `docs/clinical/CONTENT_MODEL.md`

## Regras Científicas Inegociáveis

1. **Zero invenção:** jamais inventar referências, DOIs, PMIDs, URLs, recomendações ou números de página/tabela. Sem acesso integral ao PDF/documento original, manter `precision = 'partial'` e `document_page = null`.
2. **Separação obrigatória de camadas:** distinguir sempre:
   - Diretriz internacional vigente (ex.: ESC, AHA/ACC, ADA, GOLD, ATS/IDSA, DAS, CANMAT, KDIGO);
   - Diretriz de sociedade médica brasileira (ex.: SBC, SBD, SBPT, ABP, SBA, SBI, SBN);
   - Protocolo oficial brasileiro (PCDT / CONITEC / Ministério da Saúde);
   - Situação regulatória (ANVISA) e incorporação SUS (RENAME / CBAF / CEAF / CESAF);
   - Divergências explícitas e implicação prática no Brasil.
3. **Ciclo de vida de fontes:** ao atualizar para nova edição (ex.: GOLD 2027, ADA 2027, PCDT 2026), marcar a fonte anterior como `superseded` com `superseded_by_source_id` — nunca apagar histórico.
4. **Governança humana:** IA pesquisa, extrai, compara e prepara `draft`, mas **nunca** publica capítulos, altera `published_snapshot` imutável nem declara revisão médica humana inexistente.

## Sequência de Revisão Documental

1. Consultar no banco real (`clinbase_dev`) as fontes, `clinical_claims`, `claim_source_links` e `brazilian_applicability_assessments` atuais do capítulo.
2. Pesquisar versões vigentes primárias (sociedade internacional, sociedade brasileira, CONITEC/PCDT).
3. Verificar coerência entre o texto da claim, a força/qualidade da evidência, o `source_id` e a avaliação brasileira (incluindo `disease_id` preenchido).
4. Registrar divergências objetivas em `divergence_summary` e pendências humanas em `review_notes`.
5. Manter capítulo em `draft` (ou devolver de `in_review` para `draft` quando desatualizado), preservando `published_snapshot` de capítulos já publicados.

## Verificações Obrigatórias

- `npm run qa:db-live` (inclui checagem de integridade de claims/assessments e preservação de snapshots publicados).
- Testes pertinentes em `tests/unit/` (ex.: `scientific-evidence.test.ts`, `claim-traceability.test.tsx`).
