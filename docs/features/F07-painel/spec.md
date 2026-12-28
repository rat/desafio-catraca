# F07 — Painel: spec

## Decisões

- Módulo `src/features/dashboard/`; seção "Painel" no topo da página de gestão.
- Uma única consulta agrega os ingressos do evento com `FILTER`, sem contadores guardados: o painel não pode divergir dos ingressos.
- Confirmados = `confirmed`; Pendentes = `pending`; Check-ins = `confirmed` com `checked_in_at`; Estornados = `refunded`; Receita = soma de `price_cents` dos `confirmed`; Vagas disponíveis = `availableSeats` de F02/F03 (zero em cancelado).
- Marcação estável: `<dt>` com o rótulo e `<dd>` com o valor; receita como `R$ 350,00`.
- Sem distinção de canal: ingressos da API e da vitrine são a mesma tabela.
- Última wave: entra aqui o Fluxo do avaliador executável (`scripts/fluxo.sh`), que percorre os passos 2 a 16 do brief por HTTP, no produto no ar e com o gateway em tempo real.
- Aviso por página: `setFlash`/`takeFlash` passam a guardar a mensagem por endereço. O defeito, achado nas avaliações de F05 e F06, mostrava "Entrada liberada" na aba de outro evento.
