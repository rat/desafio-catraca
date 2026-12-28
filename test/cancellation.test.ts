import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  Browser, buy, CARD, createEvent, createPublished, deliverGatewayResponses, eventFields, login, pool, signup, ticketsOf,
} from './helpers.ts';

const { deliverNext } = await import('../src/features/gateway/gateway.ts');
const [a, b] = [await login('A'), await login('B')];
const manage = (id: string) => `/organizador/eventos/${id}`;
const cancel = (who: Browser, id: string) => who.post(`${manage(id)}/cancelar`);
const row = async (id: string) => (await pool.query('SELECT * FROM events WHERE id = $1', [id])).rows[0];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const statuses = async (id: string) => (await ticketsOf(id)).map((t) => t.status);

test('CA-F06-1: o dono cancela evento publicado, uma única vez', async () => {
  const id = await createPublished(a);
  assert.ok((await a.get(manage(id))).body.includes(`action="${manage(id)}/cancelar"`));
  const res = await cancel(a, id);
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.location, manage(id));

  const page = (await a.get(manage(id))).body;
  assert.match(page, /Situação: <strong>Cancelado<\/strong>/);
  assert.ok(!page.includes(`action="${manage(id)}`), 'sem editar, publicar ou cancelar');
  assert.equal(page.split('Evento cancelado').length - 1, 1, 'só no lugar do campo de check-in (R10)');

  const before = await row(id);
  const again = await cancel(a, id);
  assert.equal(again.statusCode, 409);
  assert.match(again.body, /Este evento já foi cancelado/);
  assert.deepEqual(await row(id), before);
});

test('CA-F06-1: rascunho não é cancelado', async () => {
  const id = await createEvent(a);
  assert.ok(!(await a.get(manage(id))).body.includes('Cancelar evento'));
  const before = await row(id);
  const res = await cancel(a, id);
  assert.equal(res.statusCode, 409);
  assert.match(res.body, /Só é possível cancelar um evento publicado/);
  assert.deepEqual(await row(id), before);
});

test('CA-F06-1: só o dono cancela', async () => {
  const fields = eventFields();
  const id = await createPublished(a, fields);
  await buy(await signup(), id);
  for (const [who, status] of [[b, 404], [await login('participant'), 403], [new Browser(), 302]] as const) {
    const res = await cancel(who, id);
    assert.equal(res.statusCode, status);
    assert.ok(!res.body.includes(fields.name));
  }
  assert.equal((await cancel(a, 'evt_000000000000000000')).statusCode, 404);
  assert.equal((await cancel(a, '%00')).statusCode, 404);
  assert.equal((await new Browser().get(`/eventos/${id}`)).statusCode, 200);
  assert.deepEqual(await statuses(id), ['pending']);
});

test('CA-F06-1: cancelamentos simultâneos, só um vale', async () => {
  const id = await createPublished(a);
  const codes = (await Promise.all([cancel(a, id), cancel(a, id), cancel(a, id)])).map((r) => r.statusCode);
  assert.deepEqual(codes.sort(), [302, 409, 409]);
});

test('CA-F06-2, XF-09: cancelado sai da vitrine, não vende, não se edita nem se republica', async () => {
  const visitor = new Browser();
  const fields = eventFields();
  const id = await createPublished(a, fields);
  assert.ok((await visitor.get('/')).body.includes(fields.name));
  await cancel(a, id);
  assert.ok(!(await visitor.get('/')).body.includes(fields.name));
  assert.equal((await visitor.get(`/eventos/${id}`)).statusCode, 404);

  // Envios de páginas abertas antes do cancelamento.
  const before = await row(id);
  assert.equal((await a.post(manage(id), { ...fields, name: 'Outro nome' })).statusCode, 409);
  assert.equal((await a.post(`${manage(id)}/publicar`)).statusCode, 409);
  assert.equal((await (await signup()).post(`/eventos/${id}/comprar`, { cardNumber: CARD.approved })).statusCode, 404);
  assert.deepEqual(await row(id), before);
  assert.deepEqual(await statuses(id), []);
});

test('CA-F06-3, XF-10: confirmado vira estornado, pendente vira cancelado e a resposta tardia não muda nada', async () => {
  const id = await createPublished(a, { capacity: '10' });
  const other = await createPublished(a);
  const ana = await signup();
  const entered = await buy(ana, id);
  await buy(ana, id, CARD.declined);
  await deliverGatewayResponses();
  await pool.query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [entered.id]);
  await buy(ana, id, CARD.slowApproved);
  await buy(ana, id, CARD.slowDeclined);
  await buy(ana, other);
  assert.deepEqual(await statuses(id), ['confirmed', 'declined', 'pending', 'pending']);

  await cancel(a, id);
  const expected = ['refunded', 'declined', 'cancelled', 'cancelled'];
  assert.deepEqual(await statuses(id), expected);
  assert.ok((await ticketsOf(id))[0]!.checked_in_at, 'a marca de check-in fica como histórico');
  assert.deepEqual(await statuses(other), ['pending']);
  const mine = (await ana.get('/meus-ingressos')).body;
  for (const label of ['estornado', 'recusado', 'cancelado']) assert.ok(mine.includes(`<td>${label}</td>`), label);

  await deliverGatewayResponses();
  assert.deepEqual(await statuses(id), expected);
  assert.deepEqual(await statuses(other), ['confirmed']);
});

test('XF-10: compras simultâneas ao cancelamento não deixam ingresso ativo (10 rodadas)', async () => {
  const buyers = await Promise.all(Array.from({ length: 30 }, () => signup()));
  for (let round = 0; round < 10; round++) {
    const id = await createPublished(a, { capacity: '50' });
    const purchase = (who: Browser) => who.post(`/eventos/${id}/comprar`, { cardNumber: CARD.approved });
    // O cancelamento entra em um ponto diferente da fila a cada rodada.
    const position = round * 3;
    const responses = await Promise.all([
      ...buyers.slice(0, position).map(purchase), cancel(a, id), ...buyers.slice(position).map(purchase),
    ]);
    const codes = responses.map((r) => r.statusCode);
    assert.deepEqual(codes.splice(position, 1), [302]);
    assert.ok(codes.every((c) => c === 302 || c === 404), `rodada ${round}: ${codes}`);
    const after = await statuses(id);
    assert.deepEqual(after, codes.filter((c) => c === 302).map(() => 'cancelled'), `rodada ${round}`);
    await deliverGatewayResponses();
    assert.deepEqual(await statuses(id), after, `rodada ${round}`);
  }
});

test('XF-10: respostas do gateway simultâneas ao cancelamento (10 rodadas)', async () => {
  const buyers = await Promise.all(Array.from({ length: 10 }, () => signup()));
  for (let round = 0; round < 10; round++) {
    const id = await createPublished(a, { capacity: '10' });
    await Promise.all(buyers.map((who, i) =>
      who.post(`/eventos/${id}/comprar`, { cardNumber: i % 2 ? CARD.declined : CARD.approved })));
    await pool.query('UPDATE payment_charges SET respond_at = now() WHERE responded_at IS NULL');
    const [cancelled] = await Promise.all([
      cancel(a, id),
      // Espalhadas ao redor do cancelamento: umas chegam antes, outras durante e outras depois.
      ...buyers.map((_, i) => sleep(i + round % 3).then(deliverNext)),
    ]);
    assert.equal(cancelled.statusCode, 302);
    const outcomes = async () => (await pool.query<{ status: string; outcome: string }>(
      'SELECT t.status, c.outcome FROM tickets t JOIN payment_charges c ON c.ticket_id = t.id WHERE t.event_id = $1 ORDER BY t.id', [id],
    )).rows;
    const after = await outcomes();
    assert.equal(after.length, 10);
    for (const { status, outcome } of after) {
      const allowed = ['cancelled', outcome === 'confirmed' ? 'refunded' : 'declined'];
      assert.ok(allowed.includes(status), `rodada ${round}: ${outcome} terminou ${status}`);
    }
    await deliverGatewayResponses();
    assert.deepEqual(await outcomes(), after, `rodada ${round}`);
  }
});
