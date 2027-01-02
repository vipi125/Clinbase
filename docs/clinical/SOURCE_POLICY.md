# Política de Fontes, Rastreabilidade e Uso de IA — CLINBASE

**Versão:** 1.2.1 (Revisão de Escopo — Fontes Normativas de Receituários e Documentos Médicos)  

---

## 1. Princípio de Confiança Clínica `[Fundador]`

No CLINBASE, **toda informação terapêutica, dose, protocolo, classificação de acesso ao SUS ou dado econômico deve possuir fonte identificável, data de verificação e revisão humana qualificada antes da publicação**.

- É **terminantemente proibido** inventar doses, intervalos, contraindicações, protocolos, preços ou citações.
- Conteúdo sem ao menos uma fonte vinculada **não pode ser publicado** (restrição aplicada no servidor e no painel administrativo).
- Disponibilidade no SUS e informações econômicas **só podem ser exibidas** quando houver fonte oficial/autorizada e dados reais validados.

---

## 2. Hierarquia de Fontes Aceitas `[Fundador]` + `[Proposta Técnica]`

### Nível 1 — Fontes Governamentais, Sanitárias e Ético-Normativas Brasileiras (Obrigatórias para SUS, Registro, Receituários e Documentos Médicos)
- **Ministério da Saúde** (Cadernos de Atenção Básica, manuais, notas técnicas oficiais, **Instruções oficiais de preenchimento do LME**, **Fluxo de acesso ao CEAF** e **Manual de instruções para preenchimento da Declaração de Óbito**).
- **CONITEC** (Comissão Nacional de Incorporação de Tecnologias no SUS) e **PCDTs** (Protocolos Clínicos e Diretrizes Terapêuticas).
- **RENAME** (Relação Nacional de Medicamentos Essenciais — edição vigente claramente citada).
- **ANVISA** (Bulário Eletrônico oficial, registro sanitário, notas de farmacovigilância e **Modelos de receituários físicos / SNCR**, acompanhando rigorosamente datas de obrigatoriedade como os modelos vigentes a partir de 18/05/2026 — jamais exibir modelos antigos como vigentes).
- **Conselho Federal de Medicina (CFM)** (resoluções normativas vigentes para documentação médica, incluindo a **Resolução CFM nº 2.381/2024** para atestados, declarações e relatórios médicos).
- **CMED / ANVISA** (Listas de Preço Máximo ao Consumidor — exclusivamente como referência de **preço regulatório / teto**, nunca rotulada como preço comercial encontrado nem como garantia de disponibilidade local).
- **Redes de farmácias e fontes comerciais de preços (Fase 3 — integração progressiva autorizada):**
  - Diferenciar explicitamente **API pública aberta**, **integração B2B homologada**, **programa de afiliados**, **catálogo online (e-commerce)** e **possibilidade ainda não confirmada de parceria** (registro datado de evidências em [TECHNICAL_DECISIONS.md](../architecture/TECHNICAL_DECISIONS.md)). A existência de programa de afiliados não comprova disponibilidade de preços ou estoque por CEP, e programas inativos ou parcerias históricas não podem ser tratados como integrações disponíveis.
  - Somente são aceitas integrações formalmente autorizadas. É **proibido implementar scraping ou coleta automatizada** sem verificação prévia de termos de uso, autorização formal e viabilidade jurídica.
  - Redes candidatas em avaliação (Sul: *Farmácias São João*, *Panvel*, *Farmácias Associadas* — considerando possível individualização de preços/estoque por estabelecimento associado; expansão nacional: *Pague Menos*, *Droga Raia*) são tratadas estritamente como candidatas até formalização de canal autorizado.
  - Todo preço comercial apresentado deve permanecer **separado do teto CMED**, distinguir **produtos comercialmente idênticos** (mesmo princípio ativo, concentração, forma farmacêutica, apresentação e **mesmo fabricante**) de **alternativas farmacêuticas equivalentes** (genéricos e similares apresentados em grupos separados com identificação clara de fabricante e categoria), e registrar obrigatoriamente: **origem do preço, fornecedor, localização consultada (CEP/município/UF), abrangência geográfica, data e hora da coleta, condições comerciais (normal, promocional, fidelidade, convênio) e validade do dado (`expires_at`)**.
  - O sistema deve diferenciar claramente **ausência de preço, produto não encontrado, indisponibilidade confirmada e ausência de cobertura da fonte**, sem presumir cobertura universal, sem inventar valores e sem afirmar que o menor preço encontrado entre as redes consultadas representa o menor preço existente no mercado.

#### Referências Oficiais Primárias Registradas para Curadoria do Módulo 08 *(v1.2.1)* `[Fundador]`
- Modelos de receituários físicos da ANVISA: `https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/controlados/sncr/receituario-fisico`
- Instruções oficiais de preenchimento do LME (Ministério da Saúde): `https://www.gov.br/saude/pt-br/composicao/sectics/daf/publicacoes/4-instrucoes-preenchimento-lme.pdf`
- Fluxo de acesso ao CEAF (Ministério da Saúde): `https://www.gov.br/saude/pt-br/composicao/sectics/daf/ceaf/ceaf/`
- Manual de instruções para preenchimento da Declaração de Óbito (Ministério da Saúde): `https://www.gov.br/saude/pt-br/centrais-de-conteudo/publicacoes/svsa/vigilancia/declaracao-de-obito-manual-de-instrucoes-para-preenchimento.pdf/view`
- Resolução CFM nº 2.381/2024 (Portal Oficial do CFM — verificar redação vigente atualizada no ato da curadoria).

### Nível 2 — Diretrizes de Sociedades Médicas (Nacionais e Internacionais)
- Sociedades médicas brasileiras reconhecidas (ex.: SBC, SBPT, SBI, SBN, SBD, AMIB, SBP, FEBRASGO, ABN, SBR, entre outras, conforme a especialidade).
- Diretrizes internacionais de referência quando aplicáveis e contextualizadas para a prática brasileira (ex.: ESC, AHA/ACC, Surviving Sepsis Campaign, GOLD, KDIGO, IDSA, ADA), sempre sinalizando eventuais diferenças de disponibilidade de fármacos no Brasil.

### Nível 3 — Literatura Científica Primária e Obras de Referência
- Revisões sistemáticas, ensaios clínicos publicados em periódicos revisados por pares e tratados médicos reconhecidos (como apoio complementar, nunca substituindo diretrizes vigentes ou bulas regulatórias em caso de conflito de segurança).

---

## 3. Metadados Obrigatórios de Cada Fonte (`sources`) `[Fundador]`

Toda fonte cadastrada deve conter:
- **Instituição responsável** (ex.: Ministério da Saúde / CONITEC).
- **Título oficial do documento**.
- **Tipo de fonte** (diretriz, PCDT, RENAME, bula ANVISA, artigo, etc.).
- **Ano de publicação** e **versão/edição** (quando aplicável).
- **URL oficial** (quando disponível publicamente) e **data de acesso/verificação**.
- **Nota de licença / direitos autorais**.

---

## 4. Direitos Autorais e Redação Autoral `[Fundador]` + `[Proposta Técnica]`

- **Proibido plágio ou transcrição integral:** Não copiar textos, fluxogramas ou tabelas protegidas por direitos autorais de sociedades médicas ou livros pagos.
- **Síntese original com citação:** Os editores médicos do CLINBASE redigem sínteses clínicas originais, estruturadas nos blocos da plataforma, apontando exatamente de qual documento/seção a evidência foi extraída.
- **Links externos:** Sempre que a diretriz oficial for pública, fornecer o link direto para o documento original.

---

## 5. Política Rigorosa para Inteligência Artificial `[Fundador]`

### O que a IA PODE fazer (em fases futuras, a partir da Fase 4):
1. Monitorar portais e identificar publicações de novas versões de diretrizes, PCDTs, RENAME ou bulas.
2. Comparar (diff) uma versão anterior de um documento com a nova versão para destacar o que mudou.
3. Gerar **rascunhos internos de proposta de atualização** na fila do painel administrativo, com apontamento explícito das páginas/seções da fonte oficial.
4. Melhorar a busca semântica para localizar **conteúdos já revisados e publicados** dentro do CLINBASE.

### O que a IA NUNCA PODE fazer:
1. **Nunca publicar** conteúdo novo ou alterações terapêuticas automaticamente sem revisão e aprovação humana qualificada.
2. **Nunca apresentar** texto gerado por IA ao usuário final como se fosse uma diretriz oficial ou conduta validada.
3. **Nunca fabricar** doses, ajustes renais, interações ou referências bibliográficas.

---

## 6. Inteligência Científica, Citações, Aplicabilidade Brasileira e Direitos de Algoritmos *(Atualização v1.3)*

- **Catálogo verificado nas 29 especialidades:** Organizações científicas (sociedades nacionais/internacionais, periódicos, bases como PubMed, Europe PMC, Cochrane, Crossref, ClinicalTrials.gov, WHO ICTRP, OpenAlex e instâncias brasileiras/SUS como MS, CONITEC, ANVISA, RENAME, DATASUS, BVS/BIREME, Fiocruz, INCA e CFM) são cadastradas inicialmente como `pending_verification` e somente promovidas a `verified` após checagem HTTP/DOI real gravada em `source_verification_logs`.
- **Rastreabilidade exata e honestidade documental:** Toda vinculação entre afirmação clínica e fonte (`claim_source_links`) diferencia `exact`, `partial` e `unverified`, preservando página do documento, página do PDF, seção, subseção, parágrafo, número da recomendação, tabela, figura, suplemento e referência de linhas sem jamais inventar localizações ausentes.
- **Motor de citação padronizado:** Toda referência científica oferece formatação automática **ABNT (NBR 6023)** e **Vancouver (ICMJE)** utilizando exclusivamente metadados efetivamente registrados, além de exibir `Última verificação documental` separada da data de revisão clínica.
- **Aplicabilidade Brasileira obrigatória:** A plataforma diferencia explicitamente evidência científica internacional, recomendação de sociedade brasileira, protocolo MS/PCDT, registro sanitário na ANVISA, incorporação SUS/CONITEC e disponibilidade prática local (8 estados de alinhamento e avisos contextuais oficiais). Registro na ANVISA nunca equivale a incorporação no SUS, e incorporação no SUS nunca equivale a disponibilidade física imediata. **Classificação `aligned` exige obrigatoriamente documento nacional brasileiro específico, ativo e verificável vinculado em `national_source_id`** (páginas genéricas de índice de portais ou ausência de divergência conhecida não autorizam `aligned`; na dúvida, utilizar `under_national_evaluation`, `outdated_national_document`, `regulatory_pending_verification` ou `no_national_equivalent`).
- **Vigência documental sem obsolescência automática por idade (Etapa 4):** A idade da publicação (ex.: > 5 anos) **não** é tratada como regra automática de obsolescência. A perda de vigência é registrada apenas por evidência documental real (`superseded` com `superseded_by_source_id`, `retracted` ou evento aberto em `scientific_monitoring_events`), mantendo todo o histórico em `source_verification_logs` sem alterar snapshots publicados.
- **Localização `exact` rigorosa:** A promoção de `partial` para `exact` é permitida somente quando seção, subseção, página, tabela, figura ou número de recomendação tiverem sido confirmados no documento original (ex.: texto integral Open Access ou PDF oficial conferido), bloqueada no servidor quando ausentes localizadores estruturados.
- **Algoritmos e fluxogramas:** Toda peça visual declara sua origem (`authorized_original`, `external_link`, `clinbase_editorial_adaptation` ou `didactic_flowchart`), controla download/impressão conforme licença (`allow_download_print`) e exibe o aviso obrigatório `"Adaptação editorial CLINBASE — não é reprodução oficial do documento original."` sempre que se tratar de adaptação editorial.
- **Monitoramento contínuo, comparação de versões e retratações (Etapa 6):**
  - Toda descoberta externa classifica explicitamente o tipo documental (`new_guideline`, `guideline_update`, `new_version`, `erratum`, `retraction`, `expression_of_concern`, `clinical_trial`, `systematic_review`, `meta_analysis`, `brazilian_protocol_update`, `regulatory_change`, `superseded_document`, `other`). Preprints e estudos observacionais/de adesão jamais são promovidos a diretriz atualizada.
  - A comparação entre versões declara honestamente sua disponibilidade (`full_text_available`, `partial_document`, `metadata_only`, `inaccessible`) e nunca afirma alteração clínica apenas por mudança de título, ano ou paginação.
  - Retratações e expressões de preocupação vinculadas a claims/capítulos geram alerta `critical` preservando integralmente histórico e snapshots publicados até revisão clínica humana.
  - A diferenciação Brasil × Internacional é obrigatória em todo alerta: diretriz internacional atualizada não altera automaticamente PCDT/CONITEC nem avaliações brasileiras; registro ANVISA não implica incorporação no SUS, e incorporação não implica disponibilidade local imediata.
  - **Precisão e estágios brasileiros (Etapa 7):** todo alerta separa explicitamente **hierarquia documental (`evidence_tier`)**, **confiança da correspondência (`match_confidence`)**, **estágio brasileiro (`national_stage`: consulta pública ≠ relatório preliminar ≠ decisão de incorporação ≠ disponibilidade SUS; registro ANVISA ≠ incorporação SUS)** e **sinal farmacológico (`pharmacology_impact`)**. Publicações com ano futuro corrompido ou sem correspondência clínica/regulatória segura são filtradas para evitar poluição da fila editorial.
  - **Rigor de classificação e sinais de metadado (Etapa 8):** estudos observacionais, diagnósticos, epidemiológicos, comentários, resumos/highlights e comparações de diretrizes não são classificados como `new_guideline` ou `guideline_update`; artigos comuns em periódicos brasileiros indexados são distinguidos de diretrizes oficiais de sociedades; e alterações detectadas apenas por cabeçalhos HTTP (`ETag`, `Last-Modified`, `Content-Length`) nos CSVs abertos da ANVISA são tratadas como sinais de atualização de base (`low`/`moderate`), nunca como alteração clínica confirmada sem verificação do conteúdo.
  - **Identidade Farmacológica Oficial e Quarentena (Etapa 10):** nomes de princípios ativos extraídos de registros ANVISA/CMED ou da RENAME 2024 **não** são declarados como `official_dcb_confirmed` sem cruzamento direto contra a Lista Consolidada Oficial da DCB (RDC ANVISA nº 955/2024 — atualmente inacessível via automação por HTTP 403 na Biblioteca Digital ANVISA, sem contorno). Conflitos de substância/sal entre ANVISA Dados Abertos e CMED são obrigatoriamente isolados em `quarantine_status = 'quarantined'` até auditoria humana. Monografias farmacológicas, esquemas terapêuticos e interações medicamentosas nascem estritamente em `draft`/`draft_extracted` e nunca são publicados ou usados em sugestões automáticas de prescrição sem revisão médica humana.
