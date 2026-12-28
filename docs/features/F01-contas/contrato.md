# F01 — contrato

**Ambiente**: Docker e Git. Rodar da raiz do repositório: `COMPOSE_PROJECT_NAME=aval-f01 CATRACA_PORT=<porta livre> ./scripts/up.sh`. Credenciais no README ou no AGENTS.md.

| Item | Verificação | Esperado |
|---|---|---|
| I1 | `POST /cadastro` (`name`, `email`, `password`) com e-mail novo; depois `POST /sair` e `POST /entrar` | 302 e cabeçalho com o nome; após sair, `/` mostra "Entrar"; entra de novo |
| I2 | Cadastro com e-mail já usado (inclusive com outra caixa), nome vazio, e-mail malformado, senha curta | 422 com mensagem, sem conta nova |
| I3 | `POST /entrar` com senha errada | 401, sem sessão |
| I4 | `GET /organizador` sem login, como participante e como organizador A | 302 para `/entrar`; 403; 200 |
| I5 | Cadastro enviando também `role=organizer` | conta criada como participante: `/organizador` responde 403 |
| I6 | Rodar a seed de novo (`docker compose exec app node src/seed.ts`) e contar usuários no banco | sai com 0; contagem inalterada; 2 organizadores e 1 participante da seed |
| I7 | Em um clone limpo, `./scripts/up.sh` | sai com 0 e `/saude` responde 200, sem outro passo |
| I8 | `./scripts/down.sh`, conferir porta e `docker ps`, `./scripts/up.sh` de novo | porta não responde, nenhum container do projeto; sobe sem erro e as contas da seed entram |
| I9 | `./scripts/gates.sh` | sai com 0, mostra testes executados e não deixa container |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F01-1 | I1, I2, I3 |
| CA-F01-2 | I4, I5 |
| CA-F01-3 | I6 |
| CA-F01-4 | I7, I8 |
| CA-F01-5 | I9 |
