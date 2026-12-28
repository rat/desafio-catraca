import { html } from '../../http/html.ts';
import type { ManagementSection } from '../events/management-sections.ts';
import { isOnSale } from '../events/repo.ts';

export const cancellationSection: ManagementSection = (event) => isOnSale(event) && html`<section><h2>Cancelar evento</h2>
<p>O cancelamento não pode ser desfeito: o evento sai da vitrine, os ingressos confirmados são estornados e os pendentes, cancelados.</p>
<form method="post" action="/organizador/eventos/${event.id}/cancelar"><button>Cancelar evento</button></form></section>`;
