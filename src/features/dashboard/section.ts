import { pool } from '../../db.ts';
import { html, type Html } from '../../http/html.ts';
import { formatMoney } from '../events/format.ts';
import type { Event } from '../events/repo.ts';
import { availableSeats } from '../events/seats.ts';

type Numbers = { confirmed: number; pending: number; checkedIn: number; refunded: number; revenueCents: number };

/** Painel do evento (R12), calculado dos ingressos a cada leitura: não há contador que possa divergir. */
export async function dashboardSection(event: Event): Promise<Html> {
  const { rows } = await pool.query<Numbers>(
    `SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
            count(*) FILTER (WHERE status = 'pending')::int AS pending,
            count(*) FILTER (WHERE status = 'confirmed' AND checked_in_at IS NOT NULL)::int AS "checkedIn",
            count(*) FILTER (WHERE status = 'refunded')::int AS refunded,
            coalesce(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0)::float8 AS "revenueCents"
     FROM tickets WHERE event_id = $1`,
    [event.id],
  );
  const n = rows[0]!;
  return html`<section><h2>Painel</h2>
<dl>
<dt>Confirmados</dt><dd>${n.confirmed}</dd>
<dt>Pendentes</dt><dd>${n.pending}</dd>
<dt>Check-ins</dt><dd>${n.checkedIn}</dd>
<dt>Vagas disponíveis</dt><dd>${availableSeats(event)}</dd>
<dt>Receita</dt><dd>${formatMoney(n.revenueCents)}</dd>
<dt>Estornados</dt><dd>${n.refunded}</dd>
</dl></section>`;
}
