import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyError, type FastifyReply, type FastifyRequest } from 'fastify';
import { pool } from './db.ts';
import { accountRoutes } from './features/accounts/routes.ts';
import { checkinRoutes } from './features/checkin/routes.ts';
import { cancellationRoutes } from './features/cancellation/routes.ts';
import { eventRoutes } from './features/events/routes.ts';
import { PARTNER_PREFIX, partnerRoutes, sendPartnerNotFound } from './features/partner-api/routes.ts';
import { ticketRoutes } from './features/tickets/routes.ts';
import { html } from './http/html.ts';
import { registerSessions } from './http/session.ts';
import { sendNotFound, sendPage } from './http/web.ts';

export async function buildApp() {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? 'warn' },
    // ID longo na URL é só um ID inexistente: quem responde é a rota, não o roteador.
    routerOptions: { maxParamLength: 16_384 },
    // URL malformada não chega a nenhuma rota.
    frameworkErrors: (err, req: FastifyRequest, reply: FastifyReply) =>
      req.url.startsWith(`${PARTNER_PREFIX}/`) ? sendPartnerNotFound(req, reply) : reply.send(err),
  });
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
  await app.register(partnerRoutes, { prefix: PARTNER_PREFIX });
  return app;
}
