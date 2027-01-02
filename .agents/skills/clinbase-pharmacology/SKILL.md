---
name: clinbase-pharmacology
description: Engenharia e curadoria farmacológica brasileira da CLINBASE cobrindo ANVISA, DCB, CMED (PF/PMC/PMVG), RENAME/SUS, quarentena de conflitos, monografias, esquemas posológicos, interações e prescrição zero-PHI. Usar ao trabalhar em src/services/pharmacology/**, /medicamentos, /prescricoes ou scripts/pharmacology/**.
---

# CLINBASE — Brazilian Pharmacology & Safe Prescription

Referências canônicas: `docs/architecture/TECHNICAL_DECISIONS.md` (ADR-019 e ADR-020), `docs/clinical/SOURCE_POLICY.md` e `src/services/pharmacology/constants.ts`.

## Princípios Obrigatórios

1. **Separação regulatório × clínico:**
   - Camada regulatória (`active_ingredients`, `anvisa_regulatory_products`, `rename_entries`): dados oficiais auditáveis (ANVISA Dados Abertos, CMED, RENAME 2024). **Nunca** equivalem a revisão posológica clínica.
   - Camada clínica (`medications`, `medication_dosages`, `medication_interactions`): nasce e permanece em `draft`/`draft_extracted` até validação médica humana.
2. **Identidade farmacológica honesta:**
   - Classificar explicitamente (`official_dcb_confirmed`, `official_rename_name`, `official_anvisa_name`, `documentary_match`, `probable_match`, `unverified`, `conflicting`).
   - **Proibido** rotular como `official_dcb_confirmed` sem cruzamento direto contra a Lista Consolidada Oficial DCB (RDC nº 955/2024; parser pronto em `buildOfficialDcbIndex`).
3. **Quarentena explícita + FORCE RLS:**
   - Divergências de substância/sal entre ANVISA Registros (chave 9 dígitos) e CMED entram em `quarantine_status = 'quarantined'` com `quarantine_reason` documental.
   - Registros em quarentena nunca aparecem no catálogo público, na busca SQL (`catalog-search.ts`) nem na prescrição; ficam auditáveis em `/admin/sus`.
4. **Preços CMED × Preço Comercial:**
   - Separar rigorosamente `PF`, `PMC` e `PMVG` como **tetos regulatórios CMED** (nunca preço praticado em farmácia nem garantia de estoque).
5. **SUS e RENAME:**
   - Diferenciar incorporação na RENAME/PCDT de disponibilidade física local (REMUME/RESME).
6. **Prescrição Clínica Segura (`/prescricoes`):**
   - **Trava dupla obrigatória:** somente monografia publicada (`hasPublishedClinicalMonograph = true`) + esquema `clinical_review_status = 'clinically_reviewed'` podem alimentar sugestão automática.
   - Exigir seleção explícita de apresentação confirmada; não gerar doses, ajustes renais/pediátricos nem declarar checagem completa de interações sem cobertura completa.
   - **Zero PHI no servidor:** tudo permanece em memória local do navegador.

## Verificações Obrigatórias

- `npm run test -- tests/unit/stage9-pharmacology-and-prescription.test.tsx tests/unit/stage10-national-pharmacology-monographs.test.tsx`
- Em ingestões: provar idempotência (2ª execução com `inserted: 0, updated: 0`) e rodar `npm run qa:db-live`.
