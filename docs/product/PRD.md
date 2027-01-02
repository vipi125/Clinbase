# PRD — Documento de Requisitos do Produto (CLINBASE)

**Versão:** 1.3 (Arquitetura de Referência — Cloudflare Workers + Hyperdrive + Neon PostgreSQL + Better Auth)  
**Data:** 2026-12-30  
**Status:** Bloco 1.2.0 consolidado — aguardando aprovação para iniciar o Bloco 1.2.1  

---

## 1. Objetivo deste Documento

Definir de forma clara, verificável e sem ambiguidades o escopo do produto **CLINBASE** *(nova identidade do projeto anteriormente denominado INSIGHTS)*, separando o **MVP (v0.1)** das **fases evolutivas**, distinguindo requisitos do fundador (`[Fundador]`) de recomendações técnicas (`[Proposta Técnica]`) e registrando as decisões consolidadas na arquitetura **v1.3**.

---

## 2. Decisões de Produto Consolidadas `[Fundador]`

1. **Identidade Visual (Direção Conceitual Refinável):** Aprovada a Proposta A (wordmark `CLINBASE` + símbolo geométrico inspirado em camadas/blocos estruturados; azul-petróleo profundo, verde-azulado de destaque, branco e cinzas frios). Aprovada como direção visual, mantendo abertura para refinamento estético do logotipo definitivo.
2. **Acesso Híbrido Gratuito (Sem Pagamento no MVP):**
   - Consulta pública liberada para **conteúdos selecionados** (`visibility = 'public_selected'`).
   - Cadastro e login gratuitos necessários para favoritos, histórico, preferências (tema, região) e conteúdos/recursos personalizados (`visibility = 'authenticated_only'`).
   - Nenhuma cobrança ou assinatura exigida na primeira versão.
3. **Perfil Profissional por Autodeclaração e Personalização em Duas Etapas:**
   - **Etapa A (Cadastro simples):** solicita apenas Nome, E-mail e Senha — sem bloquear o acesso com formulários extensos.
   - **Etapa B (Completar perfil / Configurações da conta):** preenchimento opcional e progressivo em 4 grupos — *Informações pessoais* (nome completo, nome de exibição, país, idioma), *Localização* (CEP opcional com consulta assistida, UF, município, bairro opcional — sem exigir endereço residencial ou geolocalização), *Formação e atuação profissional* (`estudante de Medicina`, `interno de Medicina`, `médico generalista`, `médico residente`, `médico especialista`, `outro profissional da saúde`, `outro`, instituição/curso/etapa/residência/especialidade principal e CRM opcional exclusivamente para médicos) e *Interesses* (seleção múltipla livre entre todas as 29 especialidades ativas cadastradas — evoluídas das 18 iniciais — e os 7 módulos da plataforma).
   - Não exigir CRM de estudantes ou não-médicos, nem comprovante acadêmico.
   - **Regra explícita:** A autodeclaração **nunca** deve ser exibida ou tratada como verificação profissional.
4. **Tema Claro e Escuro desde o Início:**
   - Suporte nativo a modo claro, modo escuro e preferência do sistema desde a Etapa 1.1, preservando legibilidade e contraste WCAG AA em ambos.
5. **Stack Técnica Aprovada (v1.3):** Next.js 15 (App Router), React 19, TypeScript (`strict`), Tailwind CSS 4, **Cloudflare Workers via `@opennextjs/cloudflare` (OpenNext)**, **Neon PostgreSQL (`aws-sa-east-1`)** conectado via **Cloudflare Hyperdrive (`caching.disabled = true`)**, **Drizzle ORM + Drizzle Kit (SQL explícito)**, **Better Auth + Drizzle**, **Cloudflare R2** (armazenamento futuro) e **GitHub** — sem troca de tecnologias sem justificativa formal, comparativo de vantagens/desvantagens e análise de impacto em custos. *A região do banco PostgreSQL (`aws-sa-east-1`) é uma decisão exclusiva de infraestrutura (latência, residência de dados no Brasil e disponibilidade), totalmente independente da localização geográfica dos usuários ou das regiões de consulta de preços.*
6. **Localização Geográfica Configurável e Integração Progressiva de Preços com Redes de Farmácias `[Fundador]`:**
   - O CLINBASE **não** adota São Paulo (nem qualquer outra localidade) como região fixa para consultas de preços de medicamentos.
   - O usuário poderá configurar sua localização padrão por **CEP, município e UF**, alterável a qualquer momento nas configurações da conta, com possibilidade futura de geolocalização automática **sempre mediante autorização expressa**.
   - Durante uma consulta, o usuário poderá selecionar uma **localização temporária diferente** sem alterar a localização padrão salva na conta.
   - A busca de preços comerciais ocorrerá por **integração progressiva com redes de farmácias** em arquitetura desacoplada de fornecedores (permitindo adicionar, substituir ou remover redes sem alterar o núcleo clínico/farmacológico). **Redes candidatas em avaliação (não confirmadas):** prioridade inicial no Sul do Brasil — *Farmácias São João*, *Panvel* e *Farmácias Associadas*; possíveis expansões nacionais — *Pague Menos* e *Droga Raia*.
   - **Governança e conformidade:** diferenciar claramente API pública, integração B2B homologada, programa de afiliados (cuja existência não comprova preços/estoque por CEP), catálogo online e parceria ainda não confirmada; proibido implementar scraping ou coleta automatizada sem verificação prévia de termos de uso, autorização e viabilidade jurídica; não presumir tabela comercial única para redes associativas.
   - **Padronização e transparência:** diferenciar **comparação direta de produtos comercialmente idênticos** (mesmo princípio ativo, concentração, forma farmacêutica, apresentação e **mesmo fabricante**) da **apresentação de alternativas farmacêuticas equivalentes** (genéricos e similares em grupos separados, com identificação clara de fabricante e categoria); diferenciar **preço normal, promocional, fidelidade, convênio e outras condições comerciais**; diferenciar **ausência de preço, produto não encontrado, indisponibilidade confirmada e ausência de cobertura da fonte**; manter **CMED (regulatório)** separado dos preços comerciais observados; registrar **origem, fornecedor, localização consultada, data/hora da coleta, condições comerciais, abrangência geográfica e validade do dado**; e, ao destacar o **menor preço encontrado entre as redes consultadas**, nunca afirmar que ele representa o menor preço existente no mercado nem inventar valores.

---

## 3. Escopo Refinado do MVP (Versão 0.1)

O MVP preserva a arquitetura preparada para os **8 módulos estruturais** do produto (incluindo o novo **Módulo 08 — Documentos e Formulários Médicos**), priorizando primeiro o núcleo funcional de biblioteca, farmacologia, prescrições e painel editorial (Etapas 1.1–1.7) e prevendo a entrega dedicada do Módulo 08 na sequência (Etapa 1.8):

### 3.1 O que ENTRA no MVP `[Fundador]`

| # | Frente Prioritária | Escopo no MVP v0.1 | Status Atual |
| --- | --- | --- | --- |
| **1** | **Identidade Visual, Tema e Estrutura Principal** | Direção visual Proposta A (refinável), modo claro e escuro desde o início, página inicial editorial, layout responsivo (desktop/tablet/celular), aba Documentos Médicos, 4 especialidades-piloto e aviso legal clínico | Implementado (Etapa 1.1 + Refinamento Editorial Ondas 1–4) |
| **2** | **Acesso Híbrido e Perfil** | Consulta pública a conteúdos selecionados + cadastro/login gratuito + perfil com autodeclaração (`estudante`, `interno`, `residente`, `médico`, marcada como não verificada), localização configurável (CEP, município e UF, alterável a qualquer momento) e preferência de tema | Em implementação (Etapa 1.2) |
| **3** | **Navegação Hierárquica e Busca Global** | Sumário lateral permanente expansível em múltiplos níveis + lupa global (`Ctrl+K`) com busca híbrida priorizando match exato, suporte a siglas ambíguas, sinônimos/termos populares, diferenciação entre princípio ativo e nome comercial, agrupada por categoria (incluindo busca própria em Documentos Médicos) | Planejado (Etapas 1.5 e 1.7) |
| **4** | **Biblioteca Clínica (Módulo 01 + Base Módulo 04)** | Arquitetura aberta para N especialidades (29 especialidades ativas cadastradas, evoluídas das 18 iniciais, incluindo Urologia); páginas em blocos independentes e copiáveis + linhas terapêuticas | Implementado em `dev` (ICFEr publicado; 28 rascunhos em curadoria) |
| **5** | **Catálogo Farmacológico Inicial + Regras de Receituário (Módulo 02)** | Fichas farmacológicas independentes estruturadas + seção **Requisitos de prescrição e dispensação** (tipo de receituário, vias, retenção, validade, limite de quantidade, notificação específica, tratamento prolongado, dados obrigatórios e modelo oficial atualizado quando aplicável) | Planejado (Etapas 1.4 e 1.6) |
| **6** | **Prescrições Estruturadas e Copiáveis (Módulo 03)** | Modelos por contexto (ambulatorial, hospitalar, emergência, UTI, pediátrica, especialidade), diferenciando dose por administração, diária, por peso e máxima, com cópia de item individual e prescrição completa | Planejado (Etapas 1.4 e 1.6) |
| **7** | **Painel Administrativo e Fluxo Editorial (Módulo 07)** | CMS clínico próprio com RBAC e `ActorContext`, fluxo `draft → in_review → published → archived`, bloqueio de publicação sem fonte, `published_snapshot` JSON imutável com proteção no PostgreSQL, histórico de versões, restauração controlada, alertas de impacto cruzado e auditoria | Planejado (Etapas 1.3 e 1.4) |
| **8** | **SUS e Inteligência Econômica (Módulos 05 e 06 — Arquitetura e Exibição Estrita)** | Estruturas preparadas para exibição condicional **apenas com fontes confiáveis e dados reais**, orientadas pela localização escolhida pelo usuário (CEP/município/UF ou consulta temporária, sem região fixa), diferenciando CMED, preços comerciais encontrados e disponibilidade local | Planejado (Estrutura na Etapa 1.2; exibição condicional na Etapa 1.6 e expansão na Fase 3) |
| **9** | **Favoritos e Histórico** | Favoritos (doenças, medicamentos, prescrições e documentos médicos) e histórico de consultas para usuários autenticados, com opção de limpeza pelo titular (LGPD) | Planejado (Etapa 1.7) |
| **10** | **Documentos e Formulários Médicos (Módulo 08)** | Aba própria próxima de Prescrições cobrindo 4 áreas (Receituários, Atestados/Declarações, Laudos/LME/CEAF/Relatório Judicial e Declaração de Óbito), cada documento com **Modo de Aprendizagem** e **Modo de Preenchimento** (100% local no navegador, sem salvar dados de pacientes no servidor) | Planejado (Schema na Etapa 1.2; implementação dedicada na Etapa 1.8, após biblioteca e farmacologia) |

### 3.2 O que NÃO ENTRA no MVP (Explicitamente adiado para fases posteriores) `[Proposta Técnica]`

1. **Prontuário eletrônico (PEP)** ou qualquer armazenamento de dados identificáveis de pacientes (PHI) `[Fundador]`.
2. **Coleta automatizada de preços de farmácias em tempo real e geolocalização automática assistida** (Fase 3 — requer fonte legal/parceria comercial autorizada e consentimento expresso do usuário para geolocalização).
3. **Sincronização automatizada com bases governamentais** (CONITEC, RENAME, ANVISA/Bulário, CMED) — entra na Fase 2 após mapeamento técnico e legal das fontes oficiais.
4. **Agentes de IA para monitoramento de diretrizes e sugestão de diffs editoriais** — entra na **Fase 4** (sempre sob aprovação humana obrigatória; nunca publicação automática).
5. **Busca semântica vetorial (`pgvector`)** — entra na **Fase 4** usando a mesma camada de abstração de busca (sem reconstruir o mecanismo).
6. **Editor visual de fluxogramas interativos** — entra na Fase 2 (no MVP, algoritmos podem ser representados por etapas estruturadas ou diagramas declarativos validados editorialmente).
7. **Cobrança / assinaturas / paywall** — explicitamente fora da primeira versão `[Fundador]`.
8. **Aplicativo mobile nativo (iOS/Android) e modo offline completo** — no MVP entregamos Web App responsivo (possibilidade futura de PWA).

---

## 4. Conteúdo Clínico-Piloto e Estados de Maturidade `[Fundador]`

### 4.1 Áreas de Validação Inicial (Sem Hierarquia Artificial Entre Especialidades)
- O cadastro de especialidades é 100% dinâmico e contempla todas as **29 especialidades ativas cadastradas** (evoluídas das 18 iniciais, incluindo **Urologia**) com **igual relevância estrutural**: todas podem ser selecionadas no perfil, receber conteúdo clínico e aparecer na navegação/busca conforme a disponibilidade real de capítulos publicados.
- **Cardiologia**, **Clínica Médica**, **Emergência** e **Urologia** representaram apenas as **áreas de validação inicial** do projeto — jamais apresentadas como mais importantes ou superiores às demais especialidades cadastradas.
- Não é necessário preencher todo o catálogo farmacológico ou todas as especialidades antes do primeiro teste funcional do produto.

### 4.2 Diferenciação Obrigatória de Estados de Maturidade `[Fundador]`
O sistema e a equipe devem distinguir rigorosamente 4 estados distintos — **nenhum conteúdo clínico poderá ser apresentado como validado apenas por estar cadastrado no sistema**:

1. **Especialidade cadastrada:** Apenas estrutura taxonômica criada no menu/banco (pode existir sem conteúdos publicados ainda; especialidades sem conteúdo publicado exibem estado claro de *"Em preparação editorial"*).
2. **Conteúdo em elaboração (`draft`):** Rascunho interno visível **exclusivamente** no painel `/admin` para papéis editoriais.
3. **Conteúdo em revisão (`in_review`):** Submetido à conferência médica qualificada; ainda invisível para leitores públicos ou usuários `reader`.
4. **Conteúdo validado e publicado (`published` com `published_version_id`):** Única categoria exibida aos usuários finais — obrigatoriamente com **fonte identificável, data de revisão e revisão humana qualificada** registradas em snapshot imutável.

> **Regra Inegociável `[Fundador]`:** **Nenhum dado clínico fictício poderá ser apresentado como informação válida.** Registros técnicos usados durante testes de software levam `is_demo_placeholder = true`, ficam restritos a ambientes não-produtivos e são bloqueados por regra de banco/aplicação em produção.

---

## 5. Requisitos Funcionais (RF)

### RF-01 — Acesso Híbrido, Autenticação, Perfil e Preferências
- Visitantes anônimos podem navegar pela página inicial e consultar conteúdos publicados marcados como `public_selected`.
- Ao tentar acessar um conteúdo `authenticated_only`, favoritar ou ver histórico, o visitante recebe convite objetivo para cadastro/login gratuito.
- Cadastro e login gratuitos por e-mail/senha via **Better Auth + Drizzle** (tabelas de autenticação no schema `auth` separadas das tabelas clínicas, com transações próprias para cadastro, sessões, troca/reset de senha e exclusão de conta LGPD), verificação de e-mail honesta (captura local autenticada em desenvolvimento; provedor transacional Resend via segredos em produção, com controle de frequência de reenvio e sem falsa confirmação de envio).
- Perfil do usuário privado (acessível/editável em `/completar-perfil`, `/conta` e `/conta/configuracoes` por seções independentes, com indicador discreto de preenchimento sem bloqueio), contendo: informações pessoais, localização padrão por CEP/UF/município/bairro (com consulta assistida de CEP e preenchimento manual sempre disponível), categoria e formação autodeclaradas (7 categorias; CRM opcional somente para médicos; nunca exibido como validação profissional), seleção livre entre todas as 29 especialidades ativas e 7 módulos de interesse e preferência de tema (`sistema`, `claro`, `escuro`).
- Controle de papéis (RBAC): `reader`, `editor`, `clinical_reviewer`, `admin`.

### RF-02 — Sumário Lateral Hierárquico
- Exibição permanente em desktop (recolhível) e drawer acessível em tablet/celular.
- Suporte a profundidade hierárquica flexível (Especialidade → Condição Principal → Subcondição/Cenário, com proteção contra ciclos).
- Diferencia visualmente especialidades com conteúdo publicado de especialidades cadastradas ainda sem tópicos publicados (ou oculta especialidades vazias do sumário público conforme configuração editorial).

### RF-03 — Busca Médica Global Unificada
- Campo sempre visível no topo + atalho `Ctrl+K` / `Cmd+K`.
- **Resultados organizados por 6 categorias claras:**
  1. Doenças
  2. Medicamentos
  3. Princípios ativos
  4. Nomes comerciais
  5. Protocolos
  6. Prescrições
- **Priorização de correspondência exata:** match exato em título, princípio ativo, nome comercial ou sigla tem prioridade máxima no ranqueamento.
- **Suporte a siglas ambíguas:** o sistema **não presume** que uma sigla possui apenas um significado (ex.: `IRA` pode retornar tanto *Injúria Renal Aguda* quanto *Insuficiência Respiratória Aguda*; `IC` pode retornar *Insuficiência Cardíaca* e outras entidades que usem a sigla), exibindo subtítulo/especialidade para desambiguação imediata.
- **Sinônimos e termos populares:** busca reconhece sinônimos técnicos e termos populares cadastrados (ex.: "pressão alta" → Hipertensão Arterial; "falta de ar" / termos associados conforme curadoria).
- **Diferenciação explícita entre princípio ativo e nome comercial:** quando a busca casa por nome comercial, o resultado exibe claramente o nome comercial encontrado vinculado ao respectivo princípio ativo (DCB/genérico).
- Respeita automaticamente o nível de acesso do usuário (`public_selected` para visitantes anônimos vs. todos os publicados para autenticados).

### RF-04 — Biblioteca Clínica Estruturada (Módulo 01)
- Exibição de especialidades e páginas de doenças estruturadas em blocos independentes e ordenáveis.
- Índice interno da página ("Nesta página") para salto rápido.
- Botão individual de **Copiar** em cada bloco com feedback visual.
- Links clicáveis para fichas farmacológicas e prescrições relacionadas.
- Selo editorial com versão publicada, data da última revisão, revisor responsável, botão de histórico de versões e referências numeradas.

### RF-05 — Catálogo, Ficha Farmacológica e Requisitos de Prescrição/Dispensação (Módulo 02)
- Catálogo filtrável por classe farmacológica, via de administração, tipo de receituário exigido e disponibilidade no SUS (quando verificada).
- Ficha completa estruturada com todos os campos do Módulo 02 (genérico, DCB, nomes comerciais, classe, mecanismo, farmacocinética, indicações, apresentações/concentrações, posologias por população diferenciando dose por administração/diária/peso/máxima, ajustes renal/hepático, contraindicações, reações adversas, interações, gestação/lactação, cuidados e monitoramento).
- **Seção obrigatória integrada: *Requisitos de prescrição e dispensação*** (não simplificar medicamentos apenas em "1 ou 2 vias"):
  - Tipo de receituário exigido (ex.: receita simples, receita de antimicrobiano em 2 vias com retenção, Receita de Controle Especial em 2 vias com 1ª via retida e 2ª de orientação ao paciente, notificações específicas de controle especial com modelos próprios).
  - Quantidade de vias e qual via fica retida vs. com o paciente.
  - Validade da receita e limite de quantidade prescrita.
  - Necessidade de notificação específica e regras para tratamento prolongado.
  - Dados obrigatórios do prescritor e do paciente.
  - Referência e versão vigente do modelo oficial para impressão quando aplicável (acompanhando atualizações regulatórias da ANVISA, incluindo modelos de receituários físicos com obrigatoriedade a partir de 18/05/2026 — jamais exibir modelos antigos como vigentes).
- Relacionamento reverso: doenças e prescrições que utilizam o medicamento.

### RF-06 — Modelos de Prescrição Médica (Módulo 03)
- Organização por doença, linha terapêutica (opcional) e contexto (`ambulatorial`, `hospitalar`, `emergencia`, `uti`, `pediatrica`, `especialidade`).
- Diferenciação explícita de dose por administração, dose diária, dose por peso, dose máxima e unidade.
- Botões **Copiar item** e **Copiar prescrição completa** com texto plano limpo.

### RF-07 — Protocolos, SUS e Economia (Módulos 04, 05 e 06)
- Comparação por linhas terapêuticas (`1ª linha`, `2ª linha`, `alternativa`, `alergia`, `falha terapêutica`, `refratário`, `situação especial`).
- **Regra estrita de SUS, localização e integração regional de preços:**
  - Só exibir disponibilidade no SUS (sempre qualificada por componente CBAF/CESAF/CEAF/Hospitalar + PCDT + aviso de variação local) e dados econômicos quando houver **fonte confiável/autorizada e dado real validado**.
  - Consultas comerciais utilizam o **CEP ou localização configurada pelo usuário (CEP, município e UF)** — com **sobrescrita temporária na consulta** sem alterar o padrão da conta — para determinar a abrangência geográfica das redes integradas; o sistema **nunca** adota São Paulo ou outra região como padrão fixo nem presume cobertura comercial universal.
  - **Integração desacoplada por rede:** adaptadores independentes por fornecedor (redes candidatas iniciais no Sul: *Farmácias São João*, *Panvel*, *Farmácias Associadas*; expansão nacional candidata: *Pague Menos*, *Droga Raia* — sujeitas a validação técnica, comercial e jurídica prévia conforme matriz de evidências datada em `TECHNICAL_DECISIONS.md`, sem presumir tabela única em redes associativas nem scraping não autorizado).
  - **Normalização em dois níveis:** comparar diretamente **apenas produtos comercialmente idênticos** (mesmo princípio ativo, concentração, forma farmacêutica, apresentação e **mesmo fabricante** — nunca tratar fabricantes diferentes como o mesmo produto), podendo exibir **alternativas farmacêuticas equivalentes** (genéricos e similares) em **grupos claramente separados**, com identificação explícita de categoria e fabricante.
  - **Condições comerciais e estados de cobertura:** diferenciar **preço normal, promocional, fidelidade, convênio e outras condições**; distinguir **ausência de preço, produto não encontrado, indisponibilidade confirmada e ausência de cobertura da fonte**; manter **CMED (preço regulatório)** separado dos preços comerciais observados.
  - **Rastreabilidade e honestidade na comparação:** cada preço deve registrar e exibir **origem, fornecedor, localização consultada, abrangência geográfica, data/hora da coleta, condições comerciais e validade do dado**; ao apresentar o **menor preço encontrado** entre as redes consultadas, declarar explicitamente que se trata do menor valor encontrado nas fontes consultadas — nunca do menor preço existente no mercado — e jamais inventar preços ou rotular estimativas como reais.

### RF-08 — Favoritos e Histórico
- Disponíveis para usuários autenticados (`reader` ou superior).
- Limpeza de histórico disponível ao titular na tela de perfil/histórico (LGPD).

### RF-09 — Painel Administrativo, `published_snapshot` e Rollback (Módulo 07)
- Acesso protegido por RBAC + `ActorContext` no servidor + RLS no banco.
- Fluxo editorial (`draft` → `in_review` → `published` → `archived`).
- Edição segura: editar um item já publicado altera o rascunho sem derrubar nem alterar a versão publicada servida aos leitores.
- Publicação gera **snapshot JSON imutável (`published_snapshot`)** capturando seções, linhas terapêuticas, medicamentos/apresentações, posologias/ajustes, regras de receituário, prescrições/itens, guias de documentos médicos e referências resolvidas naquele instante.
- **Restauração de versão anterior (rollback):** restaura o conteúdo anterior como rascunho/proposta de nova versão (`vN+1`), preservando integralmente o histórico e **exigindo revisão e publicação formal** (nunca sobrescrevendo versões anteriores).

### RF-10 — Módulo 08: Documentos e Formulários Médicos `[Fundador]`
- Aba dedicada na navegação principal (posicionada logo após **Prescrições**), com **busca própria** e **4 grandes áreas organizadas**:
  1. **Receituários e prescrições:** tipos de receita, vias, retenção, validade, preenchimento correto e acompanhamento de versões vigentes dos modelos oficiais da ANVISA.
  2. **Atestados e declarações médicas:** atestado de afastamento por motivo de saúde, atestado de acompanhamento, declaração de comparecimento, atestado de saúde e relatório médico circunstanciado (alinhado à Resolução CFM nº 2.381/2024 e eventuais atualizações).
  3. **Laudos e solicitações de medicamentos:**
     - **Acesso ao CEAF/SUS:** como identificar inclusão no CEAF, consultar o PCDT correspondente, preencher o LME (explicitando campos de responsabilidade exclusiva do médico: diagnóstico, anamnese, CID-10, medicamento e quantidade solicitada), preencher prescrição associada, documentos complementares e renovação/continuidade.
     - **Relatório Médico para Demanda Judicial (separado do LME):** orienta documentação de diagnóstico/histórico, tratamentos prévios e respostas, falhas/intolerâncias/contraindicações, justificativa clínica, evidências/diretrizes, dose/duração/continuidade e alternativas no SUS com justificativa de inadequação — explicitando que fornece fundamentação clínica, não garante concessão judicial nem substitui requisitos administrativos/jurídicos.
  4. **Declaração de Óbito (DO) — seção própria com governança específica:** diferença entre DO e Certidão de Óbito; responsabilidade médica; quem emite em óbitos hospitalares, domiciliares e sem assistência; encaminhamento ao IML ou SVO; identificação do falecido; preenchimento das causas na Parte I e condições contribuintes na Parte II; sequência causal correta; causa básica; erros frequentes e exemplos didáticos baseados no Manual Oficial do Ministério da Saúde.
     - *Travas obrigatórias da DO:* nunca sugerir causas de morte sem fundamentação clínica; explicitar a proibição de assinar Declaração de Óbito em branco.
- **Dois modos obrigatórios em cada documento:**
  - **Modo de Aprendizagem:** explica finalidade, quando usar, quem pode preencher, requisitos legais/normativos, campos obrigatórios e erros frequentes.
  - **Modo de Preenchimento:** apresenta o formulário ou modelo oficial com explicação campo a campo e geração de rascunho preenchível usando **exclusivamente dados fornecidos pelo profissional**, operando **100% no navegador (client-side) sem enviar nem armazenar dados de pacientes (PHI) no servidor**.
  - *Regra de autenticidade documental:* documentos oficiais com formulário/regras próprias (como DO e receituários controlados ANVISA) devem respeitar seus modelos oficiais vigentes — o sistema não deve gerar PDFs informais tentando imitar formulários oficiais controlados.

---

## 6. Requisitos Não Funcionais (RNF)

| Categoria | Requisito | Meta Inicial `[Proposta Técnica]` |
| --- | --- | --- |
| **Desempenho** | Carregamento rápido em consultório e 4G de plantão | Páginas clínicas com TTFB < 400ms (leitura otimizada via `published_snapshot`) e busca global < 300ms |
| **Segurança** | Defesa em profundidade real (`ActorContext` no servidor + Better Auth separado + `withActorTransaction()` com `set_config(..., true)` + `FORCE RLS` no Neon + Zod allow-list + sanitização) | Nenhuma operação considerada segura apenas por ocultação na UI; zero credenciais administrativas/`DIRECT_DATABASE_URL` no Worker; testes automatizados de chamadas diretas às APIs e isolamento concorrente |
| **Acessibilidade e Temas** | Leitura confortável diurna e noturna | Contraste WCAG AA em **ambos os temas (claro e escuro)**, navegação por teclado, sem flash de tema ao carregar |
| **Privacidade (LGPD)** | Minimização de dados pessoais; residência de dados no Brasil (`aws-sa-east-1`); zero dados de pacientes (PHI) | Consentimento explícito, limpeza de histórico, exclusão/anonimização de conta e proibição de copiar dados de produção para `dev`/`staging` |
| **Rastreabilidade** | Nenhuma conduta clínica órfã de evidência | Bloqueio técnico no servidor impedindo publicação sem fonte identificável, data e revisão humana |
| **Confiabilidade e Backup** | Preservação de dados clínicos e auditoria | PITR contínuo em produção (Neon Launch/Scale 7–30 dias) + `pg_dump` semanal criptografado em Cloudflare R2 + trilha `audit_logs` append-only |

---

## 7. Pendências Remanescentes (Não Bloqueiam a Engenharia Interna, mas Obrigatórias Antes do Lançamento Público)

1. **Verificação jurídica e comercial da marca CLINBASE `[Pendente de Aprovação]`:** Domínios, redes sociais, busca no INPI e possíveis conflitos no setor médico/tecnológico.
2. **Fluxo de curadoria do conteúdo médico piloto `[Pendente de Aprovação]`:** Definição de quem redigirá e revisará clinicamente os conteúdos-piloto reais de Cardiologia, Clínica Médica, Emergência e Urologia com suas fontes primárias.
3. **Parecer jurídico/regulatório pré-lançamento `[Pendente de Aprovação]`:** Validação de Termos de Uso, Política de Privacidade (LGPD) e enquadramento informativo não-SaMD antes da abertura pública comercial.
