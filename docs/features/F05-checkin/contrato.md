# F05 — contrato

**Ambiente**: `COMPOSE_PROJECT_NAME=aval-f05 CATRACA_PORT=<porta livre> ./scripts/up.sh`. O cancelamento (F06) é de outra branch: para I6, simular com `UPDATE events SET cancelled_at = now()` via `docker compose exec db psql -U catraca`.

| Item | Verificação | Esperado |
|---|---|---|
| I1 | Código confirmado, comprado na vitrine, no check-in da página de gestão | "Entrada liberada" |
| I2 | O mesmo código de novo | "Ingresso já utilizado" |
| I3 | Código pendente (final 0003) e recusado (final 0002) | "Ingresso não confirmado" |
| I4 | `ZZZZZZZZ`, vazio, e código confirmado de outro evento do mesmo organizador | "Ingresso inválido para este evento" |
| I5 | 10 `POST` simultâneos do mesmo código confirmado, de sessões distintas do dono | `checked_in_at` gravado uma vez; exatamente uma "Entrada liberada" e nove "Ingresso já utilizado" |
| I6 | Evento cancelado: ver a página; `POST` com código do evento e com código inexistente | "Evento cancelado" no lugar do campo; "Evento cancelado"; "Ingresso inválido para este evento" |
| I7 | `POST` de check-in por B, por participante e deslogado no evento de A | 404, 403 e 302; ingresso sem check-in |
| I8 | Recarregar a página depois de um check-in | a mensagem some e nada é repetido |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F05-1 | I1, I2, I3, I4, I6, I8 |
| CA-F05-2 | I5 |
| CA-F05-3 | I7 |
| XF-07 | I1, I4 |
| XF-08 | I1, I3 |
