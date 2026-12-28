# F01 — Contas, acesso e base: spec

## Decisões

- **Stack**: Node 24 + TypeScript executado direto (type stripping, sem build), Fastify, HTML renderizado no servidor, PostgreSQL 17. Tudo em containers; a máquina só precisa de Docker e Git.
- **HTML**: template literal `html` que escapa toda interpolação (`src/http/html.ts`). Sem JavaScript no navegador.
- **Banco**: `pg` com pool; migrações SQL em `migrations/`, aplicadas em ordem na subida, sob advisory lock.
- **Senha**: scrypt com sal por usuário. E-mail guardado em minúsculas, único.
- **Sessão**: token aleatório em cookie `httpOnly`, `SameSite=Lax`; o banco guarda só o hash. A sessão também guarda mensagens flash de uso único, uma por página de destino, para que o aviso de um evento não apareça na aba de outro (achado das avaliações de F05 e F06, corrigido em F07).
- **Papéis**: `participant` e `organizer`. `requireRole` responde: visitante → 302 para `/entrar`; papel errado → 403 sem dados.
- **Seed**: roda em toda subida, `INSERT ... ON CONFLICT DO UPDATE` das três contas.
- **Portas**: só o produto é publicado (`CATRACA_PORT`, padrão 3000); o banco não abre porta na máquina. `COMPOSE_PROJECT_NAME` isola ambientes de worktrees paralelos.

## Rotas

| Rota | Efeito |
|---|---|
| `GET/POST /cadastro` | cria participante e já entra; erro → 422 |
| `GET/POST /entrar` | entra; erro → 401 |
| `POST /sair` | encerra a sessão |
| `GET /organizador` | área do organizador |
| `GET /saude` | verificação de saúde |

## Interface para as outras features

`requireRole(role)` (preHandler), `req.user`, `setFlash`/`takeFlash`, `page()`, `html`, `withTx`, `query`, `buildApp`; helpers de teste em `test/helpers.ts`.
