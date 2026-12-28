import assert from 'node:assert/strict';
import { test } from 'node:test';
import { app, Browser, buy, CARD, createPublished, deliverGatewayResponses, eventFields, login, signup } from './helpers.ts';

const { config } = await import('../src/config.ts');
const a = await login('A');
const manage = (id: string) => `/organizador/eventos/${id}`;
const headers = { 'x-api-key': config.partnerApiKey };

async function buyByApi(eventId: string, cardNumber = CARD.approved) {
  const res = await app.inject({
    method: 'POST', url: `/api/partner/events/${eventId}/purchases`, headers, payload: { buyerEmail: 'p@example.com', cardNumber },
  });
  return { status: res.statusCode, ...res.json<{ ticketId: string; code: string; error?: string }>() };
}
const getApi = async (path: string) => (await app.inject({ url: `/api/partner${path}`, headers })).json();

/** confirmados | pendentes | check-ins | vagas | receita | estornados */
async function panel(id: string): Promise<string> {
  return [...(await a.get(manage(id))).body.matchAll(/<dd>([^<]*)<\/dd>/g)].map((m) => m[1]).join(' | ');
}
async function checkIn(id: string, code: string): Promise<string> {
  await a.post(`${manage(id)}/checkin`, { code });
  return (await a.get(manage(id))).body;
}

test('CA-F07-1, XF-11 a XF-14, XF-18: números do painel com vendas dos dois canais', async () => {
  const fields = eventFields({ capacity: '2', price: '100,00' });
  const id = await createPublished(a, fields);
  assert.equal(await panel(id), '0 | 0 | 0 | 2 | R$ 0,00 | 0');

  const web = await buy(await signup(), id);
  const declined = await buyByApi(id, CARD.slowDeclined);
  assert.equal(await panel(id), '0 | 2 | 0 | 0 | R$ 0,00 | 0');
  await deliverGatewayResponses();
  assert.equal(await panel(id), '1 | 0 | 0 | 1 | R$ 100,00 | 0');

  const partner = await buyByApi(id);
  await deliverGatewayResponses();
  await a.post(manage(id), { ...fields, capacity: '3', price: '150,00' });
  assert.equal(await panel(id), '2 | 0 | 0 | 1 | R$ 200,00 | 0');
  await buyByApi(id);
  await deliverGatewayResponses();
  assert.equal(await panel(id), '3 | 0 | 0 | 0 | R$ 350,00 | 0');

  assert.match(await checkIn(id, partner.code), /Entrada liberada/);
  assert.match(await checkIn(id, partner.code), /Ingresso já utilizado/);
  assert.match(await checkIn(id, declined.code), /Ingresso não confirmado/);
  assert.equal(await panel(id), '3 | 0 | 1 | 0 | R$ 350,00 | 0');
  assert.equal((await getApi(`/tickets/${partner.ticketId}`)).checkedIn, true);
  assert.equal((await getApi(`/tickets/${web.id}`)).checkedIn, false);
});

test('XF-15, XF-16, XF-17: cancelamento visto pelo painel, pelo check-in e pela API', async () => {
  const id = await createPublished(a, { capacity: '5', price: '50,00' });
  const used = await buyByApi(id);
  const unused = await buyByApi(id);
  await deliverGatewayResponses();
  await checkIn(id, used.code);
  const pending = await buyByApi(id, CARD.slowApproved);

  assert.equal((await a.post(`${manage(id)}/cancelar`)).statusCode, 302);
  const expected = '0 | 0 | 0 | 0 | R$ 0,00 | 2';
  assert.equal(await panel(id), expected);
  await deliverGatewayResponses();
  assert.equal(await panel(id), expected);

  const page = await checkIn(id, unused.code);
  assert.match(page, /Evento cancelado/);
  assert.ok(!page.includes('Entrada liberada'));
  const refused = await buyByApi(id);
  assert.deepEqual([refused.status, refused.error], [404, 'event_not_available']);
  assert.ok(!(await getApi('/events')).some((e: { id: string }) => e.id === id));
  const statuses = await Promise.all([used, unused, pending].map(async (t) => (await getApi(`/tickets/${t.ticketId}`)).status));
  assert.deepEqual(statuses, ['refunded', 'refunded', 'cancelled']);
});

test('CA-F07-2: só o dono vê o painel', async () => {
  const id = await createPublished(a);
  for (const who of [await login('B'), await login('participant'), new Browser()]) {
    const { statusCode, body } = await who.get(manage(id));
    assert.notEqual(statusCode, 200);
    assert.ok(!body.includes('Receita') && !body.includes('<dd>'));
  }
});
