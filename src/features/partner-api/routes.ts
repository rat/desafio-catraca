import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../../config.ts';
import { pool } from '../../db.ts';
import { isEmail } from '../../http/web.ts';
import { toLocalIso } from '../events/format.ts';
import { listOnSale } from '../events/repo.ts';
import { availableSeats } from '../events/seats.ts';
import { isCardNumber } from '../gateway/cards.ts';
import { findTicket, purchaseTicket } from '../tickets/repo.ts';

export const PARTNER_PREFIX = '/api/partner';

const sendError = (reply: FastifyReply, status: number, error: string) => reply.code(status).send({ error });

const sha256 = (text: string) => createHash('sha256').update(text).digest();
const PARTNER_KEY = sha256(config.partnerApiKey);

function hasPartnerKey(req: FastifyRequest): boolean {
  const key = req.headers['x-api-key'];
  // O hash iguala os tamanhos, que a comparação em tempo constante exige.
  return typeof key === 'string' && timingSafeEqual(sha256(key), PARTNER_KEY);
}

/** Rota inexistente; também atende URL que o roteador recusa antes de chegar aos hooks do plugin. */
export function sendPartnerNotFound(req: FastifyRequest, reply: FastifyReply) {
  return hasPartnerKey(req) ? sendError(reply, 404, 'not_found') : sendError(reply, 401, 'unauthorized');
}

/** API de parceiros: registrada sob PARTNER_PREFIX, sempre responde em JSON. */
export async function partnerRoutes(app: FastifyInstance) {
  // Só JSON é aceito: o parser de formulários do produto não vale aqui.
  app.removeContentTypeParser('application/x-www-form-urlencoded');

  // onRequest vem antes da leitura do corpo: sem chave, nem corpo quebrado passa do 401.
  app.addHook('onRequest', async (req, reply) => {
    if (!hasPartnerKey(req)) return sendError(reply, 401, 'unauthorized');
  });
  app.setNotFoundHandler(sendPartnerNotFound);
  app.setErrorHandler((err: FastifyError, req, reply) => {
    // Erro 4xx aqui só vem da leitura do corpo: JSON quebrado, tipo não suportado, tamanho.
    if (err.statusCode && err.statusCode < 500) return sendError(reply, 422, 'invalid_request');
    req.log.error(err);
    return sendError(reply, 500, 'internal_error');
  });

  app.get('/events', async () => {
    const events = await listOnSale();
    return events.map((e) => ({
      id: e.id,
      name: e.name,
      startsAt: toLocalIso(e.startsAt),
      priceCents: e.priceCents,
      availableSeats: availableSeats(e),
    }));
  });

  app.post<{ Params: { eventId: string } }>('/events/:eventId/purchases', async (req, reply) => {
    const { buyerEmail, cardNumber } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof buyerEmail !== 'string' || !isEmail(buyerEmail) || !isCardNumber(cardNumber)) {
      return sendError(reply, 422, 'invalid_request');
    }
    const result = await purchaseTicket({ eventId: req.params.eventId, buyerUserId: null, buyerEmail, cardNumber });
    if (!result.ok) {
      return result.reason === 'sold_out' ? sendError(reply, 409, 'sold_out') : sendError(reply, 404, 'event_not_available');
    }
    const { id, code, status } = result.ticket;
    return reply.code(202).send({ ticketId: id, code, status });
  });

  app.get<{ Params: { ticketId: string } }>('/tickets/:ticketId', async (req, reply) => {
    const ticket = await findTicket(pool, req.params.ticketId);
    if (!ticket) return sendError(reply, 404, 'ticket_not_found');
    const { id, code, eventId, status, checkedInAt } = ticket;
    return { ticketId: id, code, eventId, status, checkedIn: checkedInAt !== null };
  });
}
