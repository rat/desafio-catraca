import type { FastifyInstance, FastifyRequest } from 'fastify';
import { pool } from '../../db.ts';
import { html } from '../../http/html.ts';
import { requireRole, setFlash } from '../../http/session.ts';
import { errorList, field, sendNotFound, sendPage } from '../../http/web.ts';
import { formatDate, formatMoney } from './format.ts';
import { eventForm, sendManagementPage, statusLabel } from './management.ts';
import {
  createEvent, findOnSaleEvent, findOwnedEvent, listOnSale, listOwned, parseEventForm, publishEvent, updateEvent,
  type ChangeResult, type EventForm,
} from './repo.ts';
import { availableSeats } from './seats.ts';

type ById = { Params: { id: string } };

const readForm = (req: FastifyRequest): EventForm => ({
  name: field(req, 'name'),
  startsAt: field(req, 'startsAt'),
  venue: field(req, 'venue'),
  capacity: field(req, 'capacity'),
  price: field(req, 'price'),
});

const REJECTIONS: Record<Exclude<ChangeResult, 'ok' | 'not_found'>, { status: number; message: string }> = {
  cancelled: { status: 409, message: 'Este evento foi cancelado e não pode mais ser alterado.' },
  capacity_below_occupied: { status: 422, message: 'A lotação não pode ficar menor que as vagas ocupadas.' },
};

export function eventRoutes(app: FastifyInstance) {
  app.get('/', async (req, reply) => {
    const events = await listOnSale();
    return sendPage(req, reply, 'Eventos', events.length === 0
      ? html`<p>Nenhum evento à venda no momento.</p>`
      : html`${events.map((e) => html`<article>
<h2><a href="/eventos/${e.id}">${e.name}</a></h2>
<p>${formatDate(e.startsAt)} · ${e.venue} · ${formatMoney(e.priceCents)}</p>
<p>${availableSeats(e) > 0 ? `Vagas disponíveis: ${availableSeats(e)}` : 'Ingressos esgotados'}</p>
</article>`)}`);
  });

  app.get<ById>('/eventos/:id', async (req, reply) => {
    const event = await findOnSaleEvent(req.params.id);
    if (!event) return sendNotFound(req, reply);
    return sendPage(req, reply, event.name, html`
<p>${formatDate(event.startsAt)} · ${event.venue} · ${formatMoney(event.priceCents)}</p>
<p>${availableSeats(event) > 0 ? `Vagas disponíveis: ${availableSeats(event)}` : 'Ingressos esgotados'}</p>`);
  });

  const organizerOnly = { preHandler: requireRole('organizer') };

  app.get('/organizador', organizerOnly, async (req, reply) => {
    const events = await listOwned(req.user!.id);
    return sendPage(req, reply, 'Meus eventos', html`
<p><a href="/organizador/eventos/novo">Criar evento</a></p>
${events.length === 0
    ? html`<p>Você ainda não criou eventos.</p>`
    : html`<table><tr><th>Evento</th><th>Início</th><th>Situação</th></tr>
${events.map((e) => html`<tr><td><a href="/organizador/eventos/${e.id}">${e.name}</a></td><td>${formatDate(e.startsAt)}</td><td>${statusLabel(e)}</td></tr>`)}
</table>`}`);
  });

  app.get('/organizador/eventos/novo', organizerOnly, (req, reply) =>
    sendPage(req, reply, 'Criar evento', eventForm('/organizador/eventos', readForm(req), 'Criar rascunho')),
  );

  app.post('/organizador/eventos', organizerOnly, async (req, reply) => {
    const form = readForm(req);
    const parsed = parseEventForm(form);
    if ('errors' in parsed) {
      return sendPage(req, reply, 'Criar evento',
        html`${errorList(parsed.errors)}${eventForm('/organizador/eventos', form, 'Criar rascunho')}`, 422);
    }
    const id = await createEvent(req.user!.id, parsed.data);
    await setFlash(req, 'Rascunho criado.');
    return reply.redirect(`/organizador/eventos/${id}`);
  });

  app.get<ById>('/organizador/eventos/:id', organizerOnly, async (req, reply) => {
    const event = await findOwnedEvent(pool, req.params.id, req.user!.id);
    return event ? sendManagementPage(req, reply, event) : sendNotFound(req, reply);
  });

  app.post<ById>('/organizador/eventos/:id', organizerOnly, async (req, reply) => {
    const { id } = req.params;
    const event = await findOwnedEvent(pool, id, req.user!.id);
    if (!event) return sendNotFound(req, reply);
    const form = readForm(req);
    const parsed = parseEventForm(form);
    if (!event.cancelledAt && 'errors' in parsed) {
      return sendManagementPage(req, reply, event, { status: 422, errors: parsed.errors, form });
    }
    const result = 'data' in parsed ? await updateEvent(id, req.user!.id, parsed.data) : 'cancelled';
    if (result === 'not_found') return sendNotFound(req, reply);
    if (result !== 'ok') {
      const { status, message } = REJECTIONS[result];
      const current = (await findOwnedEvent(pool, id, req.user!.id))!;
      return sendManagementPage(req, reply, current, { status, errors: [message], form });
    }
    await setFlash(req, 'Alterações salvas.');
    return reply.redirect(`/organizador/eventos/${id}`);
  });

  app.post<ById>('/organizador/eventos/:id/publicar', organizerOnly, async (req, reply) => {
    const { id } = req.params;
    const result = await publishEvent(id, req.user!.id);
    if (result === 'not_found') return sendNotFound(req, reply);
    if (result !== 'ok') {
      const { status, message } = REJECTIONS[result];
      const current = (await findOwnedEvent(pool, id, req.user!.id))!;
      return sendManagementPage(req, reply, current, { status, errors: [message] });
    }
    await setFlash(req, 'Evento publicado.');
    return reply.redirect(`/organizador/eventos/${id}`);
  });
}
