# F05 — Check-in: spec

## Decisões

- Módulo `src/features/checkin/`; seção "Check-in" acrescentada à página de gestão.
- `checkIn(eventId, code)` devolve uma das cinco situações, avaliadas na ordem de R10, em uma transação que trava o **evento** (`FOR SHARE`, conflita com o `FOR UPDATE` do cancelamento) e depois o **ingresso** (`FOR UPDATE`, serializa dois check-ins do mesmo código). Ordem evento → ingresso, a mesma do cancelamento.
- Código normalizado: sem espaços nas pontas e em maiúsculas.
- Em evento cancelado, a página mostra "Evento cancelado" no lugar do campo; um `POST` de página antiga segue a lista de R10.
- Resultado por flash e redirecionamento: recarregar a página não repete o check-in. Só a mensagem do caso aparece na página.
- Check-in só preenche `checked_in_at`; o status não muda.

## Rota

`POST /organizador/eventos/:id/checkin`, campo `code` → 302 para a página de gestão com a mensagem. Evento alheio → 404.
