import { html } from '../../http/html.ts';
import type { ManagementSection } from '../events/management-sections.ts';
import { CHECKIN_MESSAGE } from './checkin.ts';

export const checkinSection: ManagementSection = (event) => html`<section><h2>Check-in</h2>
${event.cancelledAt
    ? html`<p>${CHECKIN_MESSAGE.cancelled}</p>`
    : html`<form method="post" action="/organizador/eventos/${event.id}/checkin">
<label>Código do ingresso <input name="code" required autocomplete="off"></label>
<button>Fazer check-in</button>
</form>`}
</section>`;
