# Visão do Produto — CLINBASE

**Versão:** 1.2.1 (Revisão de Escopo — Urologia e Módulo 08)  
**Status:** Etapa 1.1 concluída; revisão de escopo aguardando validação para a Etapa 1.2  

---

## 1. Identidade, Posicionamento e Marca `[Fundador]`

- **Nome oficial:** **CLINBASE** *(sempre em letras maiúsculas na identidade institucional; nova identidade do projeto anteriormente denominado INSIGHTS)*
- **Categoria:** Plataforma brasileira de conhecimento clínico e terapêutico.
- **Mercado inicial:** Brasil.
- **Assinatura principal:** *"Conhecimento clínico. Decisões mais fundamentadas."*
- **Conceito da marca:** Uma base integrada de conhecimento clínico, organizada para transformar informação médica dispersa em conteúdo acessível, estruturado e útil.
- **Direção visual aprovada (refinável):** Proposta A (wordmark `CLINBASE` + símbolo geométrico em camadas/blocos estruturados; azul-petróleo profundo, verde-azulado de destaque, branco e cinzas frios; suporte a modo claro e escuro desde o início). *Aprovada como direção conceitual, não como logotipo definitivo — aberta a refinamento estético.*
- **Atributos da marca:** Credibilidade científica, clareza, organização, segurança, modernidade, precisão e profissionalismo — evitando estética excessivamente hospitalar, genérica ou semelhante à de um prontuário eletrônico.
- **Modelo de acesso inicial `[Fundador]`:** Gratuito (sem pagamento ou assinatura na primeira versão), permitindo **consulta pública a conteúdos selecionados**, enquanto cadastro e login gratuitos desbloqueiam favoritos, histórico, preferências e recursos personalizados. A categoria profissional no cadastro é **autodeclarada** (`estudante`, `interno`, `residente`, `médico`), sem exigência de CRM/comprovante e **nunca apresentada como verificação profissional**.
- **Natureza do produto:** Biblioteca médica inteligente e estruturada, reunindo, organizando e conectando conhecimento médico confiável, diretrizes, protocolos, farmacologia, medicamentos, prescrições, informações sobre acesso pelo SUS, inteligência econômica (evolução planejada) e referências científicas.
- **Não-objetivo inicial:** O CLINBASE **não** é um prontuário eletrônico (PEP) nem um sistema de gestão de consultório, embora sua arquitetura permita novos módulos no futuro.

> **Pendência de verificação de marca `[Pendente de Aprovação]`:** A disponibilidade jurídica e comercial do nome **CLINBASE** ainda **não foi verificada**. Antes do lançamento comercial, será obrigatória a checagem de: (1) disponibilidade de domínios, (2) disponibilidade de perfis em redes sociais relevantes, (3) busca de anterioridade e marcas semelhantes no INPI e (4) potenciais conflitos com empresas ou produtos da área médica e tecnológica.

## 2. Problema que o CLINBASE Resolve `[Fundador]`

Na prática médica e durante a formação (graduação, internato e residência), resolver uma dúvida clínica objetiva no Brasil exige fragmentar a consulta entre múltiplas fontes desconectadas: livros extensos, diretrizes em PDF de diferentes sociedades, bulários genéricos, listas desatualizadas do SUS (RENAME/PCDTs) e buscas manuais por preços de medicamentos na realidade regional do paciente.

Essa fragmentação gera:
- Perda de tempo durante atendimentos, plantões e estágios.
- Dificuldade em comparar rapidamente 1ª linha, 2ª linha, alternativas e condutas para casos refratários.
- Desconexão entre a teoria clínica e a prescrição prática (apresentação, concentração, dose, via, frequência, duração e custo/acesso no SUS).
- Insegurança sobre a atualização e a fonte de cada conduta.

## 3. Proposta de Valor `[Fundador]`

Facilitar a consulta e o acesso ao conhecimento necessário à prática clínica, transformando informação médica dispersa em **conhecimento clínico estruturado, interconectado, acessível, rastreável e constantemente revisado**, adaptado à realidade terapêutica, regulatória e econômica do Brasil.

### Diferenciais Centrais
1. **Conhecimento em grafo interconectado (não PDFs estáticos):** Doenças, seções clínicas, protocolos, medicamentos, apresentações, prescrições e referências são entidades estruturadas e ligadas entre si.
2. **Realidade brasileira nativa (SUS + Particular):** Distinção clara entre componentes do SUS (Atenção Básica, Estratégico, Especializado/PCDT, Hospitalar) e alternativas comerciais, respeitando variações locais.
3. **Prescrição acionável e segura:** Modelos estruturados por contexto assistencial (ambulatorial, hospitalar, emergência, UTI, pediatria) com cópia granular (item individual ou bloco completo) e distinção clara de dose por administração, diária, por peso e máxima.
4. **Inteligência econômica contextualizada e transparente:** Localização geográfica configurável pelo usuário (CEP, município e UF — alterável a qualquer momento e com consulta temporária sem alterar o padrão da conta, além de geolocalização futura mediante autorização), sem adotar São Paulo ou qualquer cidade como região fixa; integração progressiva e desacoplada com redes de farmácias candidatas (prioridade inicial no Sul do Brasil: Farmácias São João, Panvel e Farmácias Associadas; possíveis expansões nacionais: Pague Menos e Droga Raia — todas em avaliação, não confirmadas), diferenciando comparação de produtos comercialmente idênticos (mesmo fabricante) da apresentação em grupos separados de alternativas farmacêuticas equivalentes (genéricos e similares), diferenciando condições comerciais e estados de cobertura/indisponibilidade, apresentando o menor preço encontrado entre as redes consultadas (sem afirmar ser o menor preço do mercado) e mantendo o teto regulatório CMED rigorosamente separado.
5. **Rastreabilidade editorial rigorosa:** Toda afirmação clínica e posológica vinculada a fontes verificáveis, com versão, data de revisão e histórico de alterações — sem publicação automatizada por IA.

## 4. Público-Alvo e Personas `[Fundador]` + `[Proposta Técnica]`

| Persona | Contexto de Uso Principal | Necessidade Primária |
| --- | --- | --- |
| **Estudante de Medicina** `[Fundador]` | Estudo teórico, ambulatórios acadêmicos, provas | Estrutura hierárquica clara por especialidade, fisiopatologia, diagnóstico e comparação de tratamentos |
| **Interno de Medicina** `[Fundador]` | Enfermarias, pronto-socorro, ambulatórios supervisionados | Consulta rápida em celular/tablet, diagnóstico diferencial, modelos de prescrição comentados |
| **Médico Recém-Formado / Generalista** `[Fundador]` | UBS, UPA, pronto-atendimento, clínica geral | Segurança posológica, condutas de 1ª/2ª linha, disponibilidade no SUS (Atenção Básica/CEAF), cópia rápida |
| **Residente** `[Fundador]` | Hospital terciário, UTI, emergência, especialidade | Protocolos de descompensação, casos refratários, critérios de internação, ajuste renal/hepático |
| **Médico Especialista** `[Fundador]` | Consultório, hospital, manejo complexo | Atualização baseada em diretrizes recentes, referências rastreáveis, alternativas terapêuticas e custo ao paciente |
| **Editor / Revisor Médico (Interno)** `[Proposta Técnica]` | Painel administrativo editorial | Estruturar conteúdos em blocos, vincular fontes, revisar atualizações, aprovar versões e auditar mudanças |

## 5. Arquitetura Conceitual dos 8 Módulos `[Fundador]`

```mermaid
flowchart TB
    Search["Busca Global Unificada"] --> M1["Módulo 01: Biblioteca Clínica"]
    Search --> M2["Módulo 02: Farmacologia + Regras de Receituário"]
    Search --> M3["Módulo 03: Prescrição Médica"]
    Search --> M4["Módulo 04: Protocolos e Diretrizes"]
    Search --> M8["Módulo 08: Documentos e Formulários Médicos"]

    M1 <--> M4
    M1 <--> M2
    M4 <--> M3
    M3 <--> M2
    M2 <--> M8
    M3 <--> M8

    M2 --> M5["Módulo 05: SUS e Particulares"]
    M2 --> M6["Módulo 06: Inteligência Econômica"]

    M7["Módulo 07: Fontes, Revisão e Atualizações"] -. "rastreabilidade & versionamento" .-> M1
    M7 -.-> M2
    M7 -.-> M3
    M7 -.-> M4
    M7 -.-> M5
    M7 -.-> M6
    M7 -.-> M8
```

### Resumo dos Módulos
- **Módulo 01 — Biblioteca Clínica:** 29 especialidades ativas cadastradas (evoluídas a partir de 18 especialidades iniciais, incluindo Urologia; extensíveis dinamicamente), capítulos hierárquicos e blocos clínicos estruturados.
- **Módulo 02 — Farmacologia:** Catálogo completo de princípios ativos, DCB, nomes comerciais, apresentações, posologias (adulto, pediátrica, peso, máxima), ajustes, interações, gestação/lactação, monitoramento e **Requisitos de prescrição e dispensação** (tipo de receituário, vias, retenção, validade, limite de quantidade, notificações, tratamento prolongado e modelos oficiais vigentes).
- **Módulo 03 — Prescrição Médica:** Modelos estruturados por doença e cenário assistencial com cópia individual e completa.
- **Módulo 04 — Protocolos e Diretrizes:** Linhas de tratamento (1ª, 2ª, alternativas, alergias, refratários), critérios de internação/encaminhamento e fluxogramas clínicos.
- **Módulo 05 — SUS e Medicamentos Particulares:** Enquadramento oficial (RENAME, CONITEC, PCDT, ANVISA) detalhando componente e condições de acesso.
- **Módulo 06 — Inteligência Econômica:** Consulta e comparação regional de medicamentos orientada pelo CEP ou localização configurada pelo usuário (ou localização temporária na consulta), por meio de arquitetura desacoplada de adaptadores para integração progressiva com redes de farmácias autorizadas (candidatas prioritárias no Sul do Brasil: Farmácias São João, Panvel e Farmácias Associadas; candidatas de expansão nacional: Pague Menos e Droga Raia). Diferencia **comparação de produtos comercialmente idênticos** (mesmo princípio ativo, concentração, forma farmacêutica, apresentação e fabricante) da **apresentação em grupos separados de alternativas farmacêuticas equivalentes** (genéricos e similares, sempre com fabricante identificado); diferencia preço normal, promocional, fidelidade e convênio; distingue ausência de preço, produto não encontrado, indisponibilidade confirmada e ausência de cobertura; destaca o menor preço encontrado entre as fontes consultadas sem afirmar ser o menor do mercado; e mantém **CMED** rigorosamente separado dos preços comerciais observados.
- **Módulo 07 — Fontes e Atualizações:** Governança editorial, citações por bloco, controle de versões, trilha de auditoria e futuro suporte de IA exclusivamente como copiloto de monitoramento (nunca publicação automática).
- **Módulo 08 — Documentos e Formulários Médicos:** Aba própria dedicada a ensinar e estruturar a documentação assistencial brasileira em 4 grandes áreas — (1) Receituários e prescrições, (2) Atestados e declarações médicas, (3) Laudos e solicitações de medicamentos (LME/CEAF e Relatório Médico para Demanda Judicial, separados por finalidade) e (4) Declaração de Óbito — cada documento operando em **Modo de Aprendizagem** e **Modo de Preenchimento** (100% local/client-side, sem armazenar dados de pacientes no servidor).

## 6. Métricas de Sucesso Sugeridas para o MVP `[Proposta Técnica]` `[Pendente de Aprovação]`

- **Velocidade de encontro da informação:** Tempo médio da busca até a seção ou prescrição desejada inferior a 15 segundos.
- **Qualidade da busca:** Taxa de buscas sem resultado inferior a 10% sobre termos clínicos/farmacológicos cobertos no escopo inicial.
- **Utilidade prática:** Uso recorrente de cópia de prescrições/blocos, favoritos e retorno semanal de usuários beta.
- **Rigor editorial:** 100% dos conteúdos publicados com ao menos 1 referência verificável, revisor identificado, versão e data de revisão.
