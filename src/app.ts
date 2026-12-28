import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyError } from 'fastify';
import { pool } from './db.ts';
import { accountRoutes } from './features/accounts/routes.ts';
import { checkinRoutes } from './features/checkin/routes.ts';
import { cancellationRoutes } from './features/cancellation/routes.ts';
import { eventRoutes } from './features/events/routes.ts';
import { ticketRoutes } from './features/tickets/routes.ts';
import { html } from './http/html.ts';
import { registerSessions } from './http/session.ts';
import { sendNotFound, sendPage } from './http/web.ts';

export async function buildApp() {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'warn' } });
  await app.register(cookie);
  await app.register(formbody);
  registerSessions(app);

  app.setNotFoundHandler(sendNotFound);
  app.setErrorHandler((err: FastifyError, req, reply) => {
    const status = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    if (status === 500) req.log.error(err);
    return sendPage(req, reply, 'Algo deu errado', html`<p>Não foi possível atender ao pedido.</p>`, status);
  });

  app.get('/saude', async () => {
    await pool.query('SELECT 1');
    return { ok: true };
  });

  accountRoutes(app);
  eventRoutes(app);
  ticketRoutes(app);
  checkinRoutes(app);
  cancellationRoutes(app);
  return app;
}
