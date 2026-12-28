# F03 — contrato

**Ambiente**: `COMPOSE_PROJECT_NAME=aval-f03 CATRACA_PORT=<porta livre> ./scripts/up.sh` (gateway no modo padrão). Estado no banco: `docker compose exec db psql -U catraca`.

| Item | Verificação | Esperado |
|---|---|---|
| I1 | Conta nova pela interface compra evento publicado com final 0001 | 302 imediato (< 1 s); "Meus ingressos" mostra evento, "pendente" e código; em até 5 s, "confirmado" |
| I2 | Comprar com cartão de 15 e 17 dígitos, com letras e vazio | 422; nenhum ingresso criado |
| I3 | Comprar com finais 0002, 0003, 0004 e outro (ex.: 9999), medindo o tempo | recusado 2–5 s; confirmado 30–40 s; recusado 30–40 s; recusado 2–5 s |
| I4 | Lotação 1: comprar com 0004; ver a vitrine como participante; tentar comprar; esperar a recusa | "Ingressos esgotados" na página e 409 na tentativa; após a recusa volta a vender |
| I5 | 30 `POST /eventos/{id}/comprar` simultâneos em evento de lotação 5, em 3 eventos novos | exatamente 5 respostas 302 e 25 respostas 409 em cada; 5 ingressos no banco |
| I6 | Códigos no banco | todos distintos; restrição UNIQUE existe |
| I7 | "Meus ingressos" de outro participante | não mostra os ingressos do primeiro |
| I8 | Comprar com 0003, reiniciar o container `app`, esperar 40 s | ingresso confirmado |
| I9 | Marcar no banco um ingresso pendente como `cancelled` antes da resposta | continua `cancelled` depois dela |
| I10 | `POST .../comprar` em rascunho, evento inexistente, e deslogado | 404, 404 e 302 para `/entrar`; nenhum ingresso |
| I11 | Evento com 2 vagas ocupadas: editar lotação para 1 e depois para 3 | 422 e nada muda; depois aceito, com 1 vaga aberta |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F03-1 | I1, I2 |
| CA-F03-2 | I1, I3, I4 |
| CA-F03-3 | I4, I5 |
| CA-F03-4 | I1, I6, I7 |
| CA-F03-5 | I8, I9 |
| XF-02 | I1, I7 |
| XF-03 | I10 |
| XF-04 | I11 |
