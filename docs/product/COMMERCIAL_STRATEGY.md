# Estratégia Comercial e Modelo de Receita — CLINBASE

> **Status do documento:** Proposta inicial de estratégia comercial (hipóteses de negócio a validar com usuários reais).  
> **Natureza das informações:** Este documento **não se baseia em pesquisa de mercado proprietária realizada**. Todos os preços, faixas de conversão e estimativas de disposição a pagar aqui descritos são **hipóteses comerciais** que exigem validação empírica antes de qualquer decisão de precificação definitiva ou contratação de gateway de pagamento.  
> **Separação obrigatória:** Este documento permanece separado de [`PRODUCT_VISION.md`](./PRODUCT_VISION.md) para não misturar a visão científica/editorial do produto com promessas comerciais não comprovadas.

---

## 1. Posicionamento de Valor no Mercado Brasileiro

A CLINBASE busca ocupar uma lacuna específica no mercado brasileiro de apoio à decisão e consulta clínica:

- **Fatos já verificados no produto atual (`dev`):**
  - Arquitetura focada em consulta rápida, editorial e sem dados de pacientes (zero PHI).
  - Rastreabilidade inline por afirmação clínica (localização documental exata, grau de evidência, citação ABNT/Vancouver e aplicabilidade brasileira separando diretriz internacional, sociedade brasileira, PCDT/CONITEC, ANVISA e SUS).
  - Motor de monitoramento contínuo de evidências e fontes brasileiras (CONITEC, MS, ANVISA Dados Abertos e periódicos nacionais), com triagem humana e versionamento imutável (`published_snapshot`).
- **Hipóteses de diferenciação comercial (a validar):**
  - Profissionais e estudantes brasileiros frequentemente combinam plataformas internacionais em inglês (custo elevado em dólar, sem contexto de SUS/RENAME/PCDT/ANVISA) com aplicativos locais de consulta rápida (que frequentemente carecem de rastreabilidade granular por afirmação e separação explícita de evidência vs. disponibilidade no SUS).
  - A combinação de **profundidade rastreável + realidade regulatória brasileira + prescrição/farmacologia + documentos médicos** tende a gerar maior retenção recorrente quando o acervo clínico atingir massa crítica publicada.

---

## 2. Estrutura Proposta de Planos (Hipóteses Comerciais)

### 2.1. Plano Gratuito (Aquisição e Descoberta)
- **Público-alvo:** Visitantes, estudantes no ciclo básico/clínico e médicos avaliando a plataforma.
- **Escopo sugerido:**
  - Acesso aberto a capítulos marcados como `public_selected` (amostra representativa e de alta qualidade, com rastreabilidade completa visível para demonstrar o padrão editorial).
  - Navegação completa pelo catálogo de especialidades e diretório público de fontes/organizações (`/evidencias`).
  - Criação de conta gratuita com acesso básico a consultas selecionadas e personalização de perfil/localização (CEP/município/UF).
  - Limite razoável de acesso a capítulos completos `authenticated_only` (ex.: cota mensal ou acesso restrito a módulos avançados, a calibrar após massa crítica de capítulos publicados).
- **Objetivo comercial:** Demonstrar rigor científico sem "parede opaca" logo no primeiro clique e converter usuários recorrentes para assinatura paga.
- **Nota de governança:** Nunca criar paywall que oculte avisos de segurança clínica, retratações ou alertas regulatórios em capítulos acessados.

### 2.2. Plano Estudante / Interno (Formação e Retenção Precoce)
- **Público-alvo:** Estudantes de Medicina (especialmente 5º–6º ano / internato) e recém-formados em preparação para residência.
- **Escopo sugerido:**
  - Acesso integral à Biblioteca Clínica publicada nas 29 especialidades.
  - Farmacologia completa (DCB, apresentações, posologias, ajustes renal/hepático, interações e requisitos de receituário) e Prescrição Médica estruturada (quando publicados).
  - Documentos Médicos em Modo de Aprendizagem (receituários, atestados, LME/CEAF, Declaração de Óbito).
  - Favoritos, histórico de consultas e blocos copiáveis.
- **Faixa de preço sugerida (hipótese a validar):** desconto estudantil expressivo em relação ao plano profissional (ex.: ~40% a 50% abaixo do profissional, mediante comprovação anual de vínculo acadêmico).
- **Justificativa:** Formar hábito cotidiano durante o internato e a residência reduz o custo de aquisição (CAC) no momento da transição para o plano profissional.

### 2.3. Plano Profissional (Motor Principal de Receita Individual)
- **Público-alvo:** Médicos generalistas, plantonistas, residentes e especialistas em prática ambulatorial/hospitalar.
- **Escopo sugerido:**
  - Tudo do Plano Estudante/Interno.
  - **Inteligência Científica e Atualizações:** alertas personalizados por especialidade de interesse sobre atualizações de diretrizes, decisões da CONITEC, PCDTs, restrições ANVISA e histórico detalhado de mudanças entre versões de capítulos.
  - **Ferramentas de produtividade clínica:** prescrições copiáveis completas por contexto assistencial, Modo de Preenchimento client-side (zero PHI no servidor) para documentos médicos e comparador terapêutico/econômico regional (quando integrado a fontes autorizadas).
  - **Rastreabilidade avançada:** exportação rápida de citações formatadas (ABNT/Vancouver) e quadro comparativo Internacional × Brasil/SUS.
- **Diferenciação anti-canibalização:** O estudante/interno obtém o núcleo completo de estudo e prática supervisionada; o profissional paga adicionalmente por **atualização contínua curada**, **economia de tempo no plantão/consultório** e **ferramentas operacionais de prescrição/documentos/inteligência econômica**.

### 2.4. Plano Institucional (B2B / Recorrência de Alto Valor)
- **Público-alvo:** Hospitais, redes de clínicas, secretarias municipais/estaduais de saúde, universidades/faculdades de Medicina e programas de residência médica.
- **Escopo sugerido:**
  - Licenciamento por assento (faixas de volume) ou domínio institucional com gestão centralizada de membros.
  - Painel de uso agregado e anônimo (sem rastreamento invasivo nem dados de pacientes) e acesso institucional às atualizações de diretrizes e protocolos SUS/ANVISA.
  - Futuro: padronização de protocolo institucional vinculado à biblioteca (sem misturar protocolo local com recomendação nacional da CLINBASE).
- **Característica comercial:** Ciclo de venda mais longo, porém com menor churn anual e maior receita por contrato (ACV).

---

## 3. Análise Crítica de Viabilidade (Hipóteses vs. Fatos)

| Dimensão | Fato comprovado hoje | Hipótese comercial a validar |
|---|---|---|
| **Infraestrutura e custo marginal** | Stack Cloudflare Workers + Hyperdrive + Neon PostgreSQL tem custo fixo inicial baixo e escalabilidade sob demanda. | Custo de infraestrutura por usuário ativo tende a permanecer baixo; o principal centro de custo real será **curadoria médica qualificada e revisão clínica humana**, não servidores. |
| **Prontidão para cobrar** | Hoje há **1 capítulo publicado** (`ICFEr v1`), **28 rascunhos** em evolução e **0 medicamentos cadastrados**. | **Não é viável cobrar assinatura antes** de publicar uma massa crítica de capítulos revisados + módulo de Farmacologia funcional. Cobrar cedo demais geraria rejeição e dano reputacional. |
| **Disposição a pagar** | Não foi realizada pesquisa de mercado formal. | Médicos plantonistas e residentes tendem a pagar por ferramentas que economizam tempo com segurança jurídica/clínica; estudantes são altamente sensíveis a preço e exigem plano acessível ou acesso via faculdade. |
| **Risco de canibalização** | — | Se o plano gratuito liberar 100% da biblioteca sem limite nem diferenciação, a conversão cairá; se o plano estudante incluir todos os alertas avançados e ferramentas de consultório sem verificação de vínculo, profissionais migrarão para o plano estudante. |

---

## 4. Estratégia de Aquisição, Conversão e Retenção (Proposta)

1. **Aquisição orgânica de alta confiança (SEO clínico e autoridade editorial):**
   - Capítulos selecionados em `public_selected` indexados por condição clínica, CID-10 e aplicabilidade brasileira (PCDT/SUS), servindo como vitrine real de qualidade.
   - Páginas públicas de rastreabilidade e diretório de sociedades/fontes (`/evidencias`).
2. **Ativação orientada por perfil:**
   - Aproveitar o onboarding já existente (`/completar-perfil` com formação, especialidades de interesse e localização) para apresentar atalhos relevantes sem criar ruído visual.
3. **Retenção por atualização contínua:**
   - O monitoramento científico contínuo (Etapas 6–8) cria motivo recorrente de retorno: quando uma diretriz relevante muda (ex.: GOLD, ADA, KDIGO, PCDT CONITEC), o assinante sabe **o que mudou, por quê e o que já vale no Brasil**.
4. **Canal universitário e de residências:**
   - Parcerias com ligas acadêmicas, diretórios acadêmicos e coordenações de residência para adoção inicial em grupo (validação de produto antes de grandes contratos hospitalares).

---

## 5. Pré-Requisitos Obrigatórios Antes de Monetizar

Antes de implementar qualquer gateway de pagamento ou cobrança real, a CLINBASE precisa cumprir marcos objetivos de produto:

1. **Massa crítica de conteúdo clínico publicado** (revisado por humanos, cobrindo condições de alta prevalência nas principais frentes assistenciais).
2. **Módulo de Farmacologia (Módulo 02) funcional** com dados oficiais validados (DCB, apresentações, posologias revisadas, regras de receituário e status SUS).
3. **Busca médica global rápida** cobrindo doenças, medicamentos, princípios ativos e protocolos publicados.
4. **Operação em ambiente de produção estável** (Cloudflare Workers + Neon produção + e-mail transacional real + política de privacidade e termos de uso formalmente revisados).
5. **Validação direta com usuários reais** (entrevistas e piloto controlado com estudantes, residentes e médicos para calibrar preço e empacotamento).

---

## 6. Fora de Escopo nesta Etapa
- Integração com gateway de pagamento (Stripe, Pagar.me, Asaas etc.).
- Criação de tabelas de faturamento/assinatura ou contratação de serviços pagos.
- Promessas comerciais na interface pública antes da disponibilidade real dos módulos.
