import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  Browser, buy, CARD, createEvent, createPublished, deliverGatewayResponses, eventFields, login, pool, signup, ticketsOf,
} from './helpers.ts';

const { cardBehavior } = await import('../src/features/gateway/cards.ts');
const { settleTicket } = await import('../src/features/gateway/gateway.ts');
const a = await login('A');
const statuses = async (id: string) => (await ticketsOf(id)).map((t) => t.status);
const purchase = (who: Browser, id: string, cardNumber = CARD.approved) => who.post(`/eventos/${id}/comprar`, { cardNumber });

test('CA-F03-2: tabela de cartões do brief', () => {
  const fast = { min: 2000, max: 5000 };
  const slow = { min: 30000, max: 40000 };
  for (const [ending, outcome, range] of [
    ['0001', 'confirmed', fast], ['0002', 'declined', fast], ['0003', 'confirmed', slow], ['0004', 'declined', slow], ['9999', 'declined', fast],
  ] as const) {
    const b = cardBehavior(`400000000000${ending}`);
    assert.equal(b.outcome, outcome, ending);
    assert.ok(b.minMs >= range.min && b.minMs < b.maxMs && b.maxMs < range.max, ending);
  }
});

test('CA-F03-1, CA-F03-4, XF-02: compra pendente, confirmada e visível só para quem comprou', async () => {
  const fields = eventFields();
  const id = await createPublished(a, fields);
  const [ana, bia] = [await signup(), await signup()];
  const ticket = await buy(ana, id);
  const mine = async () => (await ana.get('/meus-ingressos')).body;
  for (const text of [fields.name, ticket.code, 'pendente']) assert.ok((await mine()).includes(text), text);
  assert.ok((await ana.get(`/eventos/${id}`)).body.includes('Vagas disponíveis: 1'));

  await deliverGatewayResponses();
  assert.ok((await mine()).includes('confirmado'));
  assert.ok(!(await bia.get('/meus-ingressos')).body.includes(ticket.code));
});

test('CA-F03-1: cartão inválido não cria ingresso', async () => {
  const id = await createPublished(a);
  const ana = await signup();
  for (const card of ['', '400000000000001', '40000000000000001', '400000000000000a', '4000 0000 0000 0001']) {
    assert.equal((await purchase(ana, id, card)).statusCode, 422, card);
  }
  assert.deepEqual(await statuses(id), []);
});

test('CA-F03-2, CA-F03-3: pendente ocupa a vaga e a recusa libera', async () => {
  const id = await createPublished(a, { capacity: '1' });
  const [ana, bia] = [await signup(), await signup()];
  await buy(ana, id, CARD.slowDeclined);
  assert.match((await bia.get('/')).body, /Ingressos esgotados/);
  const page = await bia.get(`/eventos/${id}`);
  assert.match(page.body, /Ingressos esgotados/);
  assert.ok(!page.body.includes('Comprar ingresso'));
  const attempt = await purchase(bia, id);
  assert.equal(attempt.statusCode, 409);
  assert.match(attempt.body, /Ingressos esgotados/);

  await deliverGatewayResponses();
  assert.deepEqual(await statuses(id), ['declined']);
  await buy(bia, id);
  await deliverGatewayResponses();
  assert.deepEqual(await statuses(id), ['declined', 'confirmed']);
});

test('CA-F03-3: 30 compras simultâneas nunca passam da lotação (10 rodadas)', async () => {
  const buyers = await Promise.all(Array.from({ length: 30 }, () => signup()));
  for (let round = 0; round < 10; round++) {
    const id = await createPublished(a, { capacity: '5' });
    const codes = (await Promise.all(buyers.map((b) => purchase(b, id)))).map((r) => r.statusCode);
    assert.equal(codes.filter((c) => c === 302).length, 5, `rodada ${round}`);
    assert.equal(codes.filter((c) => c === 409).length, 25, `rodada ${round}`);
    assert.equal((await ticketsOf(id)).length, 5);
  }
});

test('XF-04: compras e redução de lotação simultâneas mantêm ocupadas <= lotação', async () => {
  const buyers = await Promise.all(Array.from({ length: 10 }, () => signup()));
  for (let round = 0; round < 10; round++) {
    const fields = eventFields({ capacity: '10' });
    const id = await createPublished(a, fields);
    await Promise.all([
      ...buyers.slice(0, 5).map((b) => purchase(b, id)),
      a.post(`/organizador/eventos/${id}`, { ...fields, capacity: '3' }),
      ...buyers.slice(5).map((b) => purchase(b, id)),
    ]);
    const { capacity } = (await pool.query('SELECT capacity FROM events WHERE id = $1', [id])).rows[0];
    assert.ok((await ticketsOf(id)).length <= capacity, `rodada ${round}`);
  }
});

test('XF-04: lotação não fica abaixo das ocupadas; aumentar abre vaga', async () => {
  const fields = eventFields({ capacity: '2' });
  const id = await createPublished(a, fields);
  const ana = await signup();
  await buy(ana, id);
  await buy(ana, id, CARD.slowApproved);
  const edit = (capacity: string) => a.post(`/organizador/eventos/${id}`, { ...fields, capacity, price: '150,00' });
  assert.equal((await edit('1')).statusCode, 422);
  assert.equal((await purchase(ana, id)).statusCode, 409);
  assert.equal((await edit('3')).statusCode, 302);
  await buy(ana, id);
  assert.deepEqual((await ticketsOf(id)).map((t) => t.price_cents), [10000, 10000, 15000]);
});

test('XF-03: rascunho, evento inexistente e quem não é participante não compram', async () => {
  const draft = await createEvent(a);
  const live = await createPublished(a);
  const ana = await signup();
  assert.equal((await purchase(ana, draft)).statusCode, 404);
  assert.equal((await purchase(ana, 'evt_000000000000000000')).statusCode, 404);
  assert.equal((await purchase(ana, '%00')).statusCode, 404);
  assert.equal((await purchase(new Browser(), live)).statusCode, 302);
  assert.equal((await purchase(a, live)).statusCode, 403);
  assert.deepEqual([...(await statuses(draft)), ...(await statuses(live))], []);
});

test('CA-F03-5: a resposta do gateway só altera ingresso pendente', async () => {
  const id = await createPublished(a, { capacity: '5' });
  const ticket = await buy(await signup(), id);
  for (const status of ['cancelled', 'refunded', 'declined', 'confirmed']) {
    await pool.query('UPDATE tickets SET status = $2 WHERE id = $1', [ticket.id, status]);
    await settleTicket(pool, ticket.id, status === 'confirmed' ? 'declined' : 'confirmed');
    assert.deepEqual(await statuses(id), [status]);
  }
});
