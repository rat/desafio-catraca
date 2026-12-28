# PRD — Catraca (MVP)

Venda de ingressos para eventos pequenos. Este documento traduz o brief (regras R01 a R13) em features que se conectam.
IDs: `CA-Fnn-m` = critério de aceite da feature; `XF-nn` = critério cross-feature.

## Problema e objetivo

Na primeira tentativa cada feature funcionava sozinha e o conjunto não: evento cancelado deixava gente entrar, o painel somava estorno e 100 lugares viraram 112 ingressos. O objetivo é um MVP em que as regras valem **quando as features se encontram**.

## Usuários

Visitante (vitrine), participante (compra e vê ingressos), organizador (vem da seed; opera os próprios eventos) e parceiro (API com chave).

## Glossário

- **Vagas ocupadas**: ingressos `pending` + `confirmed`. **Vagas disponíveis**: lotação − ocupadas; zero em evento cancelado.
- **À venda**: evento publicado e não cancelado.
- **Status do ingresso**: `pending` pendente, `confirmed` confirmado, `declined` recusado, `cancelled` cancelado, `refunded` estornado. Check-in não é status.

## Features: provê e consome

| ID | Feature | Provê | Consome |
|---|---|---|---|
| F01 | Contas, acesso e base do projeto | sessão e papel do usuário (`requireRole`), contas da seed, layout HTML, banco e migrações, scripts de subir/derrubar/gates | — |
| F02 | Eventos e vitrine | evento (nome, início, local, lotação, preço, publicado, cancelado), filtro "à venda", evento do dono (`findOwnedEvent`), página de gestão com pontos de extensão, vitrine | F01: sessão e papel de organizador |
| F03 | Compra e gateway | ingresso (código, status, preço pago, marca de check-in), compra atômica (`purchaseTicket`), contagem de vagas, liquidação assíncrona, "Meus ingressos" | F01: sessão do participante; F02: evento à venda, lotação e preço |
| F04 | API de parceiros | três rotas HTTP de contrato fixo, autenticadas por chave | F02: listagem de eventos à venda; F03: compra atômica e consulta de ingresso |
| F05 | Check-in | marca de check-in no ingresso e a mensagem da portaria | F02: página de gestão, dono e estado do evento; F03: ingresso por código e status |
| F06 | Cancelamento de evento | evento cancelado, ingressos estornados/cancelados | F02: página de gestão, dono e estado do evento; F03: ingressos e liquidação condicional |
| F07 | Painel do evento | números do evento na página de gestão | F02: página de gestão e lotação; F03: status e preço pago; F04: vendas da API; F05: marca de check-in; F06: estornos |

A infraestrutura de F01 (banco, layout, scripts) é base transversal de todas; o grafo mostra dependências diretas de produto, e F04 a F07 recebem o acesso de F01 por meio de F02/F03.

## Grafo de dependências

```mermaid
graph LR
  F01 --> F02
  F01 --> F03
  F02 --> F03
  F02 --> F04
  F03 --> F04
  F02 --> F05
  F03 --> F05
  F02 --> F06
  F03 --> F06
  F02 --> F07
  F03 --> F07
  F04 --> F07
  F05 --> F07
  F06 --> F07
```

## Waves

| Wave | Features | Modo |
|---|---|---|
| 1 | F01 | sequencial |
| 2 | F02 | sequencial |
| 3 | F03 | sequencial |
| 4 | F04, F05, F06 | **paralelo**: uma branch e um worktree por feature, integradas por PR |
| 5 | F07 | sequencial; fecha as interações entre todas |

## Critérios de aceite por feature

### F01 — Contas, acesso e base

- **CA-F01-1** (R13): o participante cria conta com nome, e-mail e senha, sai e entra de novo; e-mail repetido, dados inválidos e senha errada são rejeitados.
- **CA-F01-2** (R13): visitante e participante não acessam a área de organizador; organizador acessa. O cadastro nunca cria organizador.
- **CA-F01-3**: a seed cria dois organizadores e um participante e pode rodar de novo sem erro nem duplicação.
- **CA-F01-4**: um comando sobe tudo de um clone limpo com a seed; um comando derruba tudo; subir de novo funciona e as contas continuam válidas.
- **CA-F01-5**: um comando roda os gates (tipos e testes automatizados) e passa.

### F02 — Eventos e vitrine

- **CA-F02-1** (R01): criar e editar exigem nome, início no futuro, local, lotação inteira ≥ 1 e preço > 0; qualquer violação é rejeitada sem gravar.
- **CA-F02-2** (R02): evento nasce rascunho e fica fora da vitrine; publicado, aparece.
- **CA-F02-3** (R04): cada evento tem página de gestão com URL própria, onde é editado e publicado.
- **CA-F02-4** (R13): organizador só lista e opera os próprios eventos; a URL de gestão de outro responde sem nenhum dado do evento, também para participante e visitante.

### F03 — Compra e gateway

- **CA-F03-1** (R06): a compra na vitrine responde na hora, com ingresso pendente que já ocupa vaga; cartão sem 16 dígitos é rejeitado sem criar ingresso.
- **CA-F03-2** (R08): o gateway simulado segue a tabela de cartões (0001/0002/outros em 2–5 s; 0003/0004 em 30–40 s); aprovado confirma, recusado libera a vaga.
- **CA-F03-3** (R05, R07): sem vaga a vitrine exibe "Ingressos esgotados"; ocupadas nunca passam da lotação, nem com compras simultâneas.
- **CA-F03-4** (R09): cada ingresso tem código único; "Meus ingressos" mostra evento, status e código, só dos ingressos do próprio participante.
- **CA-F03-5** (R08): a resposta do gateway sobrevive a reinício da aplicação e só altera ingresso ainda pendente.

### F04 — API de parceiros

- **CA-F04-1**: as três rotas respondem 401 `unauthorized` sem chave ou com chave inválida, antes de qualquer outra verificação.
- **CA-F04-2** (R02, R05): a listagem traz só eventos à venda, com `id`, `name`, `startsAt`, `priceCents` e `availableSeats`.
- **CA-F04-3** (R06, R07): a compra responde 202 com `ticketId`, `code` e `status`; os erros saem na ordem 422 `invalid_request`, 404 `event_not_available`, 409 `sold_out`.
- **CA-F04-4**: a consulta responde `ticketId`, `code`, `eventId`, `status` e `checkedIn`, ou 404 `ticket_not_found`.
- **CA-F04-5** (R07): 30 compras simultâneas em evento novo de lotação 5 dão exatamente 5 respostas 202 e 25 respostas 409, em rodadas repetidas.

### F05 — Check-in

- **CA-F05-1** (R10): a primeira situação verdadeira, na ordem do brief, define a mensagem exata exibida.
- **CA-F05-2** (R10): o mesmo código liberado duas vezes ao mesmo tempo dá uma única "Entrada liberada".
- **CA-F05-3** (R13): só o dono do evento faz check-in nele.

### F06 — Cancelamento

- **CA-F06-1** (R11): o dono cancela evento publicado; rascunho, evento já cancelado e evento de outro não são cancelados.
- **CA-F06-2** (R11): cancelado sai da vitrine, não vende, não é editado nem republicado, mesmo por página aberta antes do cancelamento.
- **CA-F06-3** (R11): em até 10 s, confirmados viram estornados e pendentes viram cancelados.

### F07 — Painel

- **CA-F07-1** (R12): a página de gestão mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados, conforme as definições do brief.
- **CA-F07-2** (R12, R13): o painel só é visível para o dono do evento.

## Critérios cross-feature

Um ou mais por aresta do grafo.

| ID | Aresta | Critério |
|---|---|---|
| XF-01 | F01→F02 | O evento criado na sessão do organizador A (F01) pertence a A: aparece na lista de A e não na de B (R13). |
| XF-02 | F01→F03 | A conta recém-criada em F01 compra na vitrine e o ingresso aparece em "Meus ingressos" dela, e só dela (R06, R09). |
| XF-03 | F02→F03 | Só evento publicado em F02 aceita compra em F03; rascunho é recusado (R02). |
| XF-04 | F02→F03 | A edição em F02 respeita as vagas ocupadas de F03: reduzir abaixo é rejeitado, aumentar é aceito e abre vaga (R03, R05). |
| XF-05 | F02→F04 | Publicar em F02 faz o evento surgir na listagem de F04 com preço e lotação atuais; rascunho não surge (R02, R05). |
| XF-06 | F03→F04 | Vitrine e API disputam as mesmas vagas: compra em um canal reduz a disponibilidade e esgota o outro; ingresso da vitrine é consultável na API (R05, R07). |
| XF-07 | F02→F05 | O check-in fica na página de gestão de F02 e usa o evento dela: código de outro evento é "Ingresso inválido para este evento" (R04, R10). |
| XF-08 | F03→F05 | O código emitido em F03 só libera depois de confirmado; pendente ou recusado dá "Ingresso não confirmado" (R08, R09, R10). |
| XF-09 | F02→F06 | O cancelamento na página de gestão tira o evento da vitrine e bloqueia edição e publicação de F02 (R02, R04, R11). |
| XF-10 | F03→F06 | Resposta do gateway de F03 que chega depois do cancelamento não muda status; compra concorrente ao cancelamento nunca deixa ingresso pendente ou confirmado em evento cancelado (R08, R11). |
| XF-11 | F02→F07 | Editar a lotação em F02 muda as Vagas disponíveis do painel (R03, R05, R12). |
| XF-12 | F03→F07 | A Receita soma o preço pago em cada compra: mudar o preço não altera as anteriores; recusado não soma (R03, R12). |
| XF-13 | F04→F07 | Vendas feitas pela API entram em todos os números do painel, somadas às da vitrine (R12). |
| XF-14 | F05→F07 | O check-in aumenta Check-ins em 1 sem mudar Confirmados nem Receita; repetido não conta (R10, R12). |
| XF-15 | F06→F07 | Após cancelar, o painel mostra Confirmados, Pendentes, Check-ins, Vagas e Receita zerados e os antigos confirmados em Estornados (R05, R11, R12). |

### Interações dentro da wave paralela

F04, F05 e F06 não dependem entre si, mas se encontram nos mesmos ingressos. Verificadas após a integração, no contrato de F07.

| ID | Encontro | Critério |
|---|---|---|
| XF-16 | F05 × F06 | Em evento cancelado por F06, um ingresso que estava confirmado não entra: "Evento cancelado" (R10, R11). |
| XF-17 | F04 × F06 | Evento cancelado por F06 some da listagem e a compra pela API responde 404 `event_not_available`; os ingressos aparecem `refunded`/`cancelled` na consulta (R02, R11). |
| XF-18 | F04 × F05 | Ingresso vendido pela API faz check-in, e a consulta passa a trazer `checkedIn: true` (R10). |

## Rastreabilidade das regras

| Regra | Critérios |
|---|---|
| R01 | CA-F02-1 |
| R02 | CA-F02-2, CA-F04-2, XF-03, XF-05, XF-09, XF-17 |
| R03 | XF-04, XF-11, XF-12 |
| R04 | CA-F02-3, XF-07, XF-09 |
| R05 | CA-F03-3, CA-F04-2, XF-04, XF-05, XF-06, XF-11, XF-15 |
| R06 | CA-F03-1, CA-F04-3, XF-02 |
| R07 | CA-F03-3, CA-F04-3, CA-F04-5, XF-06 |
| R08 | CA-F03-2, CA-F03-5, XF-08, XF-10 |
| R09 | CA-F03-4, XF-02, XF-08 |
| R10 | CA-F05-1, CA-F05-2, XF-07, XF-08, XF-14, XF-16, XF-18 |
| R11 | CA-F06-1, CA-F06-2, CA-F06-3, XF-09, XF-10, XF-15, XF-16, XF-17 |
| R12 | CA-F07-1, CA-F07-2, XF-11, XF-12, XF-13, XF-14, XF-15 |
| R13 | CA-F01-1, CA-F01-2, CA-F02-4, CA-F05-3, CA-F07-2, XF-01 |

## Fora de escopo

- Deploy e ambientes além do local; gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual.
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência pelo participante.
- Atualização em tempo real (recarregar a página basta).
- Recuperação de senha, edição de perfil, exclusão de evento e gestão de chaves de parceiro (a chave é única e vem do ambiente).
- Encerrar vendas quando o evento começa: o brief não define essa regra.
