# F03 — plano

1. Migração de `tickets` e `payment_charges`.
2. `seats.ts` passa a contar ingressos; edição rejeita lotação abaixo das ocupadas.
3. `purchaseTicket` com trava do evento.
4. Gateway simulado e worker de liquidação.
5. Compra na vitrine, "Ingressos esgotados" e "Meus ingressos".
6. Testes: tabela de cartões, corrida em várias rodadas, corrida compra × edição, liquidação condicional, reinício.
