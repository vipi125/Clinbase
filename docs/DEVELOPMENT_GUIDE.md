# Guia de Desenvolvimento Local — CLINBASE

Guia prático para iniciar, testar e diagnosticar a CLINBASE localmente no seu computador conectado ao banco **Neon `clinbase_dev`**.

---

## 1. Iniciar e acessar o projeto

Abra o terminal na pasta do projeto (`C:\Projetos\clinbase`) e execute:

```powershell
npm run dev
```

- **Endereço no navegador:** [http://localhost:3000](http://localhost:3000)
  *(Use sempre `localhost:3000`, e não `127.0.0.1:3000`, para que os cookies de autenticação correspondam exatamente a `BETTER_AUTH_URL`.)*
- **Parar o servidor:** pressione `Ctrl + C` no terminal (e confirme `S` se o PowerShell perguntar).

> **Observação no Windows PowerShell:** se `npm` retornar erro de política de execução (`npm.ps1 cannot be loaded`), utilize `npm.cmd run dev` ou ajuste a política para o usuário atual com `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

### Modo opcional: preview no runtime Cloudflare Workers (`workerd`)

Quando quiser testar localmente no mesmo runtime usado pela Cloudflare (sem fazer deploy):

```powershell
npm run preview
```

- **Endereço no navegador:** [http://localhost:8787](http://localhost:8787) (lê `.dev.vars`, separado da porta `3000`).

---

## 2. Verificar se o banco e o ambiente estão conectados

Antes ou durante os testes, rode em um único comando:

```powershell
npm run dev:check
```

O comando verifica, sem expor senhas:
1. Versão do Node.js.
2. Presença de `.env.local` e `.dev.vars` (e se continuam ignorados pelo Git).
3. Configuração do ambiente `dev` (`clinbase_dev`, roles `clinbase_app` e `clinbase_auth`, endpoint direto do Neon).
4. **Conexão real ao Neon `clinbase_dev`** com `clinbase_app` (consultando as 29 especialidades ativas sob RLS) e com `clinbase_auth`.

---

## 3. Executar testes e validações

| Comando | O que faz |
|---|---|
| `npm run test` | Executa toda a suíte unitária (`Vitest`) |
| `npm run test:all` | Executa `typecheck` + `lint` + `test` em sequência |
| `npm run build` | Valida o build de produção do Next.js |
| `npm run build:cf` | Valida o bundle OpenNext para Cloudflare Workers |

---

## 4. O que já está pronto para testar hoje vs. o que ainda está em preparação

### Disponível para teste agora
- **Página inicial (`/`)**: visão editorial, frentes iniciais de validação de conteúdo (esclarecendo igual relevância das 29 especialidades), módulos e navegação principal.
- **Biblioteca Clínica (`/biblioteca`, `/biblioteca/[slug]` e `/biblioteca/[slug]/[diseaseSlug]`)**: conectada ao PostgreSQL real (`clinbase_dev`), exibindo as 29 especialidades ativas, contagem real de capítulos publicados, leitura editorial de capítulos clínicos exclusivamente a partir de `published_snapshot` imutável (índice lateral/recolhível, seções copiáveis, linhas terapêuticas, aplicabilidade brasileira, afirmações com localização exata, algoritmos/fluxogramas com zoom, referências com citação ABNT/Vancouver e histórico de versões publicadas), controle de acesso (anônimo vs. autenticado), HTTP `404` real para rotas inexistentes, estados vazios honestos e tratamento de indisponibilidade.
- **Fontes, Evidências e Integração SUS (`/evidencias`)**: catálogo real com 166 sociedades médicas, periódicos, bases de indexação e instâncias oficiais brasileiras/SUS cobrindo todas as 29 especialidades (com verificação HTTP real e histórico imutável em `source_verification_logs`), busca por especialidade/escopo/tipo/categoria, consulta estruturada RENAME/SUS e visualizador de algoritmos.
- **Autenticação, verificação de e-mail e perfil completo**:
  - **Cadastro simples (`/cadastro`)**: Nome, E-mail e Senha, com criação atômica de usuário e perfil (`Leitor`) no PostgreSQL.
  - **Personalização inicial opcional (`/completar-perfil`)**: boas-vindas pós-cadastro em 3 etapas curtas (com opção *Pular por enquanto*): informações pessoais, localização padrão (CEP com busca assistida + preenchimento manual), formação/atuação (7 categorias; CRM opcional apenas para médicos) e seleção múltipla livre entre todas as 29 especialidades e 7 módulos.
  - **Minha conta (`/conta`) e Configurações (`/conta/configuracoes`)**: visualização do status real de verificação de e-mail, indicador discreto de preenchimento do perfil e edição independente por seção (`GET/PATCH /api/account/profile`).
  - **Verificação de e-mail (`/verificar-email`) e recuperação de senha (`/recuperar-senha`)**: em desenvolvimento sem provedor real configurado (`RESEND_API_KEY`/`EMAIL_FROM`), exibe aviso transparente (sem falsa confirmação) e disponibiliza captura local autenticada exclusiva do titular (`/api/dev/mail-outbox`) para testar a confirmação de e-mail ponta a ponta, além de cooldown de reenvio (60s).
- **Núcleo Editorial e Inteligência Científica (`/admin`, `/admin/biblioteca`, `/admin/revisoes`, `/admin/fontes`, `/admin/evidencias`, `/admin/sus`, `/admin/monitoramento` e `/admin/usuarios`)**: painel administrativo completo protegido por `ActorContext` + `FORCE RLS` + RBAC (`editor`, `clinical_reviewer`, `admin`), incluindo descoberta bibliográfica real (Crossref, PubMed, Europe PMC, ClinicalTrials.gov, OpenAlex), verificador documental de URL/DOI, gestão de afirmações rastreáveis + localização exata, aplicabilidade brasileira, algoritmos/fluxogramas, RENAME/SUS e console de monitoramento de atualizações científicas sem publicação automática.
- **Rotas protegidas**: `/conta`, `/conta/configuracoes`, `/completar-perfil`, `/favoritos`, `/historico` e `/admin/*` (usuário anônimo é redirecionado para `/entrar?next=...`).
- **Tema claro/escuro e responsividade**: alternância no cabeçalho em desktop e mobile (`390px`).

### Ainda em preparação (sem conteúdo clínico fictício)
- **Farmacologia (`/medicamentos`), Prescrições (`/prescricoes`) e Documentos Médicos (`/documentos`)**: estrutura de navegação e áreas prontas; conteúdo funcional entrará nas etapas seguintes.
- **Busca global (`Ctrl + K`)**: interface e categorias prontas; integração com busca real no PostgreSQL entra após o cadastro dos primeiros conteúdos.
- **Envio real de e-mails (Resend), R2, SUS oficial e preços regionais**: não configurados nesta fase de desenvolvimento.

---

## 5. Problemas comuns e como resolver

- **Primeira consulta demora ~2–4 segundos após pausa:** o Neon Free entra em suspensão (*scale-to-zero*) após 5 minutos de inatividade e desperta automaticamente na primeira requisição.
- **Erro `EADDRINUSE: address already in use :::3000`:** já existe outro servidor rodando na porta `3000`. Feche o terminal anterior ou encerre o processo Node antes de rodar `npm run dev` novamente.
- **Login parece não persistir no navegador:** confirme que está acessando `http://localhost:3000` (e não `http://127.0.0.1:3000`).
- **Erro `Biblioteca temporariamente indisponível` ou `Serviço de autenticação temporariamente indisponível`:** rode `npm run dev:check` para confirmar conectividade com a internet e com o Neon `clinbase_dev`.
- **Erro `no local hyperdrive connection string`:** verifique se `.env.local` contém `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` e `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE_AUTH` (rode `npm run dev:check`).

---

## 6. Procedimento futuro para mover o projeto para `D:\Projetos\clinbase`

A inspeção do projeto confirmou que **não há caminhos absolutos fixos (`C:\Projetos\clinbase`)** no código-fonte, nos scripts, no `wrangler.jsonc` nem no `.neon`. As autenticações OAuth das CLIs (Wrangler e Neon) ficam no perfil do usuário Windows (`%APPDATA%` / `%USERPROFILE%`) e continuam válidas automaticamente após a mudança.

Quando decidir realizar a mudança:

1. **Pare qualquer servidor em execução** (`Ctrl + C`) e feche o editor/Antigravity no workspace `C:\Projetos\clinbase`.
2. **Crie a pasta pai no destino** (se ainda não existir) e **mova a pasta inteira** pelo PowerShell — isso preserva integralmente `.git` (histórico), `.env.local`, `.dev.vars` e `.neon`:
   ```powershell
   New-Item -ItemType Directory -Force -Path "D:\Projetos" | Out-Null
   Move-Item -Path "C:\Projetos\clinbase" -Destination "D:\Projetos\clinbase"
   ```
   *(Se preferir copiar antes de remover a origem como segurança extra, use `robocopy "C:\Projetos\clinbase" "D:\Projetos\clinbase" /E /COPYALL /XD node_modules .next .open-next .wrangler`, depois rode `npm ci` no destino e só remova `C:\Projetos\clinbase` após validar tudo.)*
3. **Limpe caches de build locais** no novo local (evita referências antigas de caminho em caches do Next.js/OpenNext):
   ```powershell
   Set-Location "D:\Projetos\clinbase"
   Remove-Item -Recurse -Force -ErrorAction SilentlyContinue .next, .open-next, .wrangler
   ```
4. **Reinstale dependências** (recomendado ao cruzar unidades `C:` → `D:` para recriar links internos em `node_modules/.bin`):
   ```powershell
   npm ci
   ```
5. **Abra `D:\Projetos\clinbase` como novo workspace** no Antigravity/editor e valide:
   ```powershell
   git status
   npm run dev:check
   npm run cf-typegen
   npm run test:all
   npm run dev
   ```
   - `git status` deve manter exatamente o histórico e branch `main` (o remoto `origin` no GitHub continua o mesmo).
   - `wrangler.jsonc` continua apontando para os mesmos IDs de Hyperdrive (`clinbase-dev-app` e `clinbase-dev-auth`), e `.neon` continua apontando para o mesmo projeto Neon (`cold-poetry-41077754`).
