import assert from 'node:assert/strict';
import { test } from 'node:test';
import { app, createEvent, createPublished, eventFields, login } from './helpers.ts';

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

const UNAUTHORIZED = { status: 401, body: { error: 'unauthorized' } };
const NOT_FOUND = { status: 404, body: { error: 'not_found' } };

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
  for (const path of ['', '/nada', '/%00', '/tickets/%zz', `/tickets/${'a'.repeat(200)}`]) {
    assert.deepEqual(await call('GET', path), NOT_FOUND, path);
  }
  assert.equal((await app.inject('/eventos/%zz')).statusCode, 400);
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
