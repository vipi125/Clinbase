# Política Editorial e Controle de Versões — CLINBASE

**Versão:** 1.2.1 (Revisão de Escopo — Governança de Documentos Médicos e Declaração de Óbito)  

---

## 1. Papéis e Permissões Editoriais (RBAC) `[Proposta Técnica]`

| Papel | Permissões | Restrições |
| --- | --- | --- |
| **`reader`** (Usuário Clínico) | Ler apenas conteúdos com status `published`; usar busca, favoritos, histórico e perfil regional | Sem acesso a `/admin` nem a rascunhos |
| **`editor`** (Redator / Curador Médico) | Criar e editar rascunhos de doenças, medicamentos, prescrições, SUS e fontes; submeter para revisão (`in_review`) | **Não pode publicar** diretamente conteúdo clínico |
| **`clinical_reviewer`** (Revisor Médico) | Revisar fila `in_review`, devolver para ajustes com comentários, aprovar e publicar (`published`), arquivar (`archived`) | Toda publicação exige resumo da mudança (`change_summary`) e fontes vinculadas |
| **`admin`** (Administrador da Plataforma) | Todas as permissões editoriais + gestão de especialidades, usuários, papéis e visualização de `audit_logs` | Ações administrativas gravadas em log imutável |

> **Nota para a fase inicial:** Enquanto a operação tiver equipe enxuta (ex.: apenas o fundador), o perfil `admin` pode acumular o papel de revisor, mantendo ainda assim o registro formal de versão, resumo da mudança e fonte obrigatória.

---

## 2. Ciclo de Vida do Conteúdo

1. **Criação (`draft`):** O editor monta a estrutura (seções, linhas terapêuticas, posologias, prescrições) e vincula as fontes primárias.
2. **Checklist de Submissão (`draft` → `in_review`):** Validação automática no sistema verifica:
   - Campos obrigatórios preenchidos (incluindo unidades de dose e vias em prescrições).
   - Pelo menos 1 fonte verificável vinculada em `content_sources`.
   - Classificação SUS qualificada (não vazia) em medicamentos.
3. **Revisão Clínica (`in_review`):** O revisor verifica precisão científica, fidelidade às fontes citadas, segurança posológica (especialmente dose por peso e dose máxima), adequação ao contexto brasileiro (SUS/ANVISA) e ausência de cópia literal protegida por direitos autorais.
4. **Publicação (`published` via `published_snapshot`):**
   - Incrementa `current_version` (ex.: `v1` → `v2`).
   - Congela um **`published_snapshot` JSONB imutável** em `content_versions` capturando seções, linhas terapêuticas, apresentações, posologias, prescrições/itens e referências resolvidas naquele instante, com `change_summary`, `authored_by`, `reviewed_by` e `published_at`.
   - Atualiza `published_version_id`, `last_reviewed_at`, `last_reviewed_by` e limpa `has_unpublished_changes = false`.
   - Reindexa automaticamente o item em `search_documents` (respeitando `visibility`).
   - Se a entidade publicada for um **medicamento**, dispara detecção de impacto cruzado gravando alertas em `editorial_impact_alerts` para todas as doenças e prescrições que o referenciam.
   - Grava evento em `audit_logs`.
5. **Atualização Segura sem Interrupção:** Quando um conteúdo já publicado precisa de revisão, o editor altera apenas as tabelas de rascunho (`has_unpublished_changes = true`); os leitores continuam visualizando integralmente o `published_snapshot` vigente até a nova aprovação formal.
6. **Restauração de Versão Anterior (Rollback Formal):**
   - Restaurar uma versão anterior `vK` **nunca sobrescreve** versões existentes nem apaga o histórico.
   - A ação carrega os dados do snapshot `vK` para o rascunho estruturado, preenche `restored_from_version_id = vK.id`, sinaliza eventuais medicamentos ou fontes arquivados desde então e **exige obrigatoriamente nova revisão clínica (`in_review`) e publicação formal**, originando a versão **`vN+1`**.
7. **Arquivamento (`archived`):** Conteúdo obsoleto deixa de aparecer na biblioteca/busca ativa, preservando seu histórico completo e bloqueando exclusão física caso existam referências ativas.

---

## 3. Cadência de Revisão Periódica Recomendada `[Proposta Técnica]`

- **Protocolos de Emergência, UTI e Antimicrobianos:** Revisão programada a cada 6–12 meses ou imediatamente após nova diretriz relevante / nota de segurança da ANVISA.
- **Doenças Crônicas e Ambulatoriais:** Revisão a cada 12 meses ou quando houver atualização de diretriz da sociedade brasileira / PCDT CONITEC.
- **Disponibilidade no SUS (RENAME/CONITEC):** Revisão a cada nova edição da RENAME ou publicação relevante de incorporação/exclusão da CONITEC.
- **Receituários, Atestados, LME e Declaração de Óbito (Módulo 08 e Regras de Dispensação):** Revisão obrigatória imediata sempre que houver atualização normativa da ANVISA (ex.: novos modelos de receituários com vigência definida), do CFM (resoluções sobre documentos médicos) ou do Ministério da Saúde (LME/CEAF e Manual da DO), registrando `regulatory_effective_from` e marcando modelos anteriores com `regulatory_superseded_at` para nunca exibir modelos expirados como vigentes.
- **Governança própria da Declaração de Óbito (DO):** Revisão clínica e legal redobrada garantindo: (a) fidelidade integral ao Manual Oficial do Ministério da Saúde, (b) ausência total de sugestão automática ou arbitrária de causas de morte sem fundamentação clínica e (c) destaque permanente sobre a proibição de assinar DO em branco.
- **Indicador de obsolescência no Painel Admin:** O painel administrativo sinalizará automaticamente conteúdos cuja `last_reviewed_at` ultrapasse 12 meses ou cuja vigência normativa tenha expirado, colocando-os na fila de revisão preventiva.

---

## 4. Transparência para o Usuário Final

Em toda página de Doença, Medicamento ou Prescrição, o usuário visualiza:
- **Versão atual** (ex.: `v1.2`).
- **Data da última revisão editorial**.
- **Responsável pela revisão**.
- **Botão "Ver histórico de alterações"** (exibindo a lista de versões e seus resumos de mudança).
- **Lista completa de referências** com instituição, título, ano, versão, citação ABNT e Vancouver, localização exata na fonte, data da última verificação documental e link oficial.
- **Monitoramento de atualizações científicas (`scientific_monitoring_events`):** segue estritamente o fluxo `Detecção → Verificação documental → Análise de impacto (5 níveis: Informativo a Crítico) → Alerta editorial → Revisão humana`. Nenhum evento de monitoramento, retratação ou nova diretriz altera automaticamente capítulos publicados.

---

## 5. Critérios de Maturidade Científica e Transparência no Painel Editorial *(Etapa 4)*

A maturidade de cada capítulo é acompanhada no painel editorial (`/admin/biblioteca` e `/admin/biblioteca/doencas`) por **12 indicadores objetivos auditáveis**, **sem pontuação global artificial** e **sem atribuição automática de selo de qualidade ou prontidão para publicação**:

1. Fontes vinculadas; 2. Fontes documentalmente verificadas; 3. Fontes com vigência ativa confirmada (sem regra automática de obsolescência por idade); 4. Afirmações com e sem fonte vinculada; 5. Afirmações com localização `exact`; 6. Afirmações com localização `partial`; 7. Afirmações `unverified`; 8. Aplicabilidade brasileira fundamentada; 9. Aplicabilidade brasileira pendente; 10. Atualizações/alertas identificados (`superseded`/`retracted`/`scientific_monitoring_events`); 11. Pendências editoriais; 12. Estágio real de **revisão clínica humana** (distinguindo claramente *pesquisado*, *verificado documentalmente*, *preparado em rascunho*, *avaliado automaticamente*, *revisado por humano*, *aprovado* e *publicado*).

### Triagem Editorial de Alertas de Monitoramento Contínuo (Etapa 6)
- O painel `/admin/monitoramento` separa explicitamente cinco camadas: (1) informação extraída da fonte externa, (2) interpretação/correspondência determinística automatizada, (3) sugestão de IA (quando futuramente habilitada, hoje `null`), (4) decisão de triagem do editor/revisor e (5) conteúdo clínico formalmente revisado e publicado.
- `editor` pode iniciar análise (`under_review`), solicitar revisão clínica (`action_required`), encerrar sem alteração de conteúdo com justificativa (`no_content_change`) e propor revisão do nível de impacto. Apenas `clinical_reviewer` e `admin` podem encerrar definitivamente (`resolved` ou `dismissed`, com justificativa obrigatória de no mínimo 10 caracteres). Descartar um alerta nunca apaga seu registro nem seu histórico (`decisionHistory` + `audit_logs`).
- **Associação seletiva de claims e matriz das 29 especialidades (Etapa 7):** o motor nunca associa indiscriminadamente todas as claims de um capítulo a estudos observacionais ou revisões sem sobreposição específica de intervenção/fármaco/critério ou vínculo direto de fonte anterior. A matriz de cobertura em `/admin/monitoramento` distingue explicitamente especialidades `Ativas e testadas`, `Configuradas (aguardando 1ª varredura)` e `Lacunas de cobertura`.
