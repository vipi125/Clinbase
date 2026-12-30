# Estratégia de Testes e Qualidade — CLINBASE

**Versão:** 1.2.1 (Revisão de Escopo — Regras de Receituário e Módulo 08)  
**Princípio `[Fundador]`:** Nenhuma funcionalidade é considerada concluída sem testes executados e validados — e nenhuma operação é considerada segura apenas porque a interface não oferece acesso a ela.

---

## 1. Pirâmide de Testes (v1.2) `[Proposta Técnica]`

| Camada | Ferramenta Recomendada | O que Valida |
| --- | --- | --- |
| **Análise Estática e Tipagem** | TypeScript (`strict`), ESLint | Contratos de domínio, tipos de `published_snapshot`, ausência de bypass do `ActorContext` |
| **Testes Unitários** | Vitest | Validadores Zod, formatação de texto copiável de prescrições, máquina de estados editorial (`draft → in_review → published`), lógica de rollback, sanitização Markdown e regras de ranqueamento de busca |
| **Testes de Integração (Banco, Busca & Segurança)** | Vitest + PostgreSQL/Supabase de teste | Migrações SQL (`immutable_unaccent`, `CHECK` anti-ciclo), geração e leitura de `published_snapshot`, alertas de impacto cruzado, **Busca Médica Híbrida** (siglas ambíguas, termos populares, princípio ativo vs. nome comercial) e **chamadas diretas de acesso não autorizado às APIs e ao PostgREST (RLS)** |
| **Testes End-to-End (E2E)** | Playwright | Jornadas reais em desktop e mobile, em **modo claro e modo escuro**: consulta pública (`public_selected`), convite para cadastro gratuito, login/autodeclaração, busca `Ctrl+K`, navegação doença → prescrição → medicamento, cópia, favoritos/histórico e ciclo completo de edição + rollback no `/admin` |
| **Auditoria de Acessibilidade e Contraste** | Playwright + verificação WCAG AA | Contraste ≥ 4.5:1 em **ambos os temas (claro e escuro)**, navegação integral por teclado e ausência de flash de tema ao carregar |

---

## 2. Casos de Teste Obrigatórios de Segurança (Chamadas Diretas às APIs e RLS)

1. **Acesso anônimo (`anon`):**
   - Chamada direta à API/rota de uma doença `authenticated_only` ou em `draft`/`in_review` deve retornar `401/403/404` sem vazar dados.
   - Consulta direta ao PostgREST do Supabase com chave `anon` não pode retornar rascunhos, `audit_logs`, `profiles`, `user_favorites` ou `user_history`.
2. **Escalação de privilégio (`reader`):**
   - Chamada HTTP direta a rotas/actions administrativas (`/admin`, `publish`, `createDisease`, `updateRole`) com sessão de `reader` deve falhar com `403 Forbidden`.
   - Envio direto de `{ role: 'admin' }` no payload de atualização de perfil ou via PostgREST `UPDATE profiles` deve ser bloqueado tanto pelo Zod no servidor quanto pela trigger/RLS no PostgreSQL.
3. **Separação de papéis editoriais (`editor` vs. `clinical_reviewer`):**
   - Chamada direta ao método `publish()` ou `archive()` com sessão de `editor` deve retornar `403 Forbidden`.
4. **Isolamento entre usuários (IDOR):**
   - Usuário A tentando ler, alterar ou excluir `user_favorites`, `user_history` ou `profiles` do usuário B via chamada direta à API deve ser bloqueado.

---

## 3. Casos de Teste Específicos do Domínio Médico

1. **Imutabilidade no PostgreSQL (Etapa 1.2):** Tentar executar `UPDATE` ou `DELETE` diretamente sobre `content_versions` (incluindo `published_snapshot`) deve falhar no banco de dados via trigger/permissões, independentemente da camada de aplicação.
2. **Consistência de referências clínicas no `published_snapshot` (Etapas 1.3 e 1.4):** Verificar que cada snapshot de doença ou prescrição preserva os IDs das versões específicas de medicamentos, apresentações, posologias e referências vigentes no instante da publicação, e que publicar uma nova versão de um medicamento **não altera retroativamente** o snapshot já publicado de doenças ou prescrições. Editar rascunhos tampouco altera o que leitores visualizam até nova publicação formal.
3. **Restauração (Rollback) segura (Etapa 1.3):** Restaurar `v1` quando o item está em `v2` deve carregar um rascunho ligado a `restored_from_version_id`, exigir revisão e publicação formal, gerar `v3` e preservar `v1` e `v2` intactas em `content_versions`.
4. **Fluxo de impacto cruzado de medicamentos (Etapa 1.4):** Publicar alteração em um medicamento referenciado por doenças ou prescrições deve gerar automaticamente alertas rastreáveis em `editorial_impact_alerts` identificando cada item dependente e sua versão publicada pendente de revisão editorial; tentar excluir fisicamente o medicamento deve ser bloqueado (`ON DELETE RESTRICT`).
4. **Rastreabilidade obrigatória:** Tentar publicar doença, medicamento ou prescrição sem fonte vinculada deve falhar no servidor.
5. **Busca médica e siglas ambíguas:**
   - Buscar `"hipertensao"` (sem acento) retorna `"Hipertensão Arterial"`.
   - Buscar sigla ambígua (ex.: `"IRA"`) retorna **todas** as entidades cadastradas com aquele alias (ex.: *Injúria Renal Aguda* e *Insuficiência Respiratória Aguda*) com especialidade desambiguadora.
   - Buscar por nome comercial categoriza em `Nomes comerciais` diferenciando claramente o nome comercial do princípio ativo correspondente.
   - Buscar termo popular retorna a condição associada.
   - Busca como `anon` nunca retorna conteúdos `authenticated_only` nem `draft`.
6. **Fidelidade do botão Copiar:** Preservar integralmente medicamento, apresentação, concentração, dose por administração, diária, por peso, máxima, unidade, via, frequência, duração e quantidade.
7. **Exibição estrita de SUS/Preços e bloqueio de placeholders:** SUS e preços só aparecem com dados reais/fontes válidas; `is_demo_placeholder = true` nunca é exposto em produção.
8. **Requisitos de prescrição e dispensação (Etapas 1.4 e 1.6):** Validar que regras de receituário incluem tipo de receita, vias, retenção, validade, limite de quantidade e vigência normativa, e que modelos com `regulatory_superseded_at` no passado nunca são apresentados como vigentes.
9. **Garantia Zero PHI no Modo de Preenchimento do Módulo 08 (Etapa 1.8):** Teste E2E/rede interceptando requisições HTTP durante o preenchimento de um rascunho de documento médico confirmando **zero envio de dados preenchidos pelo profissional ao servidor** e limpeza ao sair da página; validar ainda que documentos com `is_official_controlled_form = true` não expõem gerador informal de PDF substitutivo.
