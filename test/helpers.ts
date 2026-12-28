import { randomBytes } from 'node:crypto';
import { after } from 'node:test';
import pg from 'pg';

/**
 * Cada arquivo de teste roda em um processo e ganha um banco só seu. Por isso os módulos de src/
 * são importados aqui, depois de apontar DATABASE_URL para o banco novo: nos testes, use os
 * reexportados deste arquivo ou `await import(...)`; import estático de src/ antes deste falha.
 */
const adminUrl = process.env.DATABASE_URL!;
const dbName = `t_${randomBytes(6).toString('hex')}`;
const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
await admin.query(`CREATE DATABASE ${dbName}`);
await admin.end();
const url = new URL(adminUrl);
url.pathname = `/${dbName}`;
process.env.DATABASE_URL = url.href;

export const { pool, migrate } = await import('../src/db.ts');
export const { seed, SEED_USERS } = await import('../src/seed.ts');
const { buildApp } = await import('../src/app.ts');

await migrate();
await seed();
export const app = await buildApp();
after(async () => {
  await app.close();
  await pool.end();
});

/** Navegador mínimo: guarda o cookie de sessão e envia formulários. */
export class Browser {
  #cookies = new Map<string, string>();

  async #send(method: 'GET' | 'POST', path: string, form?: Record<string, string>) {
    const res = await app.inject({
      method,
      url: path,
      headers: {
        cookie: [...this.#cookies].map(([k, v]) => `${k}=${v}`).join('; '),
        ...(form && { 'content-type': 'application/x-www-form-urlencoded' }),
      },
      ...(form && { payload: new URLSearchParams(form).toString() }),
    });
    for (const c of res.cookies) {
      if (c.value) this.#cookies.set(c.name, c.value);
      else this.#cookies.delete(c.name);
    }
    return res;
  }

  get(path: string) {
    return this.#send('GET', path);
  }

  post(path: string, form: Record<string, string> = {}) {
    return this.#send('POST', path, form);
  }
}

export async function login(who: 'A' | 'B' | 'participant'): Promise<Browser> {
  const user = SEED_USERS[{ A: 0, B: 1, participant: 2 }[who]]!;
  const browser = new Browser();
  const res = await browser.post('/entrar', { email: user.email, password: user.password });
  if (res.statusCode !== 302) throw new Error(`login de ${who} falhou: ${res.statusCode}`);
  return browser;
}

export async function signup(name = 'Pessoa Nova'): Promise<Browser> {
  const browser = new Browser();
  const email = `${randomBytes(6).toString('hex')}@example.com`;
  const res = await browser.post('/cadastro', { name, email, password: 'senha-segura' });
  if (res.statusCode !== 302) throw new Error(`cadastro falhou: ${res.statusCode}`);
  return browser;
}

export async function waitFor(check: () => Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error('tempo esgotado esperando a condição');
    await new Promise((r) => setTimeout(r, 20));
  }
}

export type EventFields = { name: string; startsAt: string; venue: string; capacity: string; price: string };

/** Formulário de evento válido, com início daqui a 30 dias. */
export function eventFields(overrides: Partial<EventFields> = {}): EventFields {
  const startsAt = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 16);
  const name = `Evento ${randomBytes(4).toString('hex')}`;
  return { name, startsAt, venue: 'Bar do Teste', capacity: '2', price: '100,00', ...overrides };
}

/** Cria o evento pela interface e devolve o id. */
export async function createEvent(organizer: Browser, overrides: Partial<EventFields> = {}): Promise<string> {
  const res = await organizer.post('/organizador/eventos', eventFields(overrides));
  if (res.statusCode !== 302) throw new Error(`criação falhou: ${res.statusCode}`);
  return String(res.headers.location).split('/').at(-1)!;
}

export async function createPublished(organizer: Browser, overrides: Partial<EventFields> = {}): Promise<string> {
  const id = await createEvent(organizer, overrides);
  const res = await organizer.post(`/organizador/eventos/${id}/publicar`);
  if (res.statusCode !== 302) throw new Error(`publicação falhou: ${res.statusCode}`);
  return id;
}
