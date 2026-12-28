# F07 — contrato

**Ambiente**: `COMPOSE_PROJECT_NAME=aval-f07 CATRACA_PORT=<porta livre> ./scripts/up.sh`, com F01 a F06 integradas.

| Item | Verificação | Esperado |
|---|---|---|
| I1 | Painel de evento novo (lotação 2, R$ 100,00) | Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 2, Receita R$ 0,00, Estornados 0 |
| I2 | Uma compra na vitrine (0001) e uma na API (0004); ler o painel antes e depois das respostas | Pendentes conta as duas; depois Confirmados 1, Pendentes 0, Vagas 1, Receita R$ 100,00 |
| I3 | Mais uma compra pela API; mudar preço para 150,00 e lotação para 3; outra compra pela API | Confirmados 3, Vagas 0, Receita R$ 350,00; logo após a edição, Vagas 1 e Receita R$ 200,00 |
| I4 | Check-in de um ingresso duas vezes | Check-ins 1; Confirmados e Receita iguais |
| I5 | Painel como B, participante e deslogado | 404, 403 e 302, sem números |
| I6 | Evento novo com um confirmado e um pendente (0003) da API; cancelar | Confirmados 0, Pendentes 0, Check-ins 0, Vagas 0, Receita R$ 0,00, Estornados 1; igual após 45 s da compra |
| I7 | Check-in do ingresso estornado de I6 | página mostra "Evento cancelado"; `POST` direto não libera |
| I8 | API após I6: listagem, compra e consulta dos dois ingressos | ausente; 404 `event_not_available`; `refunded` e `cancelled` |
| I9 | Ingresso vendido pela API: check-in e consulta | "Entrada liberada"; `checkedIn: true` |
| I10 | Evento com ingresso já em check-in, cancelado | Check-ins 0 e Estornados 1 |
| I11 | Mesma sessão de A: check-in liberado no evento X e, antes de abrir X, abrir a gestão do evento Y | Y não mostra "Entrada liberada"; X mostra |
| I12 | `./scripts/fluxo.sh` | termina com "FLUXO APROVADO" e saída 0 |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F07-1 | I1, I2, I3, I12 |
| CA-F07-2 | I5 |
| XF-11 | I3 |
| XF-12 | I2, I3 |
| XF-13 | I2, I3 |
| XF-14 | I4, I11 |
| XF-15 | I6, I10 |
| XF-16 | I7 |
| XF-17 | I8 |
| XF-18 | I9 |
