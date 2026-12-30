# Checklist Anti-AI-Design — CLINBASE

Use este checklist para auditar qualquer tela do CLINBASE antes de considerá-la pronta. Cada item marcado indica um padrão genérico de UI gerada por IA que deve ser eliminado ou refinado.

## 1. Padrões Estruturais Genéricos (Evitar)

- **Card-in-Card (Caixa dentro de caixa):** Envolver seções inteiras em `rounded-2xl border bg-card` e colocar outros cards `rounded-xl border` dentro delas.
  - *Substituição CLINBASE:* Uma única camada estrutural — usar espaçamento, tipografia e divisores de `1px`.
- **Clonagem de "Feature Cards":** Todo card seguindo a fórmula `[quadrado 36x36 com fundo teal claro + ícone repetido] + [badge rounded-full à direita] + [título] + [3 linhas genéricas] + [rodapé com seta]`.
  - *Substituição CLINBASE:* Listas editoriais numeradas, índices limpos ou cartões minimalistas diferenciados pela função real do conteúdo.
- **Hero de Landing Page SaaS dentro de um App:** Caixa grande com badge de versão no topo, título dividido em duas cores (`escuro + teal`), parágrafo longo de pitch, barra duplicada e 3 checkmarks verdes.
  - *Substituição CLINBASE:* Cabeçalho editorial enxuto e autoral, sem repetir logo nem busca já presentes na topbar fixa.
- **Grade de 4 colunas espremidas:** Colocar 8 cards com badges e parágrafos em `lg:grid-cols-4` dentro de um layout que já tem sidebar fixa (resulta em colunas estreitas e quebra feia de texto).
  - *Substituição CLINBASE:* Índice em 2 colunas amplas com numeração tabular (`01`–`08`) e leitura confortável.

## 2. Clichês Visuais e Iconográficos (Proibidos)

- **Ícone `Sparkles` (`✨`):** Proibido em qualquer contexto clínico ou editorial do CLINBASE.
- **Badge / pílula repetida em excesso ("Pill Soup"):** Mais de 1 badge/etiqueta por item visual ou a mesma pílula (`"Em preparação"`, `"Piloto"`, `"Especialidade cadastrada"`) repetida 4 a 8 vezes na mesma dobra.
  - *Substituição CLINBASE:* Declarar o status uma vez no cabeçalho do grupo ou usar microtexto tipográfico sóbrio (`11px`, texto secundário) com um ponto indicador discreto.
- **Títulos bicolores decorativos:** Pintar metade do `<h1>` com a cor de destaque apenas por efeito estético.
  - *Substituição CLINBASE:* `<h1>` íntegro na cor primária com peso e contraste claros.
- **Ícones idênticos para conceitos distintos:** Usar o mesmo ícone `BookOpen` em 4 especialidades ou `ClipboardCheck` em 4 tipos diferentes de documento médico.
  - *Substituição CLINBASE:* Quando houver ícone, ele deve distinguir semanticamente o item; caso contrário, preferir numeração monoespaçada limpa (`01`, `02`, `03`, `04`).

## 3. Ruído Textual e Vazamento de Jargão Técnico

- **Vazamento de etapas de desenvolvimento na UI:** Exibir `"Etapa 1.1"`, `"Etapa 1.5"`, `"MVP v0.1"`, `"published_snapshot"`, `"ActorContext"` ou `"RLS"` na interface voltada ao médico/estudante.
  - *Substituição CLINBASE:* Traduzir garantias técnicas para linguagem clínica humana (ex.: *"Conteúdo validado por revisão médica com histórico de versões"* e *"Seus dados pessoais são protegidos; nenhum dado de paciente é armazenado"*).
- **Copy repetitivo em massa:** Colar a mesma frase descritiva idêntica em todos os cards de uma grade.
  - *Substituição CLINBASE:* Cada item exibe apenas sua informação específica (ou omite descrição genérica redundante).
