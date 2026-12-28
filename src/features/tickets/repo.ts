import { randomInt } from 'node:crypto';
import { isId, newId, pool, withTx, type Db } from '../../db.ts';
import { isOnSale, lockEvent } from '../events/repo.ts';
import { availableSeats } from '../events/seats.ts';
import { submitCharge } from '../gateway/gateway.ts';

export type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';

export const STATUS_LABEL: Record<TicketStatus, string> = {
  pending: 'pendente',
  confirmed: 'confirmado',
  declined: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
};

export type Ticket = {
  id: string;
  eventId: string;
  code: string;
  status: TicketStatus;
  priceCents: number;
  checkedInAt: Date | null;
};

const COLUMNS = `t.id, t.event_id AS "eventId", t.code, t.status, t.price_cents AS "priceCents",
  t.checked_in_at AS "checkedInAt"`;

// Sem caracteres que se confundem na portaria (0/O, 1/I/L, 2/Z, U/V).
const ALPHABET = '3456789ABCDEFGHJKMNPQRSTVWXY';
const newCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export type PurchaseInput = { eventId: string; buyerUserId: string | null; buyerEmail: string; cardNumber: string };
export type PurchaseResult = { ok: true; ticket: Ticket } | { ok: false; reason: 'not_available' | 'sold_out' };

/**
 * Compra de um ingresso, por qualquer canal (R06, R07). A trava do evento serializa compras, edições e
 * cancelamento dele: entre contar as vagas e gravar o ingresso, ninguém mais mexe nelas.
 */
export function purchaseTicket(input: PurchaseInput): Promise<PurchaseResult> {
  return withTx(async (tx) => {
    const event = await lockEvent(tx, input.eventId);
    if (!event || !isOnSale(event)) return { ok: false, reason: 'not_available' };
    if (availableSeats(event) < 1) return { ok: false, reason: 'sold_out' };

    let ticket: Ticket | undefined;
    while (!ticket) {
      // Código repetido não insere nada e tenta outro.
      const { rows } = await tx.query<Ticket>(
        `INSERT INTO tickets AS t (id, event_id, buyer_user_id, buyer_email, code, price_cents)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (code) DO NOTHING RETURNING ${COLUMNS}`,
        [newId('tkt'), event.id, input.buyerUserId, input.buyerEmail, newCode(), event.priceCents],
      );
      ticket = rows[0];
    }
    await submitCharge(tx, ticket.id, input.cardNumber);
    return { ok: true, ticket };
  });
}

export async function findTicket(db: Db, id: string): Promise<Ticket | null> {
  if (!isId(id)) return null;
  return (await db.query<Ticket>(`SELECT ${COLUMNS} FROM tickets t WHERE t.id = $1`, [id])).rows[0] ?? null;
}

export async function listBoughtBy(userId: string): Promise<(Ticket & { eventName: string; startsAt: Date })[]> {
  const { rows } = await pool.query<Ticket & { eventName: string; startsAt: Date }>(
    `SELECT ${COLUMNS}, e.name AS "eventName", e.starts_at AS "startsAt"
     FROM tickets t JOIN events e ON e.id = t.event_id
     WHERE t.buyer_user_id = $1 ORDER BY t.created_at DESC`,
    [userId],
  );
  return rows;
}
