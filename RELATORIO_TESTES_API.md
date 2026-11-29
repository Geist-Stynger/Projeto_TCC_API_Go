# Relatório de testes — TCC_API_GO (back-end Go/Gin)

**Data da execução:** 24/11/2026, 17:53 – 17:56 (America/Sao_Paulo)
**Projeto testado:** `/home/the_carioca/Documents/TCC_API_GO` (back-end em `back-end/`)
**Responsável pela execução:** agente OpenCode (testes automatizados e requisições HTTP reais)

---

## 1. Resumo executivo

| Item | Resultado |
|---|---|
| Compilação (`go build ./...`) | ✅ OK |
| Análise estática (`go vet ./...`) | ✅ OK |
| Testes unitários (`go test ./... -v`) | ✅ 3/3 PASS |
| Requisições HTTP executadas | **76** (65 de fluxo funcional + 11 de segurança/validação) |
| Erros, panics ou travamentos no servidor | **0** |
| Funcionalidades principais (cadastro, login, JWT, CRUD de usuário/categoria/arquivo, upload, download, logs) | ✅ Funcionando |
| Problemas relevantes encontrados | **1 crítico (IDOR)**, 2 médios, 4 baixos/informativos |

**Conclusão:** a API está funcionando no que se propõe (todos os fluxos principais respondem corretamente e os testes do repositório passam). **Não está pronta para produção** sem a correção do controle de acesso (qualquer usuário autenticado consegue ler, alterar e excluir dados de outros usuários) e do segredo JWT padrão/fallback.

---

## 2. Metodologia e cuidados com o projeto original

1. Localizei o projeto em `Documents/TCC_API_GO` e **li todo o código-fonte** antes de testar (`main.go`, `server/`, `routes/`, `auth/`, `controllers/`, `models/`, `database/`, `utils/`, testes e `.env.example`).
2. **Copiei o back-end para `/tmp/opencode/tcc_api_test`** e fiz todos os testes nessa cópia. Motivo: o teste `controllers/arquivo_controller_test.go` chama `database.Connect()` e remove a pasta `files` (`os.RemoveAll("files")`), o que apagaria o banco `files/database.sqlite` original se executado dentro do projeto.
3. Subi a API isolada na porta **18080** com `JWT_SECRET=segredo-teste-relatorio` e `GIN_MODE=release`.
4. Executei as requisições com `curl`, gravando método, URL, status HTTP e corpo da resposta.
5. Encerrei o servidor e liberei a porta 18080.

**Estado do projeto original:** nenhum arquivo de código ou banco foi alterado. No momento da verificação o `git status` estava limpo e `back-end/files/database.sqlite` segue com 24.576 bytes e timestamp original (17:34:47). Após os testes, o único arquivo novo adicionado ao repositório foi **este relatório**. A cópia de testes permanece apenas em `/tmp/opencode/`.

**Ambiente:** Go 1.26.8 (módulo declara Go 1.26.0), Gin 1.9.1, GORM 1.25.3 + driver SQLite, `golang-jwt/jwt/v5` 5.3.1, bcrypt. O diretório `front-end/` contém apenas `.gitkeep` (não há front-end para testar).

---

## 3. Verificações estáticas e testes unitários

```
go build ./...        → exit 0 (sem erros)
go vet ./...          → exit 0 (sem avisos)
go test ./... -v      → exit 0
```

Saída dos testes:

- `file_management_tcc/auth` — `TestGenerateAndValidateToken` ✅ PASS
- `file_management_tcc/auth` — `TestAuthMiddleware` ✅ PASS (401 sem token, 401 token inválido, 200 token válido)
- `file_management_tcc/controllers` — `TestFluxoCompletoArquivo` ✅ PASS (upload → leitura de metadados → download com conteúdo idêntico → delete → arquivo físico removido)
- Demais pacotes: sem arquivos de teste.

---

## 4. Rotas e o que foi verificado

Foram exercitadas **todas as 19 rotas** definidas em `server/routes/router.go`:

**Públicas**
- `POST /api/v1/usuarios/create`
- `POST /api/v1/usuarios/login`

**Protegidas por JWT**
- `POST /api/v1/arquivos/create`, `GET /api/v1/arquivos/read/:id`, `GET /api/v1/arquivos/read_all`, `GET /api/v1/arquivos/read_all/:usuario_id`, `GET /api/v1/arquivos/download/:id`, `PUT /api/v1/arquivos/update/:id`, `DELETE /api/v1/arquivos/delete/:id`
- `GET /api/v1/usuarios/read/:id`, `PUT /api/v1/usuarios/update/:id`, `DELETE /api/v1/usuarios/delete/:id`
- `POST /api/v1/categorias/create`, `GET /api/v1/categorias/read/:id`, `GET /api/v1/categorias/read_all`, `PUT /api/v1/categorias/update/:id`, `DELETE /api/v1/categorias/delete/:id`
- `GET /api/v1/logs/read_all`, `GET /api/v1/logs/read_all/:id`

### 4.1 Autenticação, CORS e rota inexistente

- Sem token: **401** em arquivos, usuários e logs ✅
- Esquema `Basic` no `Authorization`: **401** ✅
- `Bearer token-errado`: **401** ✅
- Token HS256 assinado com o segredo padrão (`tcc-go-jwt-secret`) enviado ao servidor que usava outro segredo: **401** (`signature is invalid`) → confirma que `JWT_SECRET` do ambiente é respeitado ✅
- `OPTIONS /api/v1/arquivos/read_all`: **204** com headers CORS (`Access-Control-Allow-Origin: *`, `Allow-Credentials: true`, `Allow-Headers` incluindo `Authorization`, `Allow-Methods: POST, OPTIONS, GET, PUT, DELETE, PATCH`) ✅
- Rota inexistente: **404** ✅

### 4.2 Usuários

- Cadastro válido: **201**, retorna `id_usuario`, `apelido` e `email` (senha não é devolvida) ✅
- E-mail duplicado: **409** ✅
- Cadastro sem `apelido`: **400** ✅
- Login com senha errada e com usuário inexistente: **401** ✅
- Login correto (usuário de teste e usuário `admin@local` do seed): **200** com token JWT ✅
- `GET read/:id`: **200**; ID inexistente e ID não numérico: **404** ✅
- `PUT update/:id` válido: **200**; e-mail inválido: **400**; sem apelido: **400**; ID inexistente: **404** ✅
- `DELETE delete/9999`: **404**; delete do usuário criado: **200** ✅

### 4.3 Categorias

- `POST create` válidas: **201** (duas categorias criadas); sem `descricao`: **400** ✅
- `GET read/:id`: **200**; ID não numérico: **400**; ID inexistente: **404** ✅
- `GET read_all`: **200** ✅
- `PUT update/:id`: **200**; sem descrição: **400**; inexistente: **404** ✅
- `DELETE delete/:id`: **200**; repetido: **404**; ID não numérico: **400** ✅

### 4.4 Arquivos

Validações de upload (todas **400** como esperado): sem arquivo, `nome=../evil.txt` (path traversal), `caminho=../../fora`, descrição vazia, `categoria_id=abc`, categoria inexistente.

Fluxo principal:
- Upload válido em pasta aninhada (`proj/tcc/relatorio.txt`): **201**, com metadados completos (nome, caminho, tamanho, categoria, usuário do token, datas) ✅
- Nome duplicado no mesmo caminho: **409** ✅
- `GET read/:id`: **200**; ID não numérico: **400**; ID inexistente: **400** (ver observação 6.5) ✅
- `GET read_all` (filtrado pelo usuário do token) e `read_all/:usuario_id`: **200**; ID inválido: **400** ✅
- `GET download/:id`: **200**; `?inline=true`: **200**; ID inexistente: **404**; ID inválido: **400** ✅
- **Integridade confirmada:** o conteúdo baixado é byte a byte idêntico ao arquivo enviado (`cmp` sem diferenças) ✅
- `PUT update/:id`: **200** (descrição, categoria e `data_alteracao` atualizados); sem descrição: **400**; categoria inexistente: **404**; arquivo inexistente: **404** ✅
- `DELETE delete/:id`: **204**; repetido: **404**; IDs inválidos: **400/404** ✅
- **Efeito colateral confirmado:** após o delete, não restou nenhum arquivo físico em `files/storage` ✅

### 4.5 Logs

- `GET logs/read_all`: **200**, contendo registros `CriarCategoria`, `UPLOAD` e `DELETE` ✅
- `GET logs/read_all/:usuario_id`: **200** e filtrado corretamente pelo usuário ✅
- ID inválido: **400** ✅

---

## 5. Testes de segurança / controle de acesso

Criei dois usuários (A e B), cada um com token JWT válido, e usei **somente o token de B** para tentar acessar recursos de A:

| Ação de B sobre dados de A | Status | Resultado |
|---|---|---|
| `GET /usuarios/read/2` | 200 | Conseguiu ler os dados de A |
| `PUT /usuarios/update/2` alterando apelido | 200 | **Conseguiu alterar**: A passou a se chamar `HACKADO-POR-B` |
| `GET /arquivos/read/1` | 200 | Leu metadados do arquivo de A |
| `GET /arquivos/read_all/2` | 200 | Listou os arquivos de A |
| `GET /arquivos/download/1` | 200 | **Baixou o conteúdo do arquivo de A** |
| `PUT /arquivos/update/1` | 200 | Alterou a descrição do arquivo de A |
| `DELETE /categorias/delete/2` | 200 | **Excluiu a categoria de A** |
| `GET /logs/read_all` | 200 | Leu os logs de todos os usuários |

Validações adicionais:
- Cadastro com `email: "email-invalido"`: **201** (aceito).
- Troca do e-mail de B para o e-mail já usado por A: **200** (aceito).

---

## 6. Achados e recomendações

### 6.1 🔴 CRÍTICO — IDOR / falta de autorização por proprietário
O middleware valida apenas se o JWT é válido; as rotas não comparam o `user_id` do token com o recurso acessado. Qualquer usuário autenticado lê, altera e exclui usuários, arquivos e categorias de terceiros, e baixa arquivos privados. Isso foi **confirmado na prática** (seção 5).

**Correção sugerida:** recuperar `user_id` com `c.Get("user_id")` em todos os controllers protegidos e filtrar/validar: `BuscarUsuario`, `AlterarUsuario`, `ExcluirUsuario`, `BuscarArquivo`, `DownloadArquivo`, `AtualizarArquivo`, `DeletarArquivo`, `BuscarTodosLogsPorUsuario`, `BuscarLogs`. Em `read_all/:usuario_id`, só permitir o próprio ID (ou papel de admin). Responder `403`/`404` quando não houver permissão.

### 6.2 🟠 ALTO — `.env.example` não é carregado; segredo JWT tem fallback fixo
O código usa apenas `os.Getenv("JWT_SECRET")` e `os.Getenv("PORT")`; não há dependência de leitura de `.env` (ex.: godotenv). Sem variáveis de ambiente, o segredo cai para `tcc-go-jwt-secret` e a porta para `8080` (o `.env.example` sugere `8081`, mas não é aplicado). Quem usar o `.env.example` achará que configurou o segredo e não terá configurado nada.

**Correção sugerida:** carregar o `.env` na inicialização ou exigir `JWT_SECRET` via ambiente, falhando no boot se estiver ausente em produção.

### 6.3 🟡 MÉDIO — validação de e-mail incompleta
`AdicionarUsuario` valida só `required` (`Usuario.Validate` usa `binding` como tag, sem `email`). E-mail sem formato é aceito. `AlterarUsuario` valida formato, mas não verifica duplicidade — dois usuários podem ficar com o mesmo e-mail, quebrando a premissa usada no login/cadastro.

**Correção sugerida:** usar `binding:"required,email"` no campo `Email` e checar unicidade também no update (com exceção do próprio ID).

### 6.4 🟡 MÉDIO — auditoria incompleta e log com `user_id=0`
`CriarCategoria` chama `utils.GerarLog(..., 0, "CriarCategoria")` com usuário fixo `0`, independentemente de quem chamou. `AtualizarCategoria`, `DeletarCategoria`, `AlterarUsuario` e `ExcluirUsuario` não geram log algum. `AdicionarUsuario` também não registra log.

**Correção sugerida:** sempre obter o usuário do contexto e chamar `GerarLog` em todas as operações de escrita.

### 6.5 🔵 BAIXO — inconsistência de códigos HTTP
`BuscarArquivo` devolve **400** quando o arquivo não existe (com a mensagem crua do GORM), enquanto os demais `read` devolvem **404**. Padronizar para 404 com mensagem amigável.

### 6.6 🔵 BAIXO — CORS com combinação inválida
`Access-Control-Allow-Origin: *` junto com `Access-Control-Allow-Credentials: true` é rejeitado por navegadores quando credenciais são enviadas. Como a autenticação usa `Authorization: Bearer` (não cookies), o `Allow-Credentials` pode ser removido, ou as origens devem ser explícitas.

### 6.7 🔵 BAIXO — campo de senha no modelo serializado
As respostas de arquivo incluem o objeto `Usuario` com o campo `senha` (hoje vazio porque o GORM não faz preload). Se um `Preload("Usuario")` for adicionado, o hash bcrypt vazará. Usar DTO de resposta ou `json:"-"` em `Usuario.Senha`.

### 6.8 ⚪ INFORMATIVO — testes unitários apagam o banco do projeto
`arquivo_controller_test.go` remove a pasta `files` e chama `database.Connect()`, que cria/usa `files/database.sqlite`. Rodar `go test ./...` dentro do repositório destrói o banco de desenvolvimento. Injete um banco SQLite em memória (`file::memory:?cache=shared`) nos testes, sem tocar no caminho de produção. **Por isso todos os testes desta auditoria foram feitos em cópia isolada.**

### 6.9 ⚪ INFORMATIVO — `go.mod`
Todas as dependências estão marcadas como `// indirect`, inclusive as usadas diretamente (Gin, GORM, jwt, bcrypt). `go mod tidy` normaliza os comentários. Não afeta o funcionamento.

### 6.10 ⚪ INFORMATIVO — JWT sem revogação
Tokens expiram em 24h e não há mecanismo de logout/revogação. Comportamento esperado para o escopo, mas digno de registro.

---

## 7. O que foi feito, em ordem cronológica (checklist)

1. ✅ Localizei a API em `Documents/TCC_API_GO` e listei toda a estrutura de arquivos.
2. ✅ Li `main.go`, `server/server.go`, `server/routes/router.go`, `auth/jwt.go`, `auth/middleware.go`, todos os controllers, models, database/migrations, utils, os 3 arquivos de teste e `.env.example`.
3. ✅ Verifiquei `git status` (limpo), versão do Go, módulos e o banco SQLite existente (1 usuário `admin`, 0 categorias, 2 logs).
4. ✅ Copiei o back-end para `/tmp/opencode/tcc_api_test` para preservar o original.
5. ✅ Rodei `go build ./...`, `go vet ./...` e `go test ./... -v` — todos OK.
6. ✅ Subi a API na porta 18080 com segredo JWT de teste.
7. ✅ Testei 7 casos de autenticação/CORS/rota inexistente.
8. ✅ Testei 12 casos de usuário (cadastro, duplicidade, validação, login, leitura, atualização, exclusão).
9. ✅ Testei 12 casos de categoria (CRUD completo + validações + erros).
10. ✅ Testei 6 validações de upload e 17 casos do fluxo de arquivos (upload, duplicidade, leitura, listagem, download, update, delete, integridade do conteúdo e remoção física).
11. ✅ Testei 3 casos de logs (geral, por usuário, ID inválido).
12. ✅ Testei 11 casos de segurança/validação com dois usuários (IDOR confirmado, e-mail inválido aceito, e-mail duplicado aceito).
13. ✅ Comparei o arquivo baixado com o enviado (`cmp`: idênticos) e confirmei que `files/storage` ficou vazio após o delete.
14. ✅ Confirmei que um token assinado com segredo diferente é rejeitado (401).
15. ✅ Encerrei o servidor, liberei a porta 18080 e confirmei que o repositório original permanece limpo e com o banco intacto.
16. ✅ Escrevi este relatório.

---

## 8. Evidências

| Arquivo | Conteúdo |
|---|---|
| `/tmp/opencode/results.txt` | Log completo das 65 requisições de fluxo funcional (status + corpo) |
| `/tmp/opencode/results_seguranca.txt` | Log das 11 requisições de segurança/validação |
| `/tmp/opencode/api.log` | Log do servidor Gin (sem panics/erros internos) |
| `/tmp/opencode/test_api.sh` | Script de requisições do fluxo funcional |
| `/tmp/opencode/test_seguranca.sh` | Script de requisições de segurança |
| `/tmp/opencode/download.bin` | Arquivo baixado pela API (idêntico ao enviado) |
| `/tmp/opencode/tcc_api_test/` | Cópia isolada onde os testes foram executados |

---

## 9. Veredito final

**Funcionamento: OK.** Build, vet, testes unitários e os 76 cenários HTTP executados confirmam que o CRUD de usuários/categorias/arquivos, autenticação JWT, upload/download e logs estão operacionais, com validações de entrada e proteção contra path traversal funcionando.

**Atenção antes de publicar:** corrigir prioritariamente o IDOR (item 6.1) e a configuração do segredo JWT (item 6.2), depois validação/unicidade de e-mail (6.3) e auditoria com `user_id` correto (6.4). Os demais itens são melhorias de consistência e manutenção.
