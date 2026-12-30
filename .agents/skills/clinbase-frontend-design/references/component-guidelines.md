# Diretrizes de Componentes — CLINBASE

## 1. Superfície de Leitura e Ritmo de Página

- A área principal (`<main>`) deve priorizar **superfície limpa e contínua** (leitura editorial), separando seções por **espaçamento vertical generoso** e **filetes horizontais de `1px`** (`border-t` / `border-b`), reservando bordas em caixa apenas quando o agrupamento funcional realmente exige (ex.: prescrições copiáveis, alertas clínicos ou painéis de ação).
- Raio de borda contido e sóbrio: preferir `rounded-lg` (`8px`) ou `rounded-xl` (`12px`) em controles e painéis; evitar abuso de `rounded-2xl` e `rounded-full` em cada subcomponente da página.

## 2. Barra Superior (Topbar) e Sumário Lateral

- **Topbar (`56px`):** discreta, precisa e sem duplicação. Contém controle do sumário, `CLINBASE` (única ocorrência na dobra), gatilho de busca global (`Ctrl K`), alternador de tema e acesso de conta.
- **Sumário lateral:** densidade funcional bem ajustada, sem badges repetidos em cada linha (ex.: não colocar pílula `"Piloto"` ao lado de todas as 4 especialidades se elas já estão dentro do grupo *"Especialidades-piloto"*).

## 3. Página Inicial (`/`)

- **Sem "Hero SaaS" encaixotado:** abrir diretamente com um cabeçalho editorial limpo (assinatura *"Conhecimento clínico. Decisões mais fundamentadas."* em tipografia forte e monocromática, subtítulo conciso de 1–2 linhas e linha sutil de metadados editoriais — sem repetir o logo da topbar nem duplicar uma segunda barra de busca idêntica).
- **Especialidades-piloto:** apresentar como **índice estruturado** (lista/grade limpa com divisores sutis ou cartões minimalistas sem ícones repetidos em quadradinho colorido), eliminando parágrafos genéricos idênticos em todos os cards e destacando apenas informação útil (nome da especialidade, tópicos prioritários planejados e estado editorial discreto).
- **Arquitetura dos 8 módulos:** substituir a grade apertada de 4 colunas de caixas por um **índice editorial em 2 colunas com numeração monoespaçada (`01` a `08`) e filetes finos**, onde módulos navegáveis têm indicação sutil de link e os demais mostram status discreto sem poluição de pílulas de roadmap interno.
- **Estados de maturidade editorial:** exibir como uma **faixa horizontal limpa (4 colunas separadas por divisores verticais sutis)**, sem card dentro de card e sem ícone `Sparkles`.

## 4. Página `/documentos` (Módulo 08)

- Apresentar as **4 áreas** com **identidade semântica distinta** (ícones diferentes e pertinentes a cada domínio: receituário, atestado/declaração, laudo/LME/judicial e Declaração de Óbito) e layout de **catálogo editorial estruturado** (numeração `01`–`04`, título claro, escopo objetivo e indicador único discreto de preparação, sem repetir a mesma pílula 5 vezes na mesma tela).

## 5. Linguagem na Interface (Copywriting de Produto)

- Proibido expor jargões de engenharia/roadmap interno na interface do usuário final:
  - ❌ *"MVP v0.1 · Etapa 1.1"*, *"Entrega prevista: Etapas 1.4 e 1.6"*, *"Etapa 1.1 (Casca Visual)"*, *"published_snapshot"*.
  - ✅ *"Em curadoria"*, *"Em preparação editorial"*, *"Disponível em breve"*, *"Acesso aberto"*, *"Revisão clínica obrigatória"*.
- Manter transparência total (nunca fingir que há conteúdo clínico publicado), porém expressa em linguagem profissional voltada a médicos e estudantes.
