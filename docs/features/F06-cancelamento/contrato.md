# F06 — contrato

**Ambiente**: `COMPOSE_PROJECT_NAME=aval-f06 CATRACA_PORT=<porta livre> ./scripts/up.sh`. Status no banco: `docker compose exec db psql -U catraca`.

| Item | Verificação | Esperado |
|---|---|---|
| I1 | Dono cancela evento publicado pela página de gestão | 302; a página mostra o evento como cancelado, sem formulário de edição nem botões de publicar ou cancelar |
| I2 | Cancelar rascunho e cancelar de novo o já cancelado | 409; estado inalterado |
| I3 | Cancelar evento de A como B, participante e deslogado | 404, 403 e 302; evento segue à venda |
| I4 | Vitrine e `GET /eventos/{id}` após cancelar | ausente e 404 |
| I5 | `POST` direto de edição e de publicação após cancelar (página antiga) | 409; nada muda no banco |
| I6 | `POST /eventos/{id}/comprar` após cancelar | 404; nenhum ingresso novo |
| I7 | Um ingresso confirmado (0001) e um pendente (0003); cancelar antes da resposta | em até 10 s: "estornado" e "cancelado" em "Meus ingressos" |
| I8 | Esperar 45 s da compra com 0003 de I7 | continua "cancelado"; o confirmado continua "estornado" |
| I9 | Evento com lotação 50: 30 compras simultâneas com cancelamento no meio, 3 rodadas | nenhum ingresso `pending` ou `confirmed` no evento logo depois e após 6 s |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F06-1 | I1, I2, I3 |
| CA-F06-2 | I4, I5, I6 |
| CA-F06-3 | I7 |
| XF-09 | I1, I4, I5 |
| XF-10 | I8, I9 |
