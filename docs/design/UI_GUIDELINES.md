# Diretrizes de Interface e Experiência (UI/UX Guidelines) — CLINBASE

**Versão:** 1.2  

---

## 1. Princípios de Experiência Clínica

1. **Velocidade acima de ornamento:** Em pronto-socorro, ambulatório ou internato, cada clique extra custa atenção. A informação essencial (conduta, dose, via, contraindicação) deve estar acessível em até 2 interações.
2. **Identidade editorial de alta precisão (não hospitalar, não PEP):** Espaço em branco generoso, hierarquia tipográfica clara e ausência de elementos decorativos desnecessários, reforçando os atributos do **CLINBASE** (credibilidade científica, clareza, organização e segurança).
3. **Escaneabilidade imediata:** Títulos claros, listas concisas, destaques visuais para alertas críticos e separação limpa entre 1ª linha, 2ª linha, alternativas e situações refratárias.
4. **Zero ambiguidade em segurança:** Doses por administração, diárias, por peso e máximas devem ter rótulos explícitos e nunca aparecer amontoadas em um parágrafo corrido.
5. **Cópia útil no mundo real:** O botão "Copiar" em um bloco ou prescrição deve gerar texto plano limpo, bem formatado e pronto para colagem em anotações de estudo ou sistemas externos, sem quebras de linha quebradas nem HTML residual.

---

## 2. Arquitetura de Layout Responsivo `[Fundador]` + `[Proposta Técnica]`

### 2.1 Desktop (≥ 1280px) — Layout em 3 Zonas
- **Barra Superior Fixa (56px):** Logotipo tipográfico **CLINBASE** (direção Proposta A, à esquerda), **Campo de Busca Global centralizado**, alternador rápido de **Tema (Claro/Escuro/Sistema)**, indicador compacto da região selecionada (ex.: `SP` quando autenticado) e acesso a Favoritos, Histórico e Perfil (ou botão "Entrar / Criar conta gratuita" para visitantes).
- **Coluna Esquerda — Sumário Lateral Permanente (260px–280px, recolhível):** Navegação por Módulos (Biblioteca Clínica, Farmacologia, Prescrições) + árvore hierárquica expansível das Especialidades, Doenças e Subcapítulos. No estado recolhido, mantém um trilho enxuto de ícones sem perder o acesso rápido.
- **Área Central — Conteúdo Principal (fluida, bem aproveitada):** Cabeçalho do tópico (breadcrumb, título, sinônimos, botão Favoritar, selo editorial), abas/filtros de contexto quando aplicável e blocos estruturados.
- **Coluna Direita Contextual (220px–240px, em telas amplas):** Índice interno ("Nesta página") para salto imediato entre seções + atalho rápido para "Prescrições relacionadas" e "Referências".

### 2.2 Tablet (768px – 1279px) — Layout em 2 Zonas
- Barra superior mantém a assinatura visual **CLINBASE** completa e o campo de busca global.
- Sumário lateral recolhido por padrão em botão de gaveta (drawer) ou fixo em modo compacto.
- Índice interno da página exibido como barra horizontal ancorada (sticky) no topo do conteúdo.

### 2.3 Celular (< 768px) — Experiência de Plantão
- Barra superior enxuta com botão do sumário (drawer), marca **CLINBASE** em escala compacta (símbolo + wordmark reduzido), busca global em tela cheia ao tocar e acesso ao perfil.
- Botão flutuante ou seletor compacto no topo para saltar direto para **"Tratamento"**, **"Prescrições"** ou **"Contraindicações"**.
- Tabelas farmacológicas e prescrições adaptadas em **cards verticais legíveis** (sem rolagem horizontal frustrante).
- Alvos de toque mínimos de `44x44px` em botões de cópia, expansão e favoritos.

---

## 3. Padrões de Interação Críticos

### 3.1 Busca Médica Global
- Dispara busca com debounce curto (~150–200ms) enquanto o usuário digita.
- **Agrupamento claro em até 6 categorias:** Doenças · Medicamentos · Princípios ativos · Nomes comerciais · Protocolos · Prescrições.
- **Desambiguação de siglas ambíguas:** Quando uma sigla possui mais de um significado cadastrado (ex.: `IRA`), exibir cada resultado com sua especialidade e nome completo lado a lado, sem presumir significado único.
- **Diferenciação princípio ativo vs. nome comercial:** Resultados de nome comercial exibem selo `Nome comercial` seguido de `→ Princípio ativo (DCB)` para evitar confusão terapêutica.
- Mostra histórico recente de buscas (quando autenticado) ao abrir vazio e suporta navegação completa por teclado (`↑`, `↓`, `Enter`, `Esc`).

### 3.2 Acesso Público Seletivo, Autodeclaração e Tema Claro/Escuro
- Visitantes anônimos navegam livremente pelos conteúdos `public_selected`; ao tocar em um item restrito ou em "Favoritar", exibimos um cartão limpo explicando que o cadastro é gratuito e desbloqueia favoritos, histórico e biblioteca completa — sem linguagem de paywall ou cobrança.
- O perfil exibe a categoria profissional escolhida com rótulo discreto de **autodeclaração** (nunca exibir selo de "verificado" ou "CRM validado").
- A alternância entre modo claro, escuro e sistema ocorre sem flash de tela branca ao carregar (`next-themes`).

### 3.2 Prescrições Copiáveis
- Cada item apresenta:
  - Nome do medicamento (link para Ficha Farmacológica) + apresentação + concentração.
  - Grade limpa: **Dose** (explicitando administração / diária / por peso / máxima) · **Via** · **Frequência** · **Duração** · **Quantidade**.
  - Orientações complementares.
- Ações: `Copiar item` e `Copiar prescrição completa`.
- Aviso discreto junto ao bloco: *"Modelo de referência — adaptar às características clínicas individuais do paciente."*

### 3.4 Transparência de Dados Econômicos e SUS
- **Regra estrita de exibição:** Informações de disponibilidade no SUS e preços só são renderizadas quando existirem **dados reais vinculados a fontes confiáveis**; na ausência deles, exibir estado honesto e discreto (ex.: *"Informações de acesso no SUS em curadoria"* / *"Preços regionais indisponíveis no momento"*), **nunca exibir valores fictícios**.
- Quando houver dado real do SUS, exibir sempre o componente específico + aviso: *"A disponibilidade efetiva pode variar conforme município, estado e protocolo do serviço de saúde."*
