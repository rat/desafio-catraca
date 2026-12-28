import type { Html } from '../../http/html.ts';
import { dashboardSection } from '../dashboard/section.ts';
import { checkinSection } from '../checkin/section.ts';
import { cancellationSection } from '../cancellation/section.ts';
import type { Event } from './repo.ts';

/** Seção que uma feature acrescenta à página de gestão; `false` não mostra nada. */
export type ManagementSection = (event: Event) => Html | false | Promise<Html | false>;

/** Na ordem em que aparecem, acima do formulário de edição. */
export const managementSections: ManagementSection[] = [dashboardSection, checkinSection, cancellationSection];
