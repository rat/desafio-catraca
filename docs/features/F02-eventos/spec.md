# F02 — Eventos e vitrine: spec

## Decisões

- **Modelo**: `events(id, organizer_id, name, starts_at, venue, capacity, price_cents, published_at, cancelled_at)`. Estado derivado: cancelado se `cancelled_at`; senão publicado se `published_at`; senão rascunho. Restrições no banco: lotação ≥ 1, preço > 0, cancelado exige publicado.
- **À venda**: uma única definição, `ON_SALE` (`published_at IS NOT NULL AND cancelled_at IS NULL`), usada por vitrine, compra e API.
- **Fuso**: formulários em America/Sao_Paulo (UTC−3 fixo); ISO com `-03:00` para fora.
- **Preço**: digitado em reais (`100`, `100,00`, `100.00`, `1.234,56`), guardado em centavos inteiros.
- **Dono**: `findOwnedEvent(db, id, organizerId)` é o único caminho até um evento na área de organizador. Evento alheio e inexistente dão o mesmo 404 genérico.
- **Concorrência**: edição e publicação travam a linha do evento (`FOR UPDATE`) e verificam o estado dentro da transação. Toda operação que mexe em lotação ou estado usa essa mesma trava.
- **Vagas**: `src/features/events/seats.ts` é o ponto único de contagem. Em F02 não há ingressos, então as ocupadas são zero; F03 preenche.
- **Extensão da página de gestão**: `managementSections` é uma lista de funções que devolvem HTML; F05, F06 e F07 acrescentam as suas.

## Rotas

| Rota | Efeito |
|---|---|
| `GET /` | vitrine |
| `GET /eventos/:id` | página pública do evento à venda; senão 404 |
| `GET /organizador` | lista dos próprios eventos |
| `GET /organizador/eventos/novo`, `POST /organizador/eventos` | cria rascunho; inválido → 422 |
| `GET /organizador/eventos/:id` | página de gestão |
| `POST /organizador/eventos/:id` | edita; inválido → 422; cancelado → 409 |
| `POST /organizador/eventos/:id/publicar` | publica; cancelado → 409 |

Campos: `name`, `startsAt` (`AAAA-MM-DDTHH:MM`), `venue`, `capacity`, `price`.
