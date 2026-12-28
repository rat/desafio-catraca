# F07 — Painel: spec

## Decisões

- Módulo `src/features/dashboard/`; seção "Painel" no topo da página de gestão.
- Uma única consulta agrega os ingressos do evento com `FILTER`, sem contadores guardados: o painel não pode divergir dos ingressos.
- Confirmados = `confirmed`; Pendentes = `pending`; Check-ins = `confirmed` com `checked_in_at`; Estornados = `refunded`; Receita = soma de `price_cents` dos `confirmed`; Vagas disponíveis = `availableSeats` de F02/F03 (zero em cancelado).
- Marcação estável: `<dt>` com o rótulo e `<dd>` com o valor; receita como `R$ 350,00`.
- Sem distinção de canal: ingressos da API e da vitrine são a mesma tabela.
- Última wave: os testes de integração do percurso completo do brief (`test/fluxo.test.ts`) entram aqui.
