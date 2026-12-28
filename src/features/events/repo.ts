import { isId, newId, pool, withTx, type Db } from '../../db.ts';
import { parseInputDate, parsePrice } from './format.ts';
import { OCCUPIED_SEATS } from './seats.ts';

export type Event = {
  id: string;
  organizerId: string;
  name: string;
  startsAt: Date;
  venue: string;
  capacity: number;
  priceCents: number;
  publishedAt: Date | null;
  cancelledAt: Date | null;
  occupied: number;
};

export type EventData = Pick<Event, 'name' | 'startsAt' | 'venue' | 'capacity' | 'priceCents'>;
export type EventForm = { name: string; startsAt: string; venue: string; capacity: string; price: string };

/** À venda (R02): a única definição, para o evento de alias `e`. */
export const ON_SALE = '(e.published_at IS NOT NULL AND e.cancelled_at IS NULL)';

const SELECT = `SELECT e.id, e.organizer_id AS "organizerId", e.name, e.starts_at AS "startsAt", e.venue, e.capacity,
  e.price_cents AS "priceCents", e.published_at AS "publishedAt", e.cancelled_at AS "cancelledAt",
  ${OCCUPIED_SEATS} AS occupied FROM events e`;

export function isOnSale(event: Event): boolean {
  return event.publishedAt !== null && event.cancelledAt === null;
}

const MAX_CAPACITY = 1_000_000;
const MAX_PRICE_CENTS = 100_000_000;

/** Valida o formulário (R01). */
export function parseEventForm(form: EventForm): { data: EventData } | { errors: string[] } {
  const errors: string[] = [];
  const name = form.name.trim();
  const venue = form.venue.trim();
  const startsAt = parseInputDate(form.startsAt);
  const capacity = /^\d{1,9}$/.test(form.capacity.trim()) ? Number(form.capacity) : 0;
  const priceCents = parsePrice(form.price) ?? 0;

  if (!name || name.length > 200) errors.push('Informe o nome (até 200 caracteres).');
  if (!venue || venue.length > 200) errors.push('Informe o local (até 200 caracteres).');
  if (!startsAt) errors.push('Informe uma data de início válida.');
  else if (startsAt.getTime() <= Date.now()) errors.push('A data de início precisa estar no futuro.');
  if (capacity < 1 || capacity > MAX_CAPACITY) errors.push('A lotação precisa ser um número inteiro de 1 a 1.000.000.');
  if (priceCents < 1 || priceCents > MAX_PRICE_CENTS) errors.push('O preço precisa ser maior que zero e até R$ 1.000.000,00.');
  return errors.length || !startsAt ? { errors } : { data: { name, venue, startsAt, capacity, priceCents } };
}

export async function createEvent(organizerId: string, d: EventData): Promise<string> {
  const id = newId('evt');
  await pool.query(
    `INSERT INTO events (id, organizer_id, name, starts_at, venue, capacity, price_cents)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, organizerId, d.name, d.startsAt, d.venue, d.capacity, d.priceCents],
  );
  return id;
}

export async function listOnSale(): Promise<Event[]> {
  return (await pool.query<Event>(`${SELECT} WHERE ${ON_SALE} ORDER BY e.starts_at, e.id`)).rows;
}

export async function listOwned(organizerId: string): Promise<Event[]> {
  return (await pool.query<Event>(`${SELECT} WHERE e.organizer_id = $1 ORDER BY e.created_at DESC`, [organizerId])).rows;
}

export async function findOnSaleEvent(id: string): Promise<Event | null> {
  if (!isId(id)) return null;
  return (await pool.query<Event>(`${SELECT} WHERE e.id = $1 AND ${ON_SALE}`, [id])).rows[0] ?? null;
}

/** Único caminho até um evento na área de organizador (R13). */
export async function findOwnedEvent(db: Db, id: string, organizerId: string): Promise<Event | null> {
  if (!isId(id)) return null;
  return (await db.query<Event>(`${SELECT} WHERE e.id = $1 AND e.organizer_id = $2`, [id, organizerId])).rows[0] ?? null;
}

/**
 * Trava o evento até o fim da transação e só então o lê, com as vagas atuais.
 * São dois comandos de propósito: em READ COMMITTED, cada comando tem sua foto do banco, e contar vagas
 * no mesmo comando que espera a trava usaria a foto anterior à espera.
 */
export async function lockEvent(tx: Db, id: string): Promise<Event | null> {
  if (!isId(id)) return null;
  await tx.query('SELECT 1 FROM events WHERE id = $1 FOR UPDATE', [id]);
  return (await tx.query<Event>(`${SELECT} WHERE e.id = $1`, [id])).rows[0] ?? null;
}

export type ChangeResult = 'ok' | 'not_found' | 'cancelled' | 'capacity_below_occupied';

export function updateEvent(id: string, organizerId: string, d: EventData): Promise<ChangeResult> {
  return withTx(async (tx) => {
    const event = await lockEvent(tx, id);
    if (!event || event.organizerId !== organizerId) return 'not_found';
    if (event.cancelledAt) return 'cancelled';
    if (d.capacity < event.occupied) return 'capacity_below_occupied';
    await tx.query(
      'UPDATE events SET name = $2, starts_at = $3, venue = $4, capacity = $5, price_cents = $6 WHERE id = $1',
      [id, d.name, d.startsAt, d.venue, d.capacity, d.priceCents],
    );
    return 'ok';
  });
}

export function publishEvent(id: string, organizerId: string): Promise<ChangeResult> {
  return withTx(async (tx) => {
    const event = await lockEvent(tx, id);
    if (!event || event.organizerId !== organizerId) return 'not_found';
    if (event.cancelledAt) return 'cancelled';
    await tx.query('UPDATE events SET published_at = coalesce(published_at, now()) WHERE id = $1', [id]);
    return 'ok';
  });
}
