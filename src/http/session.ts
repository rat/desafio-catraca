import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { pool } from '../db.ts';
import { html } from './html.ts';
import { sendPage } from './web.ts';

export type Role = 'participant' | 'organizer';
export type User = { id: string; name: string; email: string; role: Role };

declare module 'fastify' {
  interface FastifyRequest {
    user: User | null;
  }
}

const COOKIE = 'catraca_sessao';
const MAX_AGE = 30 * 24 * 60 * 60;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const tokenOf = (req: FastifyRequest) => req.cookies[COOKIE];

export function registerSessions(app: FastifyInstance) {
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req) => {
    const token = tokenOf(req);
    if (!token) return;
    const { rows } = await pool.query<User>(
      `SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [hash(token)],
    );
    req.user = rows[0] ?? null;
  });
}

export async function startSession(reply: FastifyReply, userId: string) {
  const token = randomBytes(32).toString('base64url');
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3))`,
    [hash(token), userId, MAX_AGE],
  );
  reply.setCookie(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: MAX_AGE });
}

export async function endSession(req: FastifyRequest, reply: FastifyReply) {
  const token = tokenOf(req);
  if (token) await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hash(token)]);
  reply.clearCookie(COOKIE, { path: '/' });
}

/**
 * Guarda uma mensagem para a próxima vez que esta sessão abrir a página `path`. Ligada ao endereço, a
 * mensagem de um evento não aparece na aba de outro.
 */
export async function setFlash(req: FastifyRequest, path: string, message: string) {
  await pool.query('UPDATE sessions SET flashes = flashes || jsonb_build_object($2::text, $3::text) WHERE token_hash = $1', [
    hash(tokenOf(req) ?? ''), path, message,
  ]);
}

/** Lê e apaga a mensagem guardada para a página. */
export async function takeFlash(req: FastifyRequest, path: string): Promise<string | null> {
  const { rows } = await pool.query<{ message: string }>(
    `WITH old AS (SELECT token_hash, flashes ->> $2 AS message FROM sessions WHERE token_hash = $1 AND flashes ? $2 FOR UPDATE)
     UPDATE sessions s SET flashes = s.flashes - $2 FROM old WHERE s.token_hash = old.token_hash RETURNING old.message`,
    [hash(tokenOf(req) ?? ''), path],
  );
  return rows[0]?.message ?? null;
}

/** preHandler: visitante vai para o login; papel errado recebe 403 sem nenhum dado. */
export function requireRole(role: Role) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.user) return reply.redirect('/entrar');
    if (req.user.role !== role) {
      return sendPage(req, reply, 'Acesso negado', html`<p>Sua conta não tem acesso a esta página.</p>`, 403);
    }
  };
}
