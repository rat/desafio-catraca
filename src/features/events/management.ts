import type { FastifyReply, FastifyRequest } from 'fastify';
import { html, type Html } from '../../http/html.ts';
import { takeFlash } from '../../http/session.ts';
import { errorList, sendPage } from '../../http/web.ts';
import { formatAmount, formatDate, formatMoney, toInputDate } from './format.ts';
import { managementSections } from './management-sections.ts';
import type { Event, EventForm } from './repo.ts';

export function statusLabel(event: Event): string {
  if (event.cancelledAt) return 'Cancelado';
  return event.publishedAt ? 'Publicado' : 'Rascunho';
}

export function eventForm(action: string, values: EventForm, submit: string): Html {
  return html`<form method="post" action="${action}">
<label>Nome <input name="name" required maxlength="200" value="${values.name}"></label>
<label>Data e hora de início <input name="startsAt" type="datetime-local" required value="${values.startsAt}"></label>
<label>Local <input name="venue" required maxlength="200" value="${values.venue}"></label>
<label>Lotação <input name="capacity" type="number" min="1" step="1" required value="${values.capacity}"></label>
<label>Preço (R$) <input name="price" inputmode="decimal" placeholder="100,00" required value="${values.price}"></label>
<button>${submit}</button>
</form>`;
}

const formOf = (e: Event): EventForm => ({
  name: e.name,
  startsAt: toInputDate(e.startsAt),
  venue: e.venue,
  capacity: String(e.capacity),
  price: formatAmount(e.priceCents),
});

/** Página de gestão (R04). `errors` e `form` reexibem uma edição rejeitada. */
export async function sendManagementPage(
  req: FastifyRequest,
  reply: FastifyReply,
  event: Event,
  { status = 200, errors = [], form }: { status?: number; errors?: string[]; form?: EventForm } = {},
) {
  const url = `/organizador/eventos/${event.id}`;
  const flash = await takeFlash(req, url);
  const sections: (Html | false)[] = [];
  for (const section of managementSections) sections.push(await section(event));
  return sendPage(req, reply, event.name, html`
${flash && html`<p class="aviso" role="status">${flash}</p>`}
${errorList(errors)}
<p>Situação: <strong>${statusLabel(event)}</strong> · ${formatDate(event.startsAt)} · ${event.venue} · ${formatMoney(event.priceCents)} · lotação ${event.capacity}</p>
${!event.publishedAt && html`<form method="post" action="${url}/publicar"><button>Publicar evento</button></form>`}
${sections}
${!event.cancelledAt && html`<section><h2>Editar evento</h2>${eventForm(url, form ?? formOf(event), 'Salvar alterações')}</section>`}
<p><a href="/organizador">Voltar aos meus eventos</a></p>`, status);
}
