---
trigger: model_decision
description: Regras permanentes de design editorial e engenharia de interface do CLINBASE para evitar estética genérica de template SaaS ou clichês de UI gerada por IA. Ativar somente quando criar, auditar ou editar páginas, componentes ou estilos em src/.
---

# CLINBASE — Regra de Design de Frontend

Sempre que criar, revisar ou refatorar qualquer página, layout ou componente visual em `src/`, consulte a skill `.agents/skills/clinbase-frontend-design/SKILL.md` e aplique rigorosamente estas regras:

1. **Identidade editorial científica (não template SaaS, não hospitalar clichê, não PEP):**
   - O CLINBASE deve parecer um tratado médico contemporâneo combinado com um software de referência de alta precisão — calmo, legível, estruturado e denso na medida certa.
   - Nunca usar estética de landing page promocional (heros promocionais dentro de caixas arredondadas, títulos bicolores decorativos, ícones de "brilhinho/sparkles" ou listas genéricas de checkmarks de marketing).
2. **Hierarquia por tipografia, espaço e filetes — não por "card dentro de card":**
   - Evitar empilhar cards dentro de cards (`card-in-card`) ou envolver toda a tela em `rounded-2xl` idênticos.
   - Preferir planos limpos, divisores finos de `1px`, listas estruturadas, tabelas clínicas e alinhamento rigoroso.
3. **Uso cirúrgico da cor de destaque (verde-azulado):**
   - Azul-petróleo profundo (`#0F3D4C`) e neutros frios estruturam a página; verde-azulado (`#0E8A7E` no claro / `#2DD4BF` no escuro) é reservado a foco, estado ativo, links e sinais funcionais — nunca espalhado decorativamente em dezenas de caixas de ícones idênticas.
4. **Linguagem de produto real (zero meta-jargão de desenvolvimento na UI):**
   - Nunca expor na interface do usuário final rótulos de planejamento interno como `Etapa 1.1`, `Etapa 1.5`, `MVP v0.1` ou `Casca Visual`. Usar linguagem editorial clara e discreta (ex.: `Em curadoria`, `Em breve`, `Acesso aberto`).
5. **Segurança visual clínica e acessibilidade:**
   - Contraste WCAG AA (≥ 4.5:1) obrigatório nos modos claro e escuro.
   - Números de dose, concentração e códigos sempre em `tabular-nums` (`tabular-clinical`).
   - Nenhuma duplicação desnecessária de logotipo ou barra de busca na mesma dobra visual.
6. **Preservação estrutural:**
   - Manter a direção visual **Proposta A** (wordmark `CLINBASE` sempre em caixa alta + símbolo geométrico de camadas refinável), o suporte a tema claro/escuro/sistema e a política de zero dados clínicos fictícios.
