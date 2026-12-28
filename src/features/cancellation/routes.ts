import type { FastifyInstance } from 'fastify';
import { pool } from '../../db.ts';
import { requireRole, setFlash } from '../../http/session.ts';
import { sendNotFound } from '../../http/web.ts';
import { sendManagementPage } from '../events/management.ts';
import { findOwnedEvent } from '../events/repo.ts';
import { cancelEvent } from './repo.ts';

const REJECTIONS = {
  draft: 'Só é possível cancelar um evento publicado.',
  already_cancelled: 'Este evento já foi cancelado.',
};

export function cancellationRoutes(app: FastifyInstance) {
  app.post<{ Params: { id: string } }>(
    '/organizador/eventos/:id/cancelar',
    { preHandler: requireRole('organizer') },
    async (req, reply) => {
      const { id } = req.params;
      const result = await cancelEvent(id, req.user!.id);
      if (result === 'not_found') return sendNotFound(req, reply);
      if (result !== 'ok') {
        const current = (await findOwnedEvent(pool, id, req.user!.id))!;
        return sendManagementPage(req, reply, current, { status: 409, errors: [REJECTIONS[result]] });
      }
      await setFlash(req, `/organizador/eventos/${id}`, 'O evento foi cancelado.');
      return reply.redirect(`/organizador/eventos/${id}`);
    },
  );
}
