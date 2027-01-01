# Modelo de Conteúdo e Arquitetura de Informação Médica — CLINBASE

**Versão:** 1.2.1 (Revisão de Escopo — Urologia, Regras de Receituário e Módulo 08)  

---

## 1. Princípio Fundamental `[Fundador]`

O CLINBASE **não armazena páginas médicas como textos monolíticos**. Todo conhecimento é decomposto em **unidades estruturadas, reutilizáveis, interligadas e rastreáveis**, separando:
- **O quê** (Doença, subcondição, seção clínica).
- **Como decidir** (Protocolo, 1ª linha, 2ª linha, alternativas, refratários, critérios de internação/encaminhamento).
- **Com quê tratar** (Ficha farmacológica independente, apresentações, posologias e interações).
- **Como prescrever** (Modelos de prescrição por cenário assistencial).
- **Onde e como acessar no Brasil** (Enquadramento detalhado no SUS + alternativas comerciais).
- **Quanto custa** (Estrutura econômica regional separada de teto CMED).
- **Por quê / Base científica** (Referências, versão, revisor e histórico).

---

## 2. Taxonomia da Biblioteca Clínica (Módulo 01)

### 2.1 Especialidades e Cobertura Abrangente `[Fundador]`
A tabela `specialties` é 100% dinâmica (sem limite fixo no código) e contempla todas as **29 especialidades médicas cadastradas** com igual disponibilidade estrutural (sem privilégio permanente a especialidades-piloto):
1. Clínica Médica
2. Cardiologia
3. Emergência
4. Urologia
5. Terapia Intensiva
6. Ginecologia e Obstetrícia
7. Pediatria
8. Oftalmologia
9. Cirurgia
10. Reumatologia
11. Pneumologia
12. Neurologia
13. Infectologia
14. Gastroenterologia
15. Nefrologia
16. Endocrinologia
17. Dermatologia
18. Hematologia
19. Oncologia
20. Anestesiologia
21. Neurocirurgia
22. Psiquiatria
23. Ortopedia
24. Otorrinolaringologia
25. Radiologia
26. Patologia
27. Medicina de Família e Comunidade
28. Geriatria
29. Medicina Preventiva

> **Diretriz de Expansão Abrangente (Etapa 3):** A biblioteca clínica cresce de forma equilibrada entre todas as 29 especialidades cadastradas, utilizando o capítulo publicado de *Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)* como referência de qualidade estrutural e rastreabilidade por afirmação clínica (`clinical_claims`, `claim_source_links` e `brazilian_applicability_assessments`). Novos capítulos nascem estritamente em `draft` e nunca são publicados automaticamente sem revisão clínica humana.

### 2.2 Diferenciação Obrigatória de Estados de Maturidade do Conteúdo `[Fundador]`
Nenhum conteúdo clínico pode ser tratado ou exibido como validado apenas por estar cadastrado no banco. O sistema distingue rigorosamente 4 estados:
1. **Especialidade cadastrada:** Estrutura taxonômica ativa, podendo ainda não possuir tópicos publicados (exibe aviso claro de *"Em preparação editorial"*).
2. **Conteúdo em elaboração (`draft`):** Rascunho interno restrito ao `/admin`.
3. **Conteúdo em revisão (`in_review`):** Em conferência médica qualificada; ainda oculto dos usuários finais.
4. **Conteúdo validado e publicado (`published` com `published_version_id`):** Único estado visível aos usuários finais — exige obrigatoriamente fonte identificável, data de revisão e aprovação humana qualificada congelada em `published_snapshot`.

### 2.2 Hierarquia Multi-Nível de Tópicos
A tabela `diseases` usa autorrelacionamento (`parent_id`), permitindo árvores arbitrárias:
- Nível 1: **Especialidade** (ex.: `Cardiologia`)
- Nível 2: **Capítulo / Condição** (ex.: `Insuficiência Cardíaca`, `Arritmias`)
- Nível 3: **Subcapítulo / Síndrome / Cenário** (ex.: `Edema Agudo de Pulmão`, `Choque Cardiogênico`, `Fibrilação Atrial`, `Bloqueios Atrioventriculares`)
- Nível 4 (seções dentro de cada página): **Blocos independentes** em `disease_sections`.

### 2.3 Blocos Padrão de uma Página de Doença `[Fundador]`
Nem toda condição precisa preencher todos os blocos, mas a taxonomia padronizada garante consistência visual e editorial:
1. Definição
2. Fisiopatologia
3. Classificação
4. Quadro clínico
5. Diagnóstico
6. Exames complementares
7. Diagnósticos diferenciais
8. Estratificação de risco
9. Tratamento não farmacológico
10. Tratamento farmacológico (integrado às linhas terapêuticas do Módulo 04)
11. Tratamento ambulatorial
12. Tratamento hospitalar
13. Tratamento em situações de descompensação
14. Situações refratárias
15. Contraindicações e precauções
16. Critérios de internação
17. Critérios de encaminhamento
18. Fluxograma / Algoritmo clínico (quando aplicável)
19. Seções interligadas automaticamente pelo sistema: **Prescrições relacionadas**, **Medicamentos utilizados (com acesso SUS)** e **Referências científicas**.

---

## 3. Modelo Estruturado de Farmacologia (Módulo 02)

Cada medicamento tem ficha própria com:
- **Identificação:** Nome genérico, DCB (Denominação Comum Brasileira), nomes comerciais no Brasil, sinônimos, classe farmacológica.
- **Perfil farmacológico:** Mecanismo de ação, farmacocinética, indicações.
- **Apresentações (1:N):** Forma farmacêutica, concentração, via, embalagem e quantidade de unidades (base para estimativa de custo por tratamento).
- **Posologias (1:N por população e indicação):** Adulto, pediátrica, neonatal, idoso, gestante — diferenciando obrigatoriamente **dose por administração**, **dose diária**, **dose por peso** e **dose máxima**, além de via, intervalo e duração.
- **Segurança:** Ajuste renal, ajuste hepático, contraindicações, reações adversas, interações medicamentosas estruturadas (com grau de gravidade), gestação e lactação, cuidados especiais e monitoramento.
- **Requisitos de prescrição e dispensação *(v1.2.1)*:** Tipo de receituário exigido (nunca reduzindo apenas a "1 ou 2 vias"), quantidade de vias, qual via fica retida vs. paciente, validade da receita, limite de quantidade prescrita, necessidade de notificação específica, regras de tratamento prolongado, dados obrigatórios do prescritor e do paciente e versão oficial vigente do modelo para impressão (ex.: modelos físicos atualizados da ANVISA com obrigatoriedade a partir de 18/05/2026).
- **Acesso e Economia (Módulos 05 e 06):** Enquadramento detalhado no SUS por apresentação + estrutura de preços particulares.

---

## 6. Modelo do Módulo 08 — Documentos e Formulários Médicos *(v1.2.1)* `[Fundador]`

Organizado em aba dedicada próxima de **Prescrições**, com busca própria e **4 grandes áreas**:
1. **Receituários e prescrições:** tipos de receita, vias, retenção, validade, preenchimento correto e acompanhamento de versões vigentes dos modelos oficiais da ANVISA.
2. **Atestados e declarações médicas:** atestado de afastamento por motivo de saúde, acompanhamento, declaração de comparecimento, atestado de saúde e relatório médico circunstanciado (Resolução CFM nº 2.381/2024).
3. **Laudos e solicitações de medicamentos:**
   - **Acesso ao CEAF/SUS (LME + PCDT):** identificação no CEAF, consulta ao PCDT, preenchimento do LME (destacando campos de responsabilidade exclusiva do médico: diagnóstico, anamnese, CID-10, medicamento e quantidade), prescrição associada, documentos complementares e renovação.
   - **Relatório Médico para Demanda Judicial (separado do LME):** documentação de diagnóstico/histórico, tratamentos prévios e respostas, falhas/intolerâncias/contraindicações, justificativa clínica, evidências/diretrizes, dose/duração/continuidade e alternativas no SUS com justificativa de inadequação — deixando explícito que fornece fundamentação clínica e não garante concessão judicial nem substitui requisitos jurídicos/administrativos.
4. **Declaração de Óbito (DO) — governança clínica própria:** diferença entre DO e Certidão de Óbito, responsabilidade médica, emissão em óbitos hospitalares/domiciliares/sem assistência, critérios de IML vs. SVO, identificação do falecido, preenchimento da Parte I (sequência causal) e Parte II (condições contribuintes), causa básica, erros frequentes e exemplos didáticos (Manual Oficial do MS). **Regras invioláveis:** nunca sugerir causas de morte sem fundamentação clínica; explicitar proibição de assinar DO em branco.

Cada documento oferece **Modo de Aprendizagem** (finalidade, quando usar, quem pode emitir, requisitos legais e erros frequentes) e **Modo de Preenchimento** (explicação campo a campo + rascunho preenchível **100% local no navegador, sem salvar dados de pacientes no servidor**, respeitando modelos oficiais vigentes sem gerar PDFs informais substitutivos de formulários controlados).

---

## 4. Modelo de Prescrição (Módulo 03)

Cada `PrescriptionTemplate` pertence a um contexto assistencial explícito:
- `Ambulatorial`
- `Hospitalar`
- `Emergência`
- `UTI`
- `Pediátrica`
- `Específica por Especialidade`

E cada `PrescriptionItem` vincula-se diretamente ao medicamento (e opcionalmente à apresentação) para evitar divergências de nomenclatura e garantir navegação direta para a ficha farmacológica.

---

## 5. Modelo de Classificação SUS (Módulo 05) e Exibição Condicional `[Fundador]`

Informações de disponibilidade no SUS (e dados econômicos do Módulo 06) **só podem ser exibidas quando existirem dados reais respaldados por fontes oficiais verificáveis**. Quando presentes, a classificação segue obrigatoriamente o padrão qualificado (proibido usar apenas "Sim/Não"):
- **Atenção Básica (CBAF):** Componente Básico da Assistência Farmacêutica (dispensado em UBS/farmácias municipais conforme REMUME local).
- **Componente Estratégico (CESAF):** Programas estratégicos do Ministério da Saúde.
- **Componente Especializado (CEAF):** Dispensação mediante critérios e documentação de **PCDT** (indicar explicitamente qual PCDT se aplica).
- **Padronizado em Serviços Hospitalares:** Uso hospitalar/urgência conforme padronização da instituição.
- **Não incorporado ao SUS:** Sem incorporação vigente pela CONITEC/RENAME.
- **Disponível comercialmente (Particular):** Opção adquirida em farmácias comerciais.

---

## 6. Regra de Dados no Ambiente de Desenvolvimento e Leitura via `published_snapshot`

Para validar todas as telas e fluxos do MVP sem violar a regra de **nunca inventar dados médicos**:
- O seed técnico inicial cadastra as **29 especialidades reais** (nomes e slugs estruturais), sem nenhum capítulo clínico fictício persistido.
- A leitura pública em `/biblioteca/[slug]/[diseaseSlug]` utiliza **exclusivamente** o payload JSONB imutável `published_snapshot` da versão apontada por `published_version_id` em `public.content_versions` (validado estritamente por schema Zod v1 em `src/services/library/snapshot.ts`, cobrindo metadados, seções ordenadas por `sortOrder`, linhas terapêuticas ordenadas por categoria/ordem e referências resolvidas). **É proibido fazer fallback para tabelas operacionais (`disease_sections`, `therapeutic_lines`) quando o snapshot estiver ausente ou corrompido.**
- Registros de teste estrutural efêmeros levarão a flag `is_demo_placeholder = true` e exibirão um banner inequívoco: **`[CONTEÚDO DEMONSTRATIVO DE DESENVOLVIMENTO — NÃO UTILIZAR PARA CONDUTA CLÍNICA]`**.
- Registros com `is_demo_placeholder = true` são bloqueados automaticamente na camada de leitura e pelo RLS em ambiente de produção.
- O motor de monitoramento contínuo (`scientific_monitoring_runs` / `scientific_monitoring_events`) opera exclusivamente como camada de descoberta, correlação e triagem editorial sobre o grafo `organizations ↔ sources ↔ clinical_claims ↔ diseases ↔ brazilian_applicability_assessments`: ele identifica capítulos em `draft` e `published` potencialmente afetados, mas **nunca** altera `content_versions.published_snapshot` nem o conteúdo clínico publicado sem revisão humana formal.
- **Ponte de farmacologia e segurança medicamentosa (Etapa 7):** alterações regulatórias e de farmacovigilância (ANVISA Registros/Restrições/VigiMed, bula, contraindicação, interação, RENAME) são sinalizadas via `pharmacology_impact = true` e cruzadas apenas com medicamentos e claims efetivamente cadastrados, sem inventar catálogo farmacológico nem alterar prescrições automaticamente.
