import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  app, buy, CARD, createEvent, createPublished, deliverGatewayResponses, eventFields, login, pool, signup, ticketsOf,
} from './helpers.ts';

const { config } = await import('../src/config.ts');
const a = await login('A');
const KEY = { 'x-api-key': config.partnerApiKey };
const JSON_TYPE = { 'content-type': 'application/json' };

type Reply = { status: number; body: any };
async function call(method: 'GET' | 'POST', path: string, headers: Record<string, string> = KEY, payload?: string): Promise<Reply> {
  const res = await app.inject({ method, url: `/api/partner${path}`, headers, ...(payload !== undefined && { payload }) });
  assert.match(String(res.headers['content-type']), /^application\/json/, path);
  return { status: res.statusCode, body: res.json() };
}
const listed = async (id: string) => (await call('GET', '/events')).body.find((e: { id: string }) => e.id === id);
const post = (id: string, payload?: string, type = 'application/json') =>
  call('POST', `/events/${id}/purchases`, { ...KEY, 'content-type': type }, payload);
const purchase = (id: string, cardNumber = CARD.approved) =>
  post(id, JSON.stringify({ buyerEmail: 'cliente@example.com', cardNumber }));

const UNAUTHORIZED = { status: 401, body: { error: 'unauthorized' } };
const NOT_FOUND = { status: 404, body: { error: 'not_found' } };
const INVALID = { status: 422, body: { error: 'invalid_request' } };
const NOT_AVAILABLE = { status: 404, body: { error: 'event_not_available' } };
const SOLD_OUT = { status: 409, body: { error: 'sold_out' } };

test('CA-F04-1: sem chave ou com chave errada, 401 antes de qualquer outra verificação', async () => {
  const id = await createPublished(a);
  const wrongKeys: Record<string, string>[] = [
    {}, { 'x-api-key': '' }, { 'x-api-key': 'errada' }, { 'x-api-key': `${config.partnerApiKey}x` },
  ];
  for (const key of wrongKeys) {
    for (const path of ['/events', '/tickets/tkt_000000000000000000', '/nada', '', '/tickets/%zz', `/tickets/${'a'.repeat(200)}`]) {
      assert.deepEqual(await call('GET', path, key), UNAUTHORIZED, path);
    }
    const path = `/events/${id}/purchases`;
    assert.deepEqual(await call('POST', path, key), UNAUTHORIZED);
    assert.deepEqual(await call('POST', path, { ...key, ...JSON_TYPE }, '{quebrado'), UNAUTHORIZED);
    assert.deepEqual(await call('POST', path, { ...key, 'content-type': 'application/xml' }, '<a/>'), UNAUTHORIZED);
  }
});

test('rota inexistente e URL malformada sob o prefixo respondem 404 em JSON', async () => {
  for (const path of ['', '/nada', '/%00', '/tickets/%zz']) {
    assert.deepEqual(await call('GET', path), NOT_FOUND, path);
  }
  assert.equal((await app.inject('/eventos/%zz')).statusCode, 400);
});

test('ID longo segue o contrato das rotas; e-mail com Unicode inválido é recusado', async () => {
  const longId = 'a'.repeat(5000);
  assert.deepEqual(await call('GET', `/tickets/${longId}`), { status: 404, body: { error: 'ticket_not_found' } });
  assert.deepEqual(await purchase(longId), NOT_AVAILABLE);
  assert.deepEqual(await purchase(longId, '123'), INVALID);
  assert.deepEqual(await post(longId, `{"buyerEmail":"\\ud800a@example.com","cardNumber":"${CARD.approved}"}`), INVALID);
});

test('CA-F04-2, XF-05: publicar faz o evento surgir com exatamente os 5 campos atuais', async () => {
  const fields = eventFields({ startsAt: '2036-12-05T21:00', capacity: '7', price: '123,45' });
  const id = await createEvent(a, fields);
  assert.equal(await listed(id), undefined);

  await a.post(`/organizador/eventos/${id}/publicar`);
  const expected = { id, name: fields.name, startsAt: '2036-12-05T21:00:00-03:00', priceCents: 12345, availableSeats: 7 };
  assert.deepEqual(await listed(id), expected);

  await a.post(`/organizador/eventos/${id}`, { ...fields, capacity: '9', price: '200,00' });
  assert.deepEqual(await listed(id), { ...expected, priceCents: 20000, availableSeats: 9 });
});

test('CA-F04-3: compra aceita responde 202 com ticketId, code e status pending', async () => {
  const id = await createPublished(a);
  const { status, body } = await purchase(id);
  const [ticket] = await ticketsOf(id);
  assert.equal(status, 202);
  assert.deepEqual(body, { ticketId: ticket!.id, code: ticket!.code, status: 'pending' });
  assert.equal((await listed(id)).availableSeats, 1);
});

test('CA-F04-3: corpo inválido é 422, antes do evento e da vaga, e não cria ingresso', async () => {
  const live = await createPublished(a);
  const full = await createPublished(a, { capacity: '1' });
  assert.equal((await purchase(full)).status, 202);
  const buyerEmail = 'cliente@example.com';
  const cardNumber = CARD.approved;
  const bodies = [
    { cardNumber }, { buyerEmail }, { buyerEmail: 'sem-arroba', cardNumber }, { buyerEmail: [buyerEmail], cardNumber },
    { buyerEmail, cardNumber: '123' }, { buyerEmail, cardNumber: Number(cardNumber) }, {}, [], null, 'texto',
  ].map((b) => JSON.stringify(b));
  for (const id of [live, full, 'evt_000000000000000000', '%00']) {
    for (const body of [...bodies, '{quebrado', '']) assert.deepEqual(await post(id, body), INVALID, body);
    assert.deepEqual(await call('POST', `/events/${id}/purchases`), INVALID, 'sem corpo');
    assert.deepEqual(await post(id, '<a/>', 'application/xml'), INVALID);
    const form = new URLSearchParams({ buyerEmail, cardNumber }).toString();
    assert.deepEqual(await post(id, form, 'application/x-www-form-urlencoded'), INVALID);
  }
  assert.equal((await ticketsOf(live)).length, 0);
});

test('CA-F04-3: evento fora de venda é 404 e evento sem vaga é 409', async () => {
  const draft = await createEvent(a);
  for (const id of [draft, 'evt_000000000000000000', 'nada', '%00']) assert.deepEqual(await purchase(id), NOT_AVAILABLE, id);
  const full = await createPublished(a, { capacity: '1' });
  assert.equal((await purchase(full)).status, 202);
  assert.deepEqual(await purchase(full), SOLD_OUT);
});

test('CA-F04-5: 30 compras simultâneas em lotação 5 dão 5 × 202 e 25 × 409 (10 rodadas)', async () => {
  for (let round = 0; round < 10; round++) {
    const id = await createPublished(a, { capacity: '5' });
    const replies = await Promise.all(Array.from({ length: 30 }, () => purchase(id)));
    assert.equal(replies.filter((r) => r.status === 202).length, 5, `rodada ${round}`);
    const refused = replies.filter((r) => r.status !== 202);
    assert.equal(refused.length, 25);
    for (const r of refused) assert.deepEqual(r, SOLD_OUT, `rodada ${round}`);
    assert.equal((await listed(id)).availableSeats, 0);
    assert.equal((await ticketsOf(id)).length, 5);
  }
});

test('CA-F04-4: consulta traz os 5 campos e acompanha pagamento e check-in', async () => {
  const eventId = await createPublished(a);
  const approved = (await purchase(eventId)).body;
  const declined = (await purchase(eventId, CARD.declined)).body;
  const view = (ticketId: string) => call('GET', `/tickets/${ticketId}`);
  const expected = { ticketId: approved.ticketId, code: approved.code, eventId, status: 'pending', checkedIn: false };
  assert.deepEqual(await view(approved.ticketId), { status: 200, body: expected });

  await deliverGatewayResponses();
  assert.deepEqual((await view(approved.ticketId)).body, { ...expected, status: 'confirmed' });
  assert.equal((await view(declined.ticketId)).body.status, 'declined');

  await pool.query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [approved.ticketId]);
  assert.deepEqual((await view(approved.ticketId)).body, { ...expected, status: 'confirmed', checkedIn: true });

  for (const id of ['tkt_000000000000000000', eventId, 'nada', '%00']) {
    assert.deepEqual(await view(id), { status: 404, body: { error: 'ticket_not_found' } }, id);
  }
});

test('XF-06: vitrine e API disputam as mesmas vagas e a API consulta ingresso da vitrine', async () => {
  const id = await createPublished(a, { capacity: '2' });
  const ana = await signup();
  const ticket = await buy(ana, id);
  assert.equal((await listed(id)).availableSeats, 1);
  assert.equal((await purchase(id)).status, 202);
  assert.equal((await listed(id)).availableSeats, 0);

  assert.match((await ana.get(`/eventos/${id}`)).body, /Ingressos esgotados/);
  assert.equal((await ana.post(`/eventos/${id}/comprar`, { cardNumber: CARD.approved })).statusCode, 409);
  assert.deepEqual(await purchase(id), SOLD_OUT);

  await deliverGatewayResponses();
  assert.deepEqual(await call('GET', `/tickets/${ticket.id}`), {
    status: 200,
    body: { ticketId: ticket.id, code: ticket.code, eventId: id, status: 'confirmed', checkedIn: false },
  });
  const mine = (await ana.get('/meus-ingressos')).body;
  assert.ok(mine.includes(ticket.code) && mine.includes('confirmado'));
});
