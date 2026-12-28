# F03 — Compra e gateway: spec

## Decisões

- **Modelo**: `tickets(id, event_id, buyer_user_id, buyer_email, code, status, price_cents, checked_in_at, created_at)`. `price_cents` é a cópia do preço na compra. `buyer_user_id` nulo = venda da API. `code` tem restrição UNIQUE; 8 caracteres de alfabeto sem ambíguos.
- **Lotação sob concorrência (R07)**: `purchaseTicket` roda em uma transação que (1) trava a linha do evento com `SELECT ... FOR UPDATE`, (2) conta `pending + confirmed`, (3) insere o ingresso ou devolve `sold_out`. A trava serializa compras do mesmo evento, edições de lotação e cancelamento; eventos diferentes não se bloqueiam. A contagem ocorre em comando posterior à trava, e em READ COMMITTED enxerga tudo que foi confirmado antes dela. Não há contador separado que possa divergir.
- **Gateway assíncrono (R06, R08)**: a mesma transação grava o ingresso e a cobrança em `payment_charges(ticket_id, outcome, respond_at, responded_at)`. O gateway simulado decide resultado e atraso pelo final do cartão. Um worker no processo da aplicação entrega as respostas vencidas a `settleTicket`. Como a cobrança está no banco, reiniciar a aplicação não perde respostas.
- **Liquidação condicional**: `UPDATE tickets SET status=... WHERE id=... AND status='pending'`. Resposta atrasada em ingresso já cancelado não faz nada (R11).
- **Uma cobrança por transação** no worker, com `FOR UPDATE SKIP LOCKED`: sem deadlock com o cancelamento, que trava muitos ingressos.
- **Cartão**: 16 dígitos ASCII, sem espaços. O número nunca é gravado nem registrado em log.
- **Atraso**: 2–4,7 s e 30–39,5 s, com folga para o ciclo do worker (100 ms) dentro dos limites do brief. `GATEWAY_TIME_SCALE` (padrão 1) encurta o atraso só nos testes.

## Rotas

| Rota | Efeito |
|---|---|
| `POST /eventos/:id/comprar` | participante; campo `cardNumber`; 302 para `/meus-ingressos`; cartão inválido 422; esgotado 409 com "Ingressos esgotados"; não disponível 404 |
| `GET /meus-ingressos` | evento, status e código |

## Interface para as outras features

`purchaseTicket(input)` → `{ok:true,ticket}` ou `{ok:false,reason:'not_available'|'sold_out'}`; `findTicket(db,id)`; `lockEvent(tx,id)` (F02) para travar o evento; `isCardNumber`; `OCCUPIED_SEATS` e `availableSeats` em `events/seats.ts`.
