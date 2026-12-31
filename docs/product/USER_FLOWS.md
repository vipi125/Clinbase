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
    App --> Profile["/conta, /conta/configuracoes e /completar-perfil — Perfil, Verificação de E-mail, Localização (CEP/UF/Município) e Interesses (Apenas Autenticado)"]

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

### Fluxo 2 — Cadastro em Duas Etapas, Verificação de E-mail e Personalização do Perfil `[Fundador]`
1. **Etapa A — Cadastro inicial (`/cadastro`):** usuário cria conta gratuita informando apenas **nome completo, e-mail e senha** (sem formulário longo bloqueando o primeiro acesso).
2. **Etapa B — Personalização inicial opcional (`/completar-perfil`):** logo após o primeiro cadastro, o usuário é conduzido a uma experiência leve de boas-vindas (com opção explícita de **"Pular por enquanto"** ou navegar direto para a Biblioteca) organizada em etapas curtas:
   - **Informações pessoais:** nome completo, nome de exibição (opcional), país e idioma preferencial.
   - **Localização padrão (opcional):** CEP (com consulta assistida de município/UF e preenchimento manual sempre disponível, sem inventar dados em falha), UF, município e bairro opcional — usada como referência padrão para pesquisas futuras de preços regionais, sem exigir endereço residencial e permitindo localização temporária independente durante consultas.
   - **Formação e atuação profissional (opcional e autodeclarada):** 7 categorias (`Estudante de Medicina`, `Interno de Medicina`, `Médico generalista`, `Médico residente`, `Médico especialista`, `Outro profissional da saúde`, `Outro`), instituição/curso/etapa/residência, especialidade principal e UF/número do CRM **opcional exclusivamente para médicos** *(nunca apresentado como validação profissional)*.
   - **Interesses e personalização (opcional):** seleção múltipla livre entre todas as **18 especialidades cadastradas** (sem limitar às 4 frentes iniciais de validação) e os **7 módulos** da plataforma.
3. **Consulta e atualização contínua (`/conta` e `/conta/configuracoes`):** o usuário acompanha o status real de verificação de e-mail, visualiza o indicador discreto de preenchimento do perfil e edita qualquer uma das 4 seções de forma independente.
4. **Verificação de e-mail (`/verificar-email`):** informa transparentemente quando não há provedor transacional configurado; em desenvolvimento local, oferece captura autenticada restrita ao próprio titular (`/api/dev/mail-outbox`) para testar a confirmação ponta a ponta; em produção, utiliza provedor transacional configurado via segredos (com cooldown de reenvio e proteção contra enumeração).

### Fluxo 3 — Busca Médica Global (Incluindo Siglas Ambíguas e Nomes Comerciais) `[Fundador]`
1. Usuário clica na lupa no topo ou pressiona `Ctrl+K` / `Cmd+K`.
2. Digita um termo clínico, sigla (ex.: `"IRA"`, `"IC"`, `"BAV"`), termo popular (ex.: `"pressão alta"`), princípio ativo ou nome comercial.
3. O sistema prioriza correspondências exatas e exibe resultados agrupados em até 6 categorias:
   - **Doenças** · **Medicamentos** · **Princípios ativos** · **Nomes comerciais** · **Protocolos** · **Prescrições**.
4. Em caso de **sigla ambígua** (ex.: `"IRA"`), exibe todas as correspondências cadastradas (ex.: *Injúria Renal Aguda — Clínica Médica* e *Insuficiência Respiratória Aguda — Emergência*) com especialidade/subtítulo claro para escolha sem ambiguidade.
5. Quando o usuário busca por um **nome comercial**, o resultado indica explicitamente o nome comercial encontrado e o vincula ao **princípio ativo** correspondente.

### Fluxo 4 — Leitura de Capítulo Clínico e Navegação Interconectada (Doença ↔ Protocolo ↔ Prescrição ↔ Medicamento) `[Fundador]`
1. Ao acessar `/biblioteca/[slug]/[diseaseSlug]`, a página é servida **exclusivamente** a partir do `published_snapshot` imutável da versão publicada (`published_version_id`), exibindo cabeçalho estruturado (breadcrumb, título, sinônimos, CID-10, especialidade, versão publicada, data de última revisão e aviso informativo de julgamento clínico).
2. O usuário navega pelo índice do capítulo (lateral sticky em desktop e recolhível em mobile/tablet) pelas seções clínicas ordenadas, linhas terapêuticas estruturadas (quando presentes no snapshot), referências vinculadas (com abertura em nova aba) e histórico público de versões publicadas.
3. Copia blocos clínicos ou condutas terapêuticas individuais em texto limpo (sem elementos decorativos da interface), com feedback imediato de confirmação.
4. Conteúdos `authenticated_only` exigem login validado no servidor (sem vazamento de metadados, HTML ou API); especialidades ou capítulos inexistentes/não publicados retornam **HTTP `404` real**; snapshots corrompidos exibem estado controlado sem fallback para tabelas operacionais.
5. Na evolução dos módulos seguintes, clicar em um medicamento citado abrirá a ficha farmacológica (ou drawer rápido) sem perder o contexto, e consultas de usuários autenticados serão registradas no histórico (limpável pelo próprio usuário) com suporte a favoritos.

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
