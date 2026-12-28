export function isCardNumber(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{16}$/.test(value);
}

export type Outcome = 'confirmed' | 'declined';
type Behavior = { outcome: Outcome; minMs: number; maxMs: number };

// Os máximos ficam abaixo dos limites do brief (5 s e 40 s) para absorver o ciclo de entrega.
const FAST = { minMs: 2_000, maxMs: 4_700 };
const SLOW = { minMs: 30_000, maxMs: 39_500 };

const BY_ENDING: Record<string, Behavior> = {
  '0001': { outcome: 'confirmed', ...FAST },
  '0002': { outcome: 'declined', ...FAST },
  '0003': { outcome: 'confirmed', ...SLOW },
  '0004': { outcome: 'declined', ...SLOW },
};

export function cardBehavior(cardNumber: string): Behavior {
  return BY_ENDING[cardNumber.slice(-4)] ?? { outcome: 'declined', ...FAST };
}
