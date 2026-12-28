import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  Browser, buy, CARD, createPublished, deliverGatewayResponses, login, pool, signup, ticketsOf, waitFor,
} from './helpers.ts';

const { withTx } = await import('../src/db.ts');
const { checkIn } = await import('../src/features/checkin/checkin.ts');

const INVALID = 'Ingresso inválido para este evento';
const CANCELLED = 'Evento cancelado';
const NOT_CONFIRMED = 'Ingresso não confirmado';
const USED = 'Ingresso já utilizado';
const OK = 'Entrada liberada';

const a = await login('A');
const ana = await signup();
const pageOf = async (who: Browser, id: string) => (await who.get(`/organizador/eventos/${id}`)).body;
const messagesIn = (body: string) => [INVALID, CANCELLED, NOT_CONFIRMED, USED, OK].filter((m) => body.includes(m));
const flashIn = (body: string) => /role="status">([^<]*)</.exec(body)?.[1];
const postCode = (who: Browser, id: string, code: string) => who.post(`/organizador/eventos/${id}/checkin`, { code });
const cancel = (id: string) => pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [id]);
const checkedIn = async (id: string) => (await ticketsOf(id)).filter((t) => t.checked_in_at).length;

/** Faz o check-in e devolve a página seguinte. */
async function submit(who: Browser, id: string, code: string): Promise<string> {
  const res = await postCode(who, id, code);
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.location, `/organizador/eventos/${id}`);
  return pageOf(who, id);
}

async function confirmedTicket(id: string) {
  const ticket = await buy(ana, id);
  await deliverGatewayResponses();
  return ticket;
}

test('CA-F05-1, XF-07: libera uma vez, depois já utilizado; recarregar não repete a mensagem', async () => {
  const id = await createPublished(a);
  const { code } = await confirmedTicket(id);
  assert.deepEqual(messagesIn(await pageOf(a, id)), []);
  assert.deepEqual(messagesIn(await submit(a, id, ` ${code.toLowerCase()} `)), [OK]);
  const [first] = await ticketsOf(id);
  assert.ok(first!.checked_in_at);
  assert.equal(first!.status, 'confirmed');
  assert.deepEqual(messagesIn(await pageOf(a, id)), []);

  assert.deepEqual(messagesIn(await submit(a, id, code)), [USED]);
  assert.deepEqual((await ticketsOf(id))[0], first);
});

test('CA-F05-1, XF-07: código inexistente, vazio ou de outro evento é inválido', async () => {
  const [id, other] = [await createPublished(a), await createPublished(a)];
  const { code } = await confirmedTicket(other);
  for (const wrong of ['ZZZZZZZZ', '', code]) assert.deepEqual(messagesIn(await submit(a, id, wrong)), [INVALID], wrong);
  assert.equal(await checkedIn(other), 0);
  assert.deepEqual(messagesIn(await submit(a, other, code)), [OK]);
});

test('CA-F05-1, XF-08: pendente e recusado não entram; o pendente entra depois de confirmado', async () => {
  const id = await createPublished(a);
  const slow = await buy(ana, id, CARD.slowApproved);
  const declined = await buy(ana, id, CARD.declined);
  assert.deepEqual(messagesIn(await submit(a, id, slow.code)), [NOT_CONFIRMED]);
  await deliverGatewayResponses();
  assert.deepEqual(messagesIn(await submit(a, id, declined.code)), [NOT_CONFIRMED]);
  assert.equal(await checkedIn(id), 0);
  assert.deepEqual(messagesIn(await submit(a, id, slow.code)), [OK]);
});

test('CA-F05-1: em evento cancelado a mensagem ocupa o lugar do campo e a precedência de R10 vale', async () => {
  const id = await createPublished(a, { capacity: '3' });
  const used = await confirmedTicket(id);
  const confirmed = await confirmedTicket(id);
  const pending = await buy(ana, id, CARD.slowApproved);
  await submit(a, id, used.code);
  assert.ok((await pageOf(a, id)).includes('name="code"'));
  await cancel(id);

  const page = await pageOf(a, id);
  assert.deepEqual(messagesIn(page), [CANCELLED]);
  assert.ok(!page.includes('name="code"'));
  // POST de uma página aberta antes do cancelamento.
  for (const { code } of [used, confirmed, pending]) assert.equal(flashIn(await submit(a, id, code)), CANCELLED);
  assert.equal(flashIn(await submit(a, id, 'ZZZZZZZZ')), INVALID);
  assert.equal(await checkedIn(id), 1);
});

test('CA-F05-1: não confirmado vem antes de já utilizado', async () => {
  const id = await createPublished(a);
  const { code } = await confirmedTicket(id);
  await submit(a, id, code);
  await pool.query(`UPDATE tickets SET status = 'refunded' WHERE code = $1`, [code]);
  assert.deepEqual(messagesIn(await submit(a, id, code)), [NOT_CONFIRMED]);
});

test('CA-F05-2: 10 check-ins simultâneos do mesmo código liberam uma única entrada (10 rodadas)', async () => {
  const doors = await Promise.all(Array.from({ length: 10 }, () => login('A')));
  for (let round = 0; round < 10; round++) {
    const id = await createPublished(a);
    const { code } = await confirmedTicket(id);
    await Promise.all(doors.map((d) => postCode(d, id, code)));
    const messages = await Promise.all(doors.map(async (d) => flashIn(await pageOf(d, id))));
    assert.deepEqual(messages.sort(), [OK, ...Array(9).fill(USED)].sort(), `rodada ${round}`);
    assert.equal(await checkedIn(id), 1);
  }
});

test('CA-F05-1: check-in que esperou o cancelamento terminar não libera a entrada', async () => {
  const id = await createPublished(a);
  const { code } = await confirmedTicket(id);
  const result = await withTx(async (tx) => {
    await tx.query('SELECT 1 FROM events WHERE id = $1 FOR UPDATE', [id]);
    const waiting = checkIn(id, code);
    await waitFor(async () => (await pool.query(
      `SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    )).rowCount === 1);
    await tx.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [id]);
    await tx.query(`UPDATE tickets SET status = 'refunded' WHERE event_id = $1`, [id]);
    return { waiting };
  });
  assert.equal(await result.waiting, 'cancelled');
  assert.equal(await checkedIn(id), 0);
});

test('CA-F05-3: só o dono do evento faz check-in', async () => {
  const id = await createPublished(a);
  const { code } = await confirmedTicket(id);
  const attempts: [Browser, number][] = [[await login('B'), 404], [ana, 403], [new Browser(), 302]];
  for (const [who, status] of attempts) {
    const res = await postCode(who, id, code);
    assert.equal(res.statusCode, status);
    if (status === 302) assert.equal(res.headers.location, '/entrar');
    assert.deepEqual(messagesIn(res.body), []);
  }
  assert.equal((await postCode(a, 'evt_000000000000000000', code)).statusCode, 404);
  assert.equal(await checkedIn(id), 0);
});

test('aviso de check-in aparece só na página do evento em que foi feito', async () => {
  const organizer = await login('A');
  const [x, y] = [await createPublished(organizer), await createPublished(organizer)];
  const { code } = await buy(await signup(), x);
  await deliverGatewayResponses();
  await organizer.post(`/organizador/eventos/${x}/checkin`, { code });
  assert.ok(!(await organizer.get(`/organizador/eventos/${y}`)).body.includes('Entrada liberada'));
  assert.ok((await organizer.get(`/organizador/eventos/${x}`)).body.includes('Entrada liberada'));
});
