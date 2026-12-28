# Catraca

Venda de ingressos para eventos pequenos: vitrine, compra com pagamento assíncrono, check-in, cancelamento, painel e API de parceiros. MVP construído por agentes a partir de um brief.

## Como rodar

**Pré-requisitos**: Linux ou macOS, Docker com Compose v2 e Git. Nenhum outro runtime é usado na máquina.

| Comando | Efeito |
|---|---|
| `./scripts/up.sh` | sobe tudo, com migrações e seed, e espera ficar pronto |
| `./scripts/down.sh` | derruba tudo; os dados ficam guardados (`--apagar-dados` remove) |
| `./scripts/gates.sh` | roda tipos e testes em ambiente descartável |
| `./scripts/fluxo.sh` | opcional: com o produto no ar, percorre os passos 2 a 16 do Fluxo do avaliador (cerca de 1 min) |

Se a porta 3000 estiver ocupada: `CATRACA_PORT=3100 ./scripts/up.sh`.

## Endereços

- Produto (`$WEB`): <http://localhost:3000>. Área do organizador: <http://localhost:3000/organizador>
- API de parceiros (`$API`): `http://localhost:3000` (as rotas começam em `/api/partner`)

## Credenciais

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `organizador-a-123` |
| Organizador B | `organizador.b@catraca.test` | `organizador-b-123` |
| Participante | `participante@catraca.test` | `participante-123` |

Chave de parceiro (`$KEY`, cabeçalho `X-Api-Key`): `catraca-parceiro-dev`

```bash
export WEB=http://localhost:3000 API=http://localhost:3000 KEY=catraca-parceiro-dev
curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events"
```

## Mapa dos artefatos

- [AGENTS.md](AGENTS.md): porta de entrada dos agentes ([CLAUDE.md](CLAUDE.md) aponta para ele)
- [docs/PRD.md](docs/PRD.md): features, grafo, waves e critérios
- [docs/estado.json](docs/estado.json): estado do projeto
- [docs/avaliador.md](docs/avaliador.md): instruções dadas a cada avaliador

| Feature | Wave | Spec, plano e contrato | Relatórios | PR |
|---|---|---|---|---|
| F01 Contas e base | 1 | [F01-contas](docs/features/F01-contas) | [avaliacoes](docs/features/F01-contas/avaliacoes) | [#1](https://github.com/rat/desafio-catraca/pull/1) |
| F02 Eventos e vitrine | 2 | [F02-eventos](docs/features/F02-eventos) | [avaliacoes](docs/features/F02-eventos/avaliacoes) | [#2](https://github.com/rat/desafio-catraca/pull/2) |
| F03 Compra e gateway | 3 | [F03-compra](docs/features/F03-compra) | [avaliacoes](docs/features/F03-compra/avaliacoes) | [#3](https://github.com/rat/desafio-catraca/pull/3) |
| **F04 API de parceiros** | **4, paralela** | [F04-api-parceiros](docs/features/F04-api-parceiros) | [avaliacoes](docs/features/F04-api-parceiros/avaliacoes) | [#5](https://github.com/rat/desafio-catraca/pull/5) |
| **F05 Check-in** | **4, paralela** | [F05-checkin](docs/features/F05-checkin) | [avaliacoes](docs/features/F05-checkin/avaliacoes) | [#4](https://github.com/rat/desafio-catraca/pull/4) |
| **F06 Cancelamento** | **4, paralela** | [F06-cancelamento](docs/features/F06-cancelamento) | [avaliacoes](docs/features/F06-cancelamento/avaliacoes) | [#6](https://github.com/rat/desafio-catraca/pull/6) |
| F07 Painel | 5 | [F07-painel](docs/features/F07-painel) | [avaliacoes](docs/features/F07-painel/avaliacoes) | [#7](https://github.com/rat/desafio-catraca/pull/7) |

**Wave paralela**: PRs [#4](https://github.com/rat/desafio-catraca/pull/4), [#5](https://github.com/rat/desafio-catraca/pull/5) e [#6](https://github.com/rat/desafio-catraca/pull/6), implementados ao mesmo tempo por três agentes, um por worktree.

## Decisões

**Stack.** Node 24 com TypeScript executado direto, Fastify, HTML renderizado no servidor e PostgreSQL 17, tudo em containers. Um só serviço e um só banco bastam para o MVP, sem etapa de build nem JavaScript no navegador. O banco relacional oferece as travas e transações de que as regras dependem.

**R07 sob concorrência.** A compra roda em uma transação que primeiro trava a linha do evento (`SELECT ... FOR UPDATE`), depois conta os ingressos pendentes e confirmados e só então grava o novo ou responde esgotado. Vitrine e API usam a mesma função, `purchaseTicket`. Edição de lotação, publicação e cancelamento usam a mesma trava, então também não correm contra a compra. As vagas são sempre contadas dos ingressos: não há contador que possa divergir. A contagem é um comando separado da trava, porque no nível READ COMMITTED um comando único contaria com a foto anterior à espera. A prova está em rajadas de 30 compras em várias rodadas nos testes, nos relatórios de F03 e F04 (inclusive com vitrine e API juntas) e em `fluxo.sh`.

**Gateway assíncrono.** A compra grava, na mesma transação, o ingresso pendente e a cobrança, com o resultado e a hora da resposta definidos pelo final do cartão, e responde na hora. Um worker na aplicação entrega as respostas vencidas. Como a cobrança fica no banco, reiniciar a aplicação não perde respostas. A entrega só altera ingresso ainda pendente, por isso uma resposta posterior ao cancelamento não muda nada. O número do cartão não é gravado.

**Avaliação isolada.** Cada avaliação foi feita por um subagente novo do Claude Code, de contexto vazio, em um clone próprio e com ambiente próprio (projeto Compose e porta). Ele recebeu só as instruções de `docs/avaliador.md` e o contrato, sem o histórico da implementação, e exercitou o produto no ar com o gateway em tempo real. Os achados voltaram para correção: a primeira avaliação de F04 gerou a correção do erro para IDs longos e uma segunda avaliação; um aviso que podia aparecer na aba de outro evento, visto em F05 e F06, foi corrigido em F07.

**Integração.** O teste `test/docs.test.ts` faz parte dos gates e confere a rastreabilidade: regras no PRD, um critério por aresta do grafo, contratos cobrindo todos os critérios e estado apontando para o relatório mais recente. Os PRs usam merge commit para que os commits citados nos relatórios continuem na `main`.
