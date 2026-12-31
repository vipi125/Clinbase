# Mapa de Navegação e Fluxos de Usuário — CLINBASE

**Versão:** 1.2.1 (Revisão de Escopo — Urologia e Módulo 08)  

---

## 1. Estrutura da Navegação Principal `[Fundador]`

| Aba | Conteúdo |
| --- | --- |
| **Início** | Visão geral e acesso rápido |
| **Biblioteca clínica** | Doenças e especialidades (incluindo Urologia) |
| **Medicamentos** | Farmacologia + Requisitos de prescrição e dispensação |
| **Prescrições** | Prescrições terapêuticas estruturadas |
| **Documentos médicos** | Receituários, atestados/declarações, laudos/LME/relatório judicial e Declaração de Óbito (com busca própria e categorias organizadas) |
| **Favoritos** | Conteúdos salvos (usuários autenticados) |
| **Histórico** | Consultas recentes (usuários autenticados) |

## 2. Mapa de Navegação da Aplicação `[Fundador]` + `[Proposta Técnica]`

```mermaid
flowchart TD
    Root["/ (Entrada Institucional + Conteúdos Públicos em Destaque)"] --> Auth["/entrar e /cadastro (Gratuito)"]
    Root --> PublicArea["Consulta Pública (Conteúdos public_selected)"]
    Auth --> App["Experiência Completa Autenticada"]

    PublicArea --> Bib["/biblioteca — Especialidades"]
    App --> Home["/inicio — Painel rápido, busca, histórico, favoritos e atualizações"]
    App --> Bib
    Bib --> Spec["/biblioteca/[especialidade] — Capítulos e Condições"]
    Spec --> Dis["/biblioteca/[especialidade]/[condicao] — Página Estruturada da Doença"]
    Dis --> Sub["Subcondições / Descompensações (hierarquia aninhada)"]

    PublicArea --> Meds["/medicamentos — Catálogo Farmacológico"]
    App --> Meds
    Meds --> MedDetail["/medicamentos/[slug] — Ficha Farmacológica Completa"]

    PublicArea --> Presc["/prescricoes — Modelos por Condição e Contexto"]
    App --> Presc
    Presc --> PrescDetail["/prescricoes/[slug] — Prescrição Estruturada + Cópia"]

    PublicArea --> Docs["/documentos — Documentos Médicos (Busca Própria + 4 Áreas)"]
    App --> Docs
    Docs --> DocDetail["/documentos/[slug] — Modo de Aprendizagem + Modo de Preenchimento (Client-Side)"]

    PublicArea --> Search["Busca Global (Modal Ctrl+K + /buscar?q=...)"]
    App --> Search
    App --> Fav["/favoritos — Itens Salvos (Apenas Autenticado)"]
    App --> Hist["/historico — Consultas Recentes (Apenas Autenticado)"]
    App --> Profile["/conta e /perfil — Conta, Autodeclaração, Localização (CEP/Município/UF) e Tema (Apenas Autenticado)"]

    App --> Admin["/admin (Restrito por ActorContext + RBAC)"]
    Admin --> AdminDash["/admin — Fila Editorial, Alertas de Impacto e Auditoria"]
    Admin --> AdminDis["/admin/doencas — Editor Modular de Doenças, Protocolos e Rollback"]
    Admin --> AdminMed["/admin/medicamentos — Editor Farmacológico e SUS"]
    Admin --> AdminPresc["/admin/prescricoes — Construtor de Prescrições"]
    Admin --> AdminDocs["/admin/documentos — Guias e Modelos Oficiais Versionados"]
    Admin --> AdminSrc["/admin/fontes — Biblioteca de Referências"]
    Admin --> AdminUsers["/admin/usuarios — Gestão de Papéis (Apenas Admin)"]
```

---

## 2. Fluxos Principais dos Usuários Clínicos

### Fluxo 1 — Consulta Pública (Visitante Não Autenticado) `[Fundador]`
1. Visitante acessa o CLINBASE e pode alternar livremente entre tema claro e escuro.
2. Navega pelo sumário lateral ou usa a busca global para consultar **conteúdos publicados marcados como públicos selecionados** (`public_selected`).
3. Pode ler seções, copiar blocos/prescrições públicas e inspecionar referências e histórico de versões.
4. Ao clicar em um conteúdo `authenticated_only` ou em ações personalizadas (Favoritar, Histórico, salvar UF/região), vê um aviso limpo e direto convidando para **criar conta gratuita** (sem cobrança nem exigência de CRM).

### Fluxo 2 — Cadastro Gratuito, Autodeclaração e Preferências `[Fundador]`
1. Usuário cria conta gratuita (nome, e-mail, senha) e aceita Termos de Uso, Política de Privacidade e Aviso Legal Clínico.
2. Informa de forma simples:
   - **Categoria profissional autodeclarada:** `Estudante`, `Interno`, `Residente` ou `Médico` *(sem exigência de CRM/comprovante; claramente registrada como autodeclaração, nunca exibida como perfil verificado)*.
   - **Localização geográfica padrão (CEP, Município e UF)** (opcional, configurável e alterável a qualquer momento nas configurações da conta, sem região fixa padrão; durante consultas de preços será possível escolher outra localização temporariamente sem alterar o padrão da conta, além de geolocalização automática futura mediante autorização expressa).
   - **Preferência de tema:** Sistema, Claro ou Escuro.
3. Passa a ter acesso completo a todos os conteúdos publicados, favoritos e histórico de consultas.

### Fluxo 3 — Busca Médica Global (Incluindo Siglas Ambíguas e Nomes Comerciais) `[Fundador]`
1. Usuário clica na lupa no topo ou pressiona `Ctrl+K` / `Cmd+K`.
2. Digita um termo clínico, sigla (ex.: `"IRA"`, `"IC"`, `"BAV"`), termo popular (ex.: `"pressão alta"`), princípio ativo ou nome comercial.
3. O sistema prioriza correspondências exatas e exibe resultados agrupados em até 6 categorias:
   - **Doenças** · **Medicamentos** · **Princípios ativos** · **Nomes comerciais** · **Protocolos** · **Prescrições**.
4. Em caso de **sigla ambígua** (ex.: `"IRA"`), exibe todas as correspondências cadastradas (ex.: *Injúria Renal Aguda — Clínica Médica* e *Insuficiência Respiratória Aguda — Emergência*) com especialidade/subtítulo claro para escolha sem ambiguidade.
5. Quando o usuário busca por um **nome comercial**, o resultado indica explicitamente o nome comercial encontrado e o vincula ao **princípio ativo** correspondente.

### Fluxo 4 — Navegação Interconectada (Doença ↔ Protocolo ↔ Prescrição ↔ Medicamento) `[Fundador]`
1. Na página de uma doença publicada (servida a partir de seu `published_snapshot` imutável), o usuário navega pelo índice interno para linhas terapêuticas ou prescrições relacionadas.
2. Copia um bloco clínico individual, um item de prescrição ou a prescrição completa.
3. Clica em um medicamento citado → abre o drawer rápido (ou página completa) da ficha farmacológica sem perder o contexto, podendo conferir posologias, ajustes, interações e (quando houver fonte real validada) enquadramento SUS e dados econômicos.
4. Se autenticado, a consulta é registrada automaticamente no histórico (limpável pelo próprio usuário) e o item pode ser favoritado.

### Fluxo 5 — Módulo 08: Documentos Médicos (Modo de Aprendizagem vs. Modo de Preenchimento) `[Fundador]` + `[Proposta Técnica]`
1. Usuário acessa a aba **Documentos médicos** (ou segue um link direto a partir da seção *Requisitos de prescrição e dispensação* de uma ficha farmacológica).
2. Usa a busca própria da seção ou navega por uma das 4 áreas: **Receituários e prescrições**, **Atestados e declarações médicas**, **Laudos e solicitações de medicamentos (CEAF/LME e Relatório Judicial)** ou **Declaração de Óbito**.
3. Abre o documento desejado e escolhe entre dois modos:
   - **Modo de Aprendizagem:** consulta finalidade, quando utilizar, quem pode emitir, base legal/normativa vigente, orientação campo a campo e erros frequentes.
   - **Modo de Preenchimento:** visualiza o formulário ou modelo oficial com explicação de cada campo e pode preencher um rascunho utilizando exclusivamente dados informados por ele.
4. **Garantia de privacidade e conformidade:** os dados preenchidos pelo profissional permanecem **100% na memória local do navegador (client-side)** — nada é transmitido ou salvo no servidor do CLINBASE, preservando a regra de Zero PHI. Para documentos oficiais controlados (como DO e receituários físicos ANVISA), o sistema apresenta orientações e link/modelo oficial vigente, sem gerar PDF informal substitutivo.

### Fluxo 6 — Consulta e Comparação Regional de Preços de Medicamentos (Fase 3) `[Fundador]`
1. Na ficha de um medicamento ou apresentação, o sistema identifica o contexto geográfico ativo: **CEP/município/UF padrão da conta** (configurável a qualquer momento) ou uma **localização temporária** escolhida apenas para aquela consulta (sem sobrescrever o padrão salvo na conta; futuramente com opção opt-in de geolocalização autorizada).
2. Quando houver fontes autorizadas integradas para a apresentação consultada, a interface exibe em **blocos rigorosamente separados**:
   - **Referência regulatória (CMED):** teto PMC aplicável à UF/ICMS, com edição/data de referência e abrangência estadual/nacional.
   - **Comparação direta de produtos comercialmente idênticos:** ofertas entre redes consultadas para o **mesmo produto** (mesmo princípio ativo, concentração, forma farmacêutica, apresentação e **mesmo fabricante**), indicando **preço normal, promocional, fidelidade, convênio ou outras condições**, além de localização consultada, abrangência geográfica (incluindo unidade associada quando aplicável), data/hora da coleta e validade do dado.
   - **Alternativas farmacêuticas equivalentes (grupos separados):** quando disponíveis, ofertas de **genéricos** e **similares** equivalentes são exibidas em grupos distintos, sempre com identificação explícita de categoria e fabricante (sem tratar fabricantes diferentes como o mesmo produto).
3. Dentro de cada grupo compatível, quando múltiplas redes retornam ofertas válidas, o sistema pode destacar o **menor preço encontrado entre as redes consultadas** — sempre qualificado como restrito às fontes consultadas, nunca afirmando ser o menor preço existente no mercado.
4. Quando uma rede não retornar oferta válida para o CEP/município, a tela comunica explicitamente o estado real: **ausência de preço**, **produto não encontrado**, **indisponibilidade confirmada** ou **ausência de cobertura da fonte** (sem fallback silencioso para outra região e sem valores inventados).

---

## 3. Fluxo Editorial e Restauração de Versões (`/admin`) `[Proposta Técnica]`

```mermaid
stateDiagram-v2
    [*] --> draft: Editor cria rascunho ou inicia revisão de item publicado
    draft --> in_review: Submete para revisão clínica (exige ≥1 fonte)
    in_review --> draft: Revisor solicita ajustes com comentário
    in_review --> published: Revisor Clínico/Admin aprova -> gera published_snapshot imutável (vN)
    published --> draft: Nova revisão ou Restauração de vK (carrega rascunho sem alterar vN no ar)
    published --> archived: Conteúdo descontinuado / substituído
```

### Garantias do Fluxo Editorial e de Rollback
- **Zero interferência na versão no ar:** Editar um conteúdo já publicado (ou iniciar a restauração de uma versão anterior `vK`) trabalha no rascunho, mantendo o `published_snapshot` vigente intacto para os usuários até a nova aprovação formal.
- **Restauração (Rollback) segura:** Restaurar uma versão anterior **nunca sobrescreve** versões existentes; gera uma nova versão (`vN+1`) vinculada a `restored_from_version_id`, obrigatoriamente revisada, justificada (`change_summary`) e publicada por `clinical_reviewer` ou `admin`.
- **Trava de evidência:** Publicação bloqueada no servidor sem pelo menos 1 fonte identificável, data e revisão humana qualificada.
- **Aviso de impacto cruzado:** Ao publicar alteração relevante em um medicamento referenciado por doenças ou prescrições, o painel gera alerta de revisão editorial nesses itens dependentes.
