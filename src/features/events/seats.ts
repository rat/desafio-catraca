/** Ingresso que ocupa vaga (R05), para o ingresso de alias `t`. */
const TAKES_SEAT = `t.status IN ('pending', 'confirmed')`;

/** Ponto único da contagem de vagas: expressão SQL das ocupadas do evento de alias `e`. */
export const OCCUPIED_SEATS = `(SELECT count(*)::int FROM tickets t WHERE t.event_id = e.id AND ${TAKES_SEAT})`;

export function availableSeats(event: { capacity: number; occupied: number; cancelledAt: Date | null }): number {
  return event.cancelledAt ? 0 : Math.max(0, event.capacity - event.occupied);
}
