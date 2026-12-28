import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { html } from '../../http/html.ts';
import { requireRole } from '../../http/session.ts';
import { errorList, field, sendNotFound, sendPage } from '../../http/web.ts';
import { formatDate, formatMoney } from '../events/format.ts';
import { findOnSaleEvent } from '../events/repo.ts';
import { availableSeats } from '../events/seats.ts';
import { isCardNumber } from '../gateway/cards.ts';
import { listBoughtBy, purchaseTicket, STATUS_LABEL } from './repo.ts';

type ById = { Params: { id: string } };

/** Página pública do evento à venda, com a compra. */
async function sendEventPage(
  req: FastifyRequest,
  reply: FastifyReply,
  { id, status = 200, errors = [], soldOut = false }: { id: string; status?: number; errors?: string[]; soldOut?: boolean },
) {
  const event = await findOnSaleEvent(id);
  if (!event) return sendNotFound(req, reply);
  const seats = availableSeats(event);
  const buy = () => {
    if (!req.user) return html`<p><a href="/entrar">Entre</a> ou <a href="/cadastro">crie uma conta</a> para comprar.</p>`;
    if (req.user.role !== 'participant') return html`<p>Compras são feitas com conta de participante.</p>`;
    return html`<form method="post" action="/eventos/${event.id}/comprar">
<label>Número do cartão (16 dígitos) <input name="cardNumber" inputmode="numeric" autocomplete="cc-number" required pattern="[0-9]{16}" maxlength="16"></label>
<button>Comprar ingresso</button>
</form>`;
  };
  return sendPage(req, reply, event.name, html`${errorList(errors)}
<p>${formatDate(event.startsAt)} · ${event.venue} · ${formatMoney(event.priceCents)}</p>
${soldOut || seats < 1 ? html`<p><strong>Ingressos esgotados</strong></p>` : html`<p>Vagas disponíveis: ${seats}</p>${buy()}`}`, status);
}

export function ticketRoutes(app: FastifyInstance) {
  const participantOnly = { preHandler: requireRole('participant') };

  app.get<ById>('/eventos/:id', (req, reply) => sendEventPage(req, reply, { id: req.params.id }));

  app.post<ById>('/eventos/:id/comprar', participantOnly, async (req, reply) => {
    const { id } = req.params;
    const cardNumber = field(req, 'cardNumber').trim();
    if (!isCardNumber(cardNumber)) {
      return sendEventPage(req, reply, { id, status: 422, errors: ['O número do cartão precisa ter 16 dígitos.'] });
    }
    const user = req.user!;
    const result = await purchaseTicket({ eventId: id, buyerUserId: user.id, buyerEmail: user.email, cardNumber });
    if (result.ok) return reply.redirect('/meus-ingressos');
    if (result.reason === 'sold_out') return sendEventPage(req, reply, { id, status: 409, soldOut: true });
    return sendNotFound(req, reply);
  });

  app.get('/meus-ingressos', participantOnly, async (req, reply) => {
    const tickets = await listBoughtBy(req.user!.id);
    return sendPage(req, reply, 'Meus ingressos', tickets.length === 0
      ? html`<p>Você ainda não comprou ingressos.</p>`
      : html`<table><tr><th>Evento</th><th>Início</th><th>Status</th><th>Código</th></tr>
${tickets.map((t) => html`<tr><td>${t.eventName}</td><td>${formatDate(t.startsAt)}</td><td>${STATUS_LABEL[t.status]}</td><td><code>${t.code}</code></td></tr>`)}
</table>
<p>O pagamento é confirmado em instantes; recarregue a página para ver o status atual.</p>`);
  });
}
