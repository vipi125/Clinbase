# Decisões Técnicas (ADRs), Riscos e Validações Humanas — CLINBASE

**Versão:** 1.2.1 (Revisão de Escopo — Urologia, Regras de Receituário e Módulo 08)  

---

## 1. Registro de Decisões Arquiteturais (ADRs)

| ID | Decisão | Origem | Alternativas Avaliadas | Justificativa da Recomendação |
| --- | --- | --- | --- | --- |
| **ADR-01** | Monólito modular em **Next.js (App Router) + TypeScript + Tailwind CSS** | `[Fundador]` + `[Proposta Técnica]` | SPA Vite + API NestJS/FastAPI separada | Menor custo operacional e complexidade, SSR rápido para páginas públicas selecionadas e fronteiras limpas (`domain`/`services`) para extrair workers depois |
| **ADR-02** | **PostgreSQL (Supabase) + Auth + Storage + Supavisor (Transaction Pooler)** | `[Fundador]` + `[Proposta Técnica]` | MongoDB/Firebase; Postgres em VPS manual | ACID e integridade referencial para o grafo clínico; Supavisor evita esgotamento de conexões em serverless sem custo adicional |
| **ADR-03** | **Drizzle ORM + Migrações SQL explícitas** | `[Fundador]` + `[Proposta Técnica]` | Prisma ORM; SQL puro | Máxima aderência a recursos nativos do PostgreSQL (`immutable_unaccent`, `tsvector`, `pg_trgm`, `CHECK`, RLS) com tipagem TypeScript forte |
| **ADR-04** | **Busca Médica Híbrida no PostgreSQL** (`portuguese` + `simple` + `immutable_unaccent` + `exact_aliases` + `pg_trgm`) atrás de `SearchProvider` | `[Fundador]` + `[Proposta Técnica]` | Algolia / Meilisearch / Typesense no dia 1 | Custo adicional zero no MVP, suporte explícito a siglas ambíguas, termos populares e separação princípio ativo/nome comercial; expansível para `pgvector` ou motor dedicado sem reconstruir o sistema |
| **ADR-05** | **Painel Administrativo próprio (`/admin`)** com fluxo editorial | `[Fundador]` + `[Proposta Técnica]` | CMS genérico (Strapi, Sanity, Contentful) | Permite travas médicas sob medida (fonte obrigatória, doses estruturadas, impacto cruzado de medicamentos, rollback revisado) sem licença externa |
| **ADR-06** | **Separação estrita entre Teto CMED e Preço de Farmácia; exibição apenas com dados reais** | `[Fundador]` | Exibir CMED como média ou usar dados simulados | Evita desinformação econômica; módulos SUS e preços só mostram valores quando houver fonte confiável e dados reais |
| **ADR-07** | **Zero dados de pacientes (PHI) no MVP** | `[Fundador]` + `[Proposta Técnica]` | Permitir cadastro de pacientes / receitas nominadas | Mantém o produto como biblioteca de referência clínica, reduzindo risco regulatório (ANVISA/CFM) e superfície crítica da LGPD |
| **ADR-08** | **IA bloqueada de publicação autônoma** | `[Fundador]` | Publicação semi-automática | Segurança do paciente e responsabilidade clínica exigem revisão humana qualificada em toda publicação |
| **ADR-09** | **Identidade definitiva: CLINBASE** (nova identidade do projeto anteriormente denominado INSIGHTS) | `[Fundador]` | Manter nome provisório | Marca institucional consolidada em caixa alta; sujeita à verificação jurídica/comercial pendente (Seção 3.5) |
| **ADR-10** | **Versionamento por `published_snapshot` JSONB imutável + Rollback via revisão formal** | `[Fundador]` + `[Proposta Técnica]` | Editar linhas publicadas in-place ou duplicar todas as tabelas filhas | Mantém MVP enxuto, garante estado clínico coerente/recuperável, nunca altera conteúdo no ar durante edição e impede sobrescrita de versões |
| **ADR-11** | **Segurança em duas camadas reais: `ActorContext` (servidor) + RLS/Trigger (Supabase)** | `[Fundador]` + `[Proposta Técnica]` | Confiar apenas em ocultação na UI ou apenas em RLS com Drizzle bypassando | Impede escalação de privilégio em `profiles.role`, valida chamadas diretas às APIs e protege acesso híbrido (`public_selected` vs. `authenticated_only`) |
| **ADR-12** | **Acesso híbrido gratuito + Autodeclaração profissional sem verificação** | `[Fundador]` | Sistema 100% fechado ou exigir validação de CRM no MVP | Facilita descoberta e adoção sem atrito nem cobrança no MVP, sendo transparente ao nunca apresentar autodeclaração como selo verificado |
| **ADR-13** | **Tema Claro e Escuro desde o início (`next-themes`) + Direção Visual Proposta A (refinável)** | `[Fundador]` + `[Proposta Técnica]` | Adiar Dark Mode para pós-MVP | Atende uso real em plantões noturnos desde a Etapa 1.1 com custo zero de biblioteca e contraste WCAG AA em ambos os temas |
| **ADR-14** | **Módulo 08 (Documentos Médicos) + Regras de Receituário na Farmacologia + Modo de Preenchimento 100% client-side** | `[Fundador]` + `[Proposta Técnica]` | Espalhar formulários na biblioteca ou salvar rascunhos com dados de pacientes no banco | Centraliza o suporte documental (Receituários, Atestados CFM 2.381/2024, LME/CEAF, Relatório Judicial e Declaração de Óbito) com versionamento normativo e **preserva a garantia de Zero PHI no servidor** ao manter qualquer rascunho preenchido estritamente na memória local do navegador |

---

## 2. Análise de Riscos Técnicos (Atualizada v1.2)

| Risco | Severidade | Impacto | Mitigação Consolidada |
| --- | --- | --- | --- |
| **Drizzle bypassar RLS no servidor** | Crítica | Vazamento de rascunhos ou execução administrativa por usuário comum | Toda consulta/mutação passa por `src/services` com `ActorContext` obrigatório + RLS ativo contra chamadas diretas ao PostgREST + testes automatizados de chamadas diretas às APIs |
| **Alteração de medicamento invalidar doenças/prescrições vinculadas** | Alta | Divergência clínica entre ficha farmacológica e prescrição | Vínculo `ON DELETE RESTRICT` + tabela `editorial_impact_alerts` gerando alerta automático na fila editorial sempre que um medicamento referenciado for atualizado |
| **Siglas médicas ambíguas na busca** (`IRA`, `IC`, `TV`, etc.) | Alta | Usuário abrir protocolo errado em situação de urgência | `exact_aliases` sem restrição de unicidade retornando todos os significados cadastrados no topo com especialidade/subtítulo desambiguador |
| **Esgotamento de conexões em serverless** | Média | Erros intermitentes sob carga no Next.js/Vercel | Uso obrigatório do Supavisor (Transaction Pooler, porta 6543) para a aplicação e conexão direta apenas para migrações |
| **Pausa automática e ausência de backup em plano gratuito** | Alta | Indisponibilidade ou perda de dados caso vá a produção no plano free | Regra explícita: plano gratuito somente em dev/staging; produção comercial exige plano pago com backups diários e testes trimestrais de restauração |
| **Ausência de API pública de preços de farmácias (Fase 3)** | Alta | Expectativa frustrada se prometido no MVP | Exibição estritamente condicionada a dados reais e fontes autorizadas; contratação/parceria tratada na Fase 3 |
| **Ambiente local sem Node.js LTS e Git** | Média | Impede execução da Etapa 1.1 | Instalação manual guiada pelo fundador antes de autorizar o início da Etapa 1.1 |

---

## 3. Análise de Riscos Regulatórios, Jurídicos e Clínicos

> **Importante:** Esta análise tem caráter técnico-preventivo e **não substitui parecer jurídico ou regulatório especializado**.

### 3.1 Enquadramento ANVISA — Software como Dispositivo Médico (SaMD — RDC nº 657/2022)
- **Cenário do MVP:** Biblioteca médica estruturada de referência e apoio informacional, sem coleta de dados de pacientes e sem emissão de diagnóstico ou conduta individualizada automatizada.
- **Ponto de atenção (Fases Futuras):** Qualquer evolução futura envolvendo dados individuais de pacientes, calculadoras que determinem conduta personalizada ou IA recomendando tratamento individualizado exigirá avaliação regulatória formal prévia junto à ANVISA.

### 3.2 Responsabilidade Clínica, Civil e Documental
- Dupla conferência editorial quando houver equipe; revisão humana qualificada obrigatória em toda publicação e restauração; rastreabilidade 100% obrigatória com fontes primárias; diferenciação clara de doses (administração, diária, peso, máxima) e aviso legal clínico permanente.
- **Governança específica de Documentos Médicos (Módulo 08):**
  - **Modelos oficiais versionados (ANVISA / CFM / MS):** Acompanhar datas de vigência normativa (ex.: modelos físicos de receituário da ANVISA com obrigatoriedade a partir de 18/05/2026; Resolução CFM nº 2.381/2024; instruções oficiais LME/CEAF e Manual da DO do MS), nunca mantendo modelos revogados como vigentes.
  - **Autenticidade de formulários controlados:** Para documentos oficiais controlados (como Declaração de Óbito e notificações/receituários controlados), o sistema orienta e referencia o modelo oficial vigente, **não gerando PDF informal que tente imitar o formulário oficial**.
  - **Declaração de Óbito (DO):** Explicitar a vedação ética/legal de assinar DO em branco e **nunca sugerir causas de morte sem fundamentação clínica**.
  - **Relatório Médico para Demanda Judicial vs. LME:** Mantidos em seções distintas com finalidades claras — o relatório fornece fundamentação clínica (não garante concessão judicial nem substitui requisitos administrativos ou jurídicos).

### 3.3 Direitos Autorais e Propriedade Intelectual `[Fundador]`
- Proibição absoluta de copiar textos literais ou tabelas protegidas de diretrizes e livros; todo conteúdo do CLINBASE deve ser síntese autoral citando rigorosamente a fonte primária e respeitando termos de uso de portais governamentais.

### 3.4 LGPD (Lei nº 13.709/2018)
- Zero dados de pacientes (PHI); minimização de dados dos usuários; clareza de finalidade; criptografia em trânsito e repouso; limpeza de histórico e exclusão definitiva de conta sob demanda.

### 3.5 Propriedade Industrial e Verificação da Marca CLINBASE `[Pendente de Aprovação]`
> **Atenção:** Esta documentação **não afirma** que o nome **CLINBASE** está juridicamente ou comercialmente disponível.

Permanece como pendência obrigatória antes de registro comercial ou divulgação pública:
1. Disponibilidade de domínios (`.com.br`, `.med.br`, `.com`).
2. Disponibilidade de usuários em redes sociais relevantes.
3. Busca de anterioridade e marcas semelhantes no **INPI**.
4. Mapeamento de possíveis conflitos com empresas ou produtos da área médica e tecnológica.

---

## 4. Questões que Permanecem Abertas (Não Resolvidas Apenas por Engenharia)

1. **Verificação jurídica/comercial da marca CLINBASE** (domínio, redes sociais, INPI e conflitos de mercado).
2. **Operação de curadoria dos conteúdos-piloto reais** (quem redigirá e assinará a revisão clínica inicial dos tópicos de Cardiologia, Emergência e Clínica Médica).
3. **Validação jurídica pré-lançamento** (Termos de Uso, Política de Privacidade LGPD e parecer preventivo sobre enquadramento ANVISA).
4. **Licenciamento futuro de fontes econômicas (Fase 3)** — não há API pública aberta de preços praticados em farmácias no Brasil; exigirá negociação comercial na Fase 3.
5. **Preparação do ambiente local** — instalação manual de Node.js LTS e Git for Windows pelo fundador antes de iniciar a Etapa 1.1.
