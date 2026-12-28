# F06 — Cancelamento: spec

## Decisões

- Módulo `src/features/cancellation/`; seção "Cancelar evento" acrescentada à página de gestão, só em evento publicado.
- `cancelEvent(eventId, organizerId)`: uma transação que trava o evento (`FOR UPDATE`), exige publicado e não cancelado, grava `cancelled_at` e, em **um único UPDATE**, leva `confirmed → refunded` e `pending → cancelled`. Tudo vale no commit: não há janela com evento cancelado e ingresso confirmado, e o limite de 10 s é atendido com folga.
- **Contra compras simultâneas**: a compra trava a mesma linha. Ou termina antes (e o ingresso entra no UPDATE), ou encontra o evento cancelado e é recusada.
- **Contra o gateway**: `settleTicket` (F03) só altera `pending`. Se liquida antes, o UPDATE do cancelamento reavalia a linha e estorna; se depois, não faz nada.
- A marca de check-in é preservada no estorno, como histórico.
- Edição e publicação de evento cancelado já são recusadas por F02 dentro da transação; a página de gestão não mostra o formulário.

## Rota

`POST /organizador/eventos/:id/cancelar` → 302 para a gestão; rascunho ou já cancelado → 409; alheio → 404.
