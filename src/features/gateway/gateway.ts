import { config } from '../../config.ts';
import { withTx, type Db } from '../../db.ts';
import { cardBehavior, type Outcome } from './cards.ts';

/** Envia a cobrança ao gateway simulado, na mesma transação da compra. O cartão não é guardado. */
export async function submitCharge(tx: Db, ticketId: string, cardNumber: string): Promise<void> {
  const { outcome, minMs, maxMs } = cardBehavior(cardNumber);
  const delayMs = (minMs + Math.random() * (maxMs - minMs)) * config.gatewayTimeScale;
  await tx.query(
    `INSERT INTO payment_charges (ticket_id, outcome, respond_at)
     VALUES ($1, $2, clock_timestamp() + make_interval(secs => $3))`,
    [ticketId, outcome, delayMs / 1000],
  );
}

/** Aplica a resposta do gateway (R08). Só ingresso pendente muda: resposta atrasada não tem efeito (R11). */
export async function settleTicket(db: Db, ticketId: string, outcome: Outcome): Promise<void> {
  await db.query(`UPDATE tickets SET status = $2 WHERE id = $1 AND status = 'pending'`, [ticketId, outcome]);
}

/**
 * Entrega uma resposta vencida; `false` se não há nenhuma. Uma por transação: travar vários ingressos
 * de uma vez poderia formar deadlock com o cancelamento do evento.
 */
export function deliverNext(): Promise<boolean> {
  return withTx(async (tx) => {
    const { rows } = await tx.query<{ ticket_id: string; outcome: Outcome }>(
      `SELECT ticket_id, outcome FROM payment_charges
       WHERE responded_at IS NULL AND respond_at <= now()
       ORDER BY respond_at LIMIT 1 FOR UPDATE SKIP LOCKED`,
    );
    const charge = rows[0];
    if (!charge) return false;
    await settleTicket(tx, charge.ticket_id, charge.outcome);
    await tx.query('UPDATE payment_charges SET responded_at = now() WHERE ticket_id = $1', [charge.ticket_id]);
    return true;
  });
}

const POLL_MS = 100;

/** Inicia as entregas e devolve a função que as encerra. */
export function startGateway(): () => Promise<void> {
  let running = true;
  const loop = (async () => {
    while (running) {
      const delivered = await deliverNext().catch((err: Error) => {
        console.error('entrega do gateway falhou, nova tentativa em seguida:', err.message);
        return false;
      });
      if (!delivered) await new Promise((r) => setTimeout(r, POLL_MS));
    }
  })();
  return () => {
    running = false;
    return loop;
  };
}
