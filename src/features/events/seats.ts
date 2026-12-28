/**
 * Ponto único da contagem de vagas (R05).
 * Expressão SQL das vagas ocupadas do evento de alias `e`. Ainda não há ingressos: F03 preenche.
 */
export const OCCUPIED_SEATS = '0';

export function availableSeats(event: { capacity: number; occupied: number; cancelledAt: Date | null }): number {
  return event.cancelledAt ? 0 : Math.max(0, event.capacity - event.occupied);
}
