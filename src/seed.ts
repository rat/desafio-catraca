import { newId, pool } from './db.ts';
import { hashPassword } from './features/accounts/passwords.ts';

export const SEED_USERS = [
  { name: 'Organizador A', email: 'organizador.a@catraca.test', password: 'organizador-a-123', role: 'organizer' },
  { name: 'Organizador B', email: 'organizador.b@catraca.test', password: 'organizador-b-123', role: 'organizer' },
  { name: 'Participante da Seed', email: 'participante@catraca.test', password: 'participante-123', role: 'participant' },
] as const;

/** Idempotente: rodar de novo devolve as contas ao estado documentado, sem duplicar. */
export async function seed(): Promise<void> {
  for (const u of SEED_USERS) {
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO UPDATE
       SET name = excluded.name, password_hash = excluded.password_hash, role = excluded.role`,
      [newId('usr'), u.name, u.email, await hashPassword(u.password), u.role],
    );
  }
}

if (import.meta.main) {
  await seed();
  await pool.end();
  console.log('Seed aplicada.');
}
