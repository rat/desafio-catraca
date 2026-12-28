# F04 — contrato

**Ambiente**: `COMPOSE_PROJECT_NAME=aval-f04 CATRACA_PORT=<porta livre> ./scripts/up.sh`; chave de parceiro do AGENTS.md.

| Item | Verificação | Esperado |
|---|---|---|
| I1 | As três rotas sem `X-Api-Key` e com chave errada; `POST` com chave errada e JSON quebrado | 401 `{"error":"unauthorized"}` em todas |
| I2 | Listagem com rascunho, e depois de publicar | rascunho ausente; publicado com exatamente os 5 campos, `priceCents` e `availableSeats` corretos, `id` string e `startsAt` ISO com fuso |
| I3 | Compra com 0001 | 202 com exatamente `ticketId`, `code`, `status: "pending"`; em até 5 s a consulta dá `confirmed` |
| I4 | Compra sem `buyerEmail`, sem `cardNumber`, e-mail malformado, cartão `"123"`, cartão numérico, JSON quebrado, corpo vazio | 422 `{"error":"invalid_request"}` |
| I5 | Compra em evento inexistente e em rascunho; corpo inválido em evento inexistente | 404 `event_not_available`; 422 (o corpo vem antes) |
| I6 | Compra sem vaga; corpo inválido sem vaga | 409 `{"error":"sold_out"}`; 422 |
| I7 | Consulta de ingresso existente e inexistente | 200 com exatamente `ticketId`, `code`, `eventId`, `status`, `checkedIn: false`; 404 `ticket_not_found` |
| I8 | 30 compras simultâneas (comando do passo 15 do brief) em 3 eventos novos de lotação 5 | 5 × 202 e 25 × 409 em cada; `availableSeats` 0 |
| I9 | Lotação 2: uma compra pela vitrine e uma pela API; depois tentar nos dois canais | `availableSeats` 1, depois 0; vitrine mostra "Ingressos esgotados"; API dá 409 |
| I10 | Consultar na API um ingresso comprado na vitrine | 200 com código e status iguais aos de "Meus ingressos" |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F04-1 | I1 |
| CA-F04-2 | I2 |
| CA-F04-3 | I3, I4, I5, I6 |
| CA-F04-4 | I7 |
| CA-F04-5 | I8 |
| XF-05 | I2 |
| XF-06 | I9, I10 |
