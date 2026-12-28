import { withTx } from '../../db.ts';
import type { TicketStatus } from '../tickets/repo.ts';

/** Mensagens exatas da portaria (R10). */
export const CHECKIN_MESSAGE = {
  invalid: 'Ingresso inválido para este evento',
  cancelled: 'Evento cancelado',
  not_confirmed: 'Ingresso não confirmado',
  used: 'Ingresso já utilizado',
  ok: 'Entrada liberada',
};
export type CheckinResult = keyof typeof CHECKIN_MESSAGE;

/**
 * Check-in de um código no evento: a primeira situação verdadeira, na ordem de R10, define o resultado.
 * Trava o evento (exclui o cancelamento) e depois o ingresso (serializa check-ins do mesmo código).
 * A leitura é um comando à parte: em READ COMMITTED, só assim ela enxerga o que foi gravado durante a espera.
 */
export function checkIn(eventId: string, typedCode: string): Promise<CheckinResult> {
  const code = typedCode.trim().toUpperCase();
  return withTx(async (tx) => {
    await tx.query('SELECT 1 FROM events WHERE id = $1 FOR SHARE', [eventId]);
    await tx.query('SELECT 1 FROM tickets WHERE code = $1 AND event_id = $2 FOR UPDATE', [code, eventId]);
    const { rows } = await tx.query<{ id: string; status: TicketStatus; checkedInAt: Date | null; cancelledAt: Date | null }>(
      `SELECT t.id, t.status, t.checked_in_at AS "checkedInAt", e.cancelled_at AS "cancelledAt"
       FROM tickets t JOIN events e ON e.id = t.event_id WHERE t.code = $1 AND t.event_id = $2`,
      [code, eventId],
    );
    const ticket = rows[0];
    if (!ticket) return 'invalid';
    if (ticket.cancelledAt) return 'cancelled';
    if (ticket.status !== 'confirmed') return 'not_confirmed';
    if (ticket.checkedInAt) return 'used';
    await tx.query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [ticket.id]);
    return 'ok';
  });
}
