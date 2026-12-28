# F02 — contrato

**Ambiente**: `COMPOSE_PROJECT_NAME=aval-f02 CATRACA_PORT=<porta livre> ./scripts/up.sh`; organizadores A e B e participante da seed.

| Item | Verificação | Esperado |
|---|---|---|
| I1 | Como A, criar evento (lotação 2, preço 100,00, mês seguinte) | 302 para `/organizador/eventos/{id}`; página mostra "Rascunho" |
| I2 | Criar com data de ontem, lotação 0, 1.5 e vazia, preço 0 e negativo, nome vazio, local vazio | 422 em cada caso; a lista de A não ganha evento |
| I3 | Editar com cada valor inválido de I2 | 422; os dados gravados não mudam |
| I4 | Vitrine deslogado antes e depois de publicar; `GET /eventos/{id}` do rascunho | ausente e 404; depois presente e 200 |
| I5 | Editar nome, local, data, lotação e preço pela página de gestão | página e vitrine mostram os novos valores |
| I6 | Como B: lista, `GET` da gestão do evento de A, `POST` de edição e de publicação | lista sem o evento; 404 sem nome, local ou números; nada muda |
| I7 | `GET` da gestão do evento de A como participante e deslogado | 403 e 302, sem dados do evento |
| I8 | Criar evento com nome `<script>x</script>` e publicar | nome aparece escapado na vitrine e na gestão |

## Mapeamento

| Critério | Itens |
|---|---|
| CA-F02-1 | I1, I2, I3 |
| CA-F02-2 | I1, I4 |
| CA-F02-3 | I1, I5 |
| CA-F02-4 | I6, I7 |
| XF-01 | I1, I6 |
