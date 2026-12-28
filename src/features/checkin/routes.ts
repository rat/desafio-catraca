import type { FastifyInstance } from 'fastify';
import { pool } from '../../db.ts';
import { requireRole, setFlash } from '../../http/session.ts';
import { field, sendNotFound } from '../../http/web.ts';
import { findOwnedEvent } from '../events/repo.ts';
import { checkIn, CHECKIN_MESSAGE } from './checkin.ts';

type ById = { Params: { id: string } };

export function checkinRoutes(app: FastifyInstance) {
  app.post<ById>('/organizador/eventos/:id/checkin', { preHandler: requireRole('organizer') }, async (req, reply) => {
    const event = await findOwnedEvent(pool, req.params.id, req.user!.id);
    if (!event) return sendNotFound(req, reply);
    const result = await checkIn(event.id, field(req, 'code'));
    const page = `/organizador/eventos/${event.id}`;
    await setFlash(req, page, CHECKIN_MESSAGE[result]);
    return reply.redirect(page);
  });
}
