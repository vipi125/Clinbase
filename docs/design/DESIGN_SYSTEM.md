# Design System e Identidade Visual — CLINBASE

**Versão:** 1.2  
**Status:** Direção visual Proposta A aprovada (refinável) + tokens de Modo Claro e Escuro consolidados (sem implementação de interface ainda)  

---

## 1. Identidade Verbal e Direção Criativa `[Fundador]`

- **Nome oficial:** **CLINBASE** *(sempre em letras maiúsculas na identidade institucional)*
- **Assinatura principal:** *"Conhecimento clínico. Decisões mais fundamentadas."*
- **Conceito da marca:** Uma base integrada de conhecimento clínico, organizada para transformar informação médica dispersa em conteúdo acessível, estruturado e útil.
- **Atributos que a marca deve transmitir:**
  - Credibilidade científica
  - Clareza
  - Organização
  - Segurança
  - Modernidade
  - Precisão
  - Profissionalismo
- **O que evitar explicitamente:** Estética excessivamente hospitalar (cruz vermelha/verde clichê, estetoscópios decorativos, batimentos cardíacos estereotipados), aparência genérica de portal de notícias ou visual burocrático de prontuário eletrônico (PEP).
- **Referência de atmosfera:** Encontro entre um tratado científico contemporâneo, uma plataforma editorial de referência (limpa, precisa, respirada) e um software moderno de alta produtividade.

---

## 2. Direção Visual Aprovada: Proposta A (Refinável) `[Fundador]`

> **Status da marca visual:** A **Proposta A** foi aprovada pelo fundador como **direção conceitual**, e **não como logotipo definitivo**, preservando liberdade para refinamento estético do símbolo e do desenho tipográfico ao longo da evolução do produto.

- **Composição base:** Wordmark **`CLINBASE`** em caixa alta com espaçamento levemente aberto (`+0.08em` a `+0.10em`) acompanhado à esquerda de um **símbolo geométrico minimalista inspirado em camadas ou blocos estruturados** (traduzindo "base organizada de conhecimento", sem qualquer clichê hospitalar).
- **Cores institucionais da marca:** Azul-petróleo profundo (`#0F3D4C`) como cor institucional, verde-azulado (`#0E8A7E`) como cor de destaque, branco e cinzas frios como cores de apoio (com adaptação luminosa dedicada para o modo escuro).
- **Alternativas arquivadas como referência secundária:** Proposta B (wordmark puro editorial) e Proposta C (monograma `CB`) ficam registradas apenas como histórico conceitual.

### 2.1 Regras de Uso da Marca
- **Grafia:** Sempre `CLINBASE` (evitar `Clinbase`, `ClinBase` ou `clinbase` em títulos, cabeçalhos, materiais e UI — `clinbase` em minúsculas apenas para URLs, slugs de repositório e e-mails).
- **Versões de cor:**
  - *Modo Claro (sobre branco ou cinza frio):* Wordmark em `#0F3D4C` + acento de símbolo em `#0E8A7E`.
  - *Modo Escuro (sobre fundo escuro `#0B1519` / `#112026`):* Wordmark em `#F1F6F8` + acento de símbolo em `#2DD4BF`.
  - *Monocromática (impressão/documentos):* 100% `#0F3D4C` ou `#0F232A`.
- **Área de respiro mínima:** Equivalente à altura da letra `C` em todos os lados do logotipo.

---

## 3. Paleta Cromática Refinada `[Fundador]` + `[Proposta Técnica]`

Mantém integralmente a direção cromática original — **azul-petróleo profundo, branco, cinza claro e verde-azulado** — refinada com escala equilibrada de superfícies e alto rigor de contraste:

### 3.1 Cores Principais (Modo Claro — Padrão)
| Token | Hex Sugerido | Uso Principal |
| --- | --- | --- |
| `--color-brand-primary` | `#0F3D4C` | Azul-petróleo profundo: identidade CLINBASE, títulos principais, estado ativo, botões primários |
| `--color-brand-primary-hover` | `#0A2C37` | Hover/foco de ações primárias |
| `--color-brand-primary-muted` | `#1C5568` | Variação sutil para cabeçalhos institucionais ou elementos secundários escuros |
| `--color-brand-accent` | `#0E8A7E` | Verde-azulado (teal): cor de destaque, links clínicos, indicadores de seleção, foco de busca |
| `--color-brand-accent-hover` | `#0B7066` | Hover de ações em destaque |
| `--color-brand-accent-soft` | `#E6F5F3` | Fundo suave para tags ativas, item selecionado no sumário e realce de busca |
| `--color-surface-canvas` | `#F6F8F9` | Cinza claro frio: fundo geral da aplicação e coluna lateral (reduz brilho excessivo) |
| `--color-surface-card` | `#FFFFFF` | Branco puro: área de leitura principal, cards de seções clínicas e prescrições |
| `--color-surface-subtle` | `#EEF2F5` | Fundo sutil para cabeçalhos de tabela, blocos de código/posologia e hover de listas |
| `--color-border-subtle` | `#DCE4E8` | Divisores finos, contornos de cards e grades clínicas |
| `--color-text-primary` | `#0F232A` | Texto principal de leitura (alto contraste, menor fadiga visual que preto puro `#000`) |
| `--color-text-secondary` | `#4B636B` | Subtítulos, metadados editoriais, datas de revisão, breadcrumbs |
| `--color-text-muted` | `#6E838B` | Placeholders de busca, legendas auxiliares |

### 3.2 Modo Escuro (Dark Mode — Incluído desde a Etapa 1.1) `[Fundador]` + `[Proposta Técnica]`

Projetado especificamente para **leitura prolongada em plantões noturnos e ambientes com baixa luminosidade**, evitando preto puro `#000000` (que causa halation em texto branco) e preservando a identidade azul-petróleo + verde-azulado com contraste WCAG AA (≥ 4.5:1):

| Token | Hex Sugerido (Dark) | Uso Principal |
| --- | --- | --- |
| `--color-surface-canvas` | `#0B1519` | Azul-petróleo noturno muito escuro: fundo geral e sidebar |
| `--color-surface-card` | `#112026` | Superfície elevada: área de leitura principal, cards e prescrições |
| `--color-surface-subtle` | `#172B33` | Cabeçalhos de tabela, hover de listas e blocos de posologia |
| `--color-border-subtle` | `#233B45` | Divisores discretos e bordas de cards |
| `--color-brand-primary` | `#E6F2F5` / `#1B6B7F` | Títulos de marca luminosos sobre escuro; botões primários em petróleo claro legível |
| `--color-brand-accent` | `#2DD4BF` | Verde-azulado luminoso para links clínicos, foco e indicador ativo |
| `--color-brand-accent-soft` | `#123537` | Fundo suave de seleção e badges ativos no modo escuro |
| `--color-text-primary` | `#EDF4F6` | Texto principal confortável de alto contraste |
| `--color-text-secondary` | `#9BB2BA` | Subtítulos, metadados editoriais e breadcrumbs |
| `--color-text-muted` | `#748E97` | Placeholders e legendas auxiliares |

### 3.3 Cores Semânticas Clínicas (Claro e Escuro — Uso Restrito e Consistente)
| Semântica | Modo Claro (Texto / Fundo) | Modo Escuro (Texto / Fundo) | Uso Clínico |
| --- | --- | --- | --- |
| **Atenção / Alerta Clínico** | `#B45309` / `#FEF3C7` | `#FBBF24` / `#3B290B` | Precauções, ajustes renais/hepáticos, aviso de variação local do SUS |
| **Perigo / Contraindicação** | `#B91C1C` / `#FEE2E2` | `#F87171` / `#3D1518` | Contraindicações absolutas, interações graves, dose máxima crítica |
| **SUS — Disponibilidade Qualificada** | `#047857` / `#ECFDF5` | `#34D399` / `#0E2F24` | Atenção Básica (CBAF) ou incorporado (apenas com fonte verificada) |
| **SUS — Requer PCDT / Especializado** | `#1D4ED8` / `#EFF6FF` | `#60A5FA` / `#132644` | Componente Especializado (CEAF) sujeito a protocolo |
| **Particular / Não Incorporado** | `#475569` / `#F1F5F9` | `#CBD5E1` / `#1E2C33` | Disponível apenas no mercado particular |

> **Regra de acessibilidade:** Nunca transmitir informação clínica crítica apenas pela cor — combinar sempre **cor + ícone + rótulo textual explícito** (contraste mínimo WCAG AA ≥ 4.5:1 em **ambos os temas**).

---

## 4. Sistema Tipográfico `[Proposta Técnica]`

| Papel Tipográfico | Família Recomendada | Características e Justificativa |
| --- | --- | --- |
| **Marca e Títulos (Display / Headings)** | `Plus Jakarta Sans` (pesos `600`, `700`) | Moderna, geométrica com humanismo sutil; confere personalidade editorial ao CLINBASE sem parecer decorativa |
| **Leitura Clínica e Interface (Body / UI)** | `Inter` (pesos `400`, `500`, `600`) | Excelente legibilidade em telas densas e distinção clara entre caracteres críticos em medicina (`I`, `l`, `1`, `0`, `O`) |
| **Doses, Concentrações, Códigos e Posologia** | `JetBrains Mono` ou `Inter` com `tabular-nums` | Alinhamento vertical preciso de algarismos (`font-variant-numeric: tabular-nums`) para evitar erros de leitura em doses (`0,5 mg` vs. `5 mg`) |

- **Escala de leitura:** Corpo clínico em `15px–16px` com entrelinha confortável (`1.65`), largura máxima de texto corrido entre `70ch` e `76ch` para reduzir fadiga ocular em leituras longas.

---

## 5. Aplicações Conceituais da Marca na Interface `[Proposta Técnica]`

### 5.1 Barra Superior (Topbar — Desktop)
- **Esquerda:** Logotipo `CLINBASE` (símbolo mínimo + wordmark em `#0F3D4C`, altura total do conjunto `24px–26px`) com botão discreto para recolher/expandir o sumário lateral.
- **Centro:** Campo de **Busca Global** generoso, com fundo `#F6F8F9`, borda sutil `#DCE4E8`, ícone de lupa em `#4B636B`, atalho visual `Ctrl K` e foco em anel verde-azulado `#0E8A7E`.
- **Direita:** Indicador compacto da região configurada (ex.: `SP`), atalhos discretos para Favoritos, Histórico e menu do Perfil (sem poluição visual).

### 5.2 Menu Lateral (Sumário Hierárquico)
- Superfície em cinza claro `#F6F8F9` separada da área de leitura branca por borda sutil de `1px` (`#DCE4E8`).
- **Estado expandido (260px–280px):** Navegação principal por módulo no topo (Início, Biblioteca Clínica, Farmacologia, Prescrições), seguida pela árvore hierárquica das Especialidades → Doenças → Subtópicos, com item ativo marcado por fundo `#E6F5F3`, barra vertical fina à esquerda em `#0E8A7E` e texto em `#0F3D4C` SemiBold.
- **Estado recolhido (rail compacto 56px–64px):** Exibe apenas o monograma/símbolo do CLINBASE no topo (caso a marca fique no cabeçalho da sidebar) e ícones claros com tooltips.

### 5.3 Tela Inicial (Entrada Institucional e Painel Clínico Inicial)
- **Tela de entrada / apresentação pública (quando aplicável):** Layout limpo sobre fundo branco/cinza claro, destacando `CLINBASE` em composição tipográfica limpa, a assinatura *"Conhecimento clínico. Decisões mais fundamentadas."*, explicação concisa dos pilares (Biblioteca, Farmacologia, Prescrições, SUS, Rastreabilidade) e chamada clara para acesso. Sem fotos genéricas de banco de imagens com médicos sorrindo de jaleco.
- **Home do usuário logado (`/inicio`):** Cabeçalho discreto com saudação contextual + barra de busca em destaque + atalhos de acesso rápido para Especialidades, Favoritos, Histórico recente e últimas atualizações editoriais revisadas.

### 5.4 Versão Responsiva (Tablet e Celular)
- **Tablet:** Topbar mantém `CLINBASE` completo à esquerda + busca central; sumário lateral acessível via drawer deslizante.
- **Celular (< 768px):** Topbar exibe o símbolo/monograma + `CLINBASE` em escala compacta (ou apenas símbolo + botão de busca expandida quando o campo estiver ativo), garantindo área livre para busca em tela cheia e leitura confortável em plantão.

---

## 6. Componentes Essenciais do Sistema

1. **Barra de Busca Global (`GlobalSearchBar` + `CommandPalette`):** Campo visível no topo com atalho `Ctrl+K` / `Cmd+K`, resultados agrupados por categoria e indicação de correspondência em sinônimos/siglas.
2. **Sumário Hierárquico (`ClinicalSidebarTree`):** Árvore expansível em múltiplos níveis com persistência do estado aberto/fechado e destaque do item atual.
3. **Bloco Clínico Copiável (`ClinicalSectionCard`):** Seção modular com título claro, conteúdo bem formatado, botão discreto "Copiar" (com confirmação "Copiado!") e links de citação numerados.
4. **Card de Prescrição Estruturada (`PrescriptionCard`):** Cabeçalho com contexto (`Ambulatorial`, `Emergência`, `UTI`, etc.), lista tabular/estruturada de itens com destaque seguro para dose/via/frequência/duração/máxima, botão "Copiar item" e botão "Copiar prescrição completa".
5. **Badge de Acesso SUS (`SusAccessBadge`):** Nunca exibe apenas "SUS"; sempre exibe o componente (ex.: `SUS · Atenção Básica` ou `SUS · Especializado (PCDT)`) + nota sobre variação local.
6. **Cartão Econômico (`EconomicSummaryCard`):** Exibe claramente a separação entre preço médio regional (quando disponível com fonte autorizada), teto regulatório CMED e estado transparente quando não há dados disponíveis.
7. **Selo Editorial de Rastreabilidade (`EditorialMetadataBar`):** Versão, data da última revisão, revisor responsável e link direto para o histórico de alterações e referências.
8. **Drawer de Ficha Farmacológica Rápida (`MedicationQuickDrawer`):** Permite inspecionar rapidamente a ficha de um medicamento a partir de uma doença ou prescrição sem perder o ponto de leitura.
