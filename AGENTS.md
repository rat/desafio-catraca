# AGENTS.md — Catraca

Venda de ingressos para eventos pequenos. Esta é a porta de entrada dos agentes.

## Comandos (só exigem Docker e Git)

| Comando | Efeito |
|---|---|
| `./scripts/up.sh` | sobe banco e aplicação, aplica migrações e seed, espera ficar saudável |
| `./scripts/down.sh` | derruba tudo; os dados ficam no volume (`--apagar-dados` remove) |
| `./scripts/gates.sh` | tipos e testes em ambiente descartável; precisa passar antes de todo PR |
| `./scripts/fluxo.sh` | com o produto no ar, percorre os passos 2 a 16 do Fluxo do avaliador (cerca de 1 min) |

Endereço: `http://localhost:3000`. Para ambientes paralelos (um por worktree), exporte `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` antes de **todos** os comandos, inclusive `docker compose`. Nunca derrube o projeto de outro agente.

Banco: `docker compose exec db psql -U catraca`. Seed avulsa: `docker compose exec app node src/seed.ts`.

## Credenciais da seed

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `organizador-a-123` |
| Organizador B | `organizador.b@catraca.test` | `organizador-b-123` |
| Participante | `participante@catraca.test` | `participante-123` |

Chave de parceiro (`X-Api-Key`): `catraca-parceiro-dev`.

## Mapa dos artefatos

- `docs/PRD.md`: features, grafo, waves e critérios (`CA-*`, `XF-*`), com as regras R01 a R13.
- `docs/features/Fnn-*/`: `spec.md`, `plano.md`, `contrato.md` e `avaliacoes/` (relatórios).
- `docs/avaliador.md`: instruções de quem avalia.
- `docs/estado.json`: status e relatório mais recente de cada feature. Leia primeiro ao retomar o trabalho.
- `src/features/`: um módulo por feature; `src/http/` e `src/db.ts` são a base; `migrations/` o esquema; `test/` os testes.

## Regras do projeto

- **Leia a spec e o contrato da feature antes de escrever código.** Se a spec estiver errada, corrija a spec no mesmo PR.
- **Uma branch e um PR por feature**, commits pequenos, merge commit (nunca squash: os relatórios citam commits).
- **Quem implementa não avalia.** A avaliação é de um agente de contexto novo, contra o contrato, exercitando o produto no ar.
- **Relatório não se edita.** Nova avaliação gera novo arquivo `avaliacoes/NN-AAAA-MM-DD.md`.
- **Trava do evento**: tudo que muda lotação, estado ou vagas de um evento roda em `withTx` e trava a linha dele com `FOR UPDATE`. Ordem de travas: evento, depois ingresso.
- **Uma definição por conceito**: "à venda", contagem de vagas, compra e liquidação têm um único lugar cada. Reuse; não reescreva a regra em outra feature.
- Evento na área de organizador só se obtém por `findOwnedEvent`.
- Todo HTML passa pelo template `html`, que escapa. Todo SQL usa parâmetros.
- As mensagens do brief são exatas e só aparecem na página quando a situação é aquela.
- Número de cartão nunca vai para banco ou log.
- TypeScript é executado direto pelo Node: só sintaxe apagável e imports com `.ts`.
- `GATEWAY_TIME_SCALE` só muda nos testes; o padrão 1 segue o brief.
