import { withTx } from '../../db.ts';
import { lockEvent } from '../events/repo.ts';

export type CancelResult = 'ok' | 'not_found' | 'draft' | 'already_cancelled';

/**
 * Cancela o evento e os ingressos dele de uma vez (R11). Compra concorrente termina antes da trava e
 * entra no UPDATE, ou encontra o evento cancelado. Resposta concorrente do gateway: o UPDATE relê o
 * ingresso depois de esperar por ela, e a que vier depois não altera nada (settleTicket).
 */
export function cancelEvent(id: string, organizerId: string): Promise<CancelResult> {
  return withTx(async (tx) => {
    const event = await lockEvent(tx, id);
    if (!event || event.organizerId !== organizerId) return 'not_found';
    if (event.cancelledAt) return 'already_cancelled';
    if (!event.publishedAt) return 'draft';
    await tx.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [id]);
    await tx.query(
      `UPDATE tickets SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END
       WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
      [id],
    );
    return 'ok';
  });
}
