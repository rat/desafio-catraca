import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Browser, createEvent, createPublished, eventFields, login, pool, type EventFields } from './helpers.ts';

const { formatMoney, parseInputDate, parsePrice, toLocalIso } = await import('../src/features/events/format.ts');
const [a, b] = [await login('A'), await login('B')];
const manage = (id: string) => `/organizador/eventos/${id}`;
const countEvents = async () => (await pool.query('SELECT count(*)::int AS n FROM events')).rows[0].n as number;
const row = async (id: string) => (await pool.query('SELECT * FROM events WHERE id = $1', [id])).rows[0];

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 16);
const INVALID: Partial<EventFields>[] = [
  { name: ' ' }, { venue: '' }, { startsAt: yesterday }, { startsAt: '' }, { startsAt: '2099-02-30T10:00' },
  { capacity: '0' }, { capacity: '-1' }, { capacity: '1.5' }, { capacity: '' }, { capacity: '9999999999' },
  { price: '0' }, { price: '0,00' }, { price: '-10' }, { price: '' }, { price: 'dez' },
];

test('preço e data: leitura e escrita', () => {
  for (const [text, cents] of [['100', 10000], ['100,5', 10050], ['100.50', 10050], ['1.234,56', 123456], ['0,29', 29]] as const) {
    assert.equal(parsePrice(text), cents, text);
  }
  assert.equal(formatMoney(123456789), 'R$ 1.234.567,89');
  assert.equal(formatMoney(0), 'R$ 0,00');
  assert.equal(toLocalIso(parseInputDate('2026-12-05T21:00')!), '2026-12-05T21:00:00-03:00');
});

test('CA-F02-1: criação inválida é rejeitada sem gravar', async () => {
  const before = await countEvents();
  for (const bad of INVALID) {
    assert.equal((await a.post('/organizador/eventos', eventFields(bad))).statusCode, 422, JSON.stringify(bad));
  }
  assert.equal(await countEvents(), before);
});

test('CA-F02-1: edição inválida é rejeitada sem gravar', async () => {
  const id = await createEvent(a);
  const before = await row(id);
  for (const bad of INVALID) {
    assert.equal((await a.post(manage(id), eventFields(bad))).statusCode, 422, JSON.stringify(bad));
  }
  assert.deepEqual(await row(id), before);
});

test('CA-F02-2, CA-F02-3: rascunho fica fora da vitrine; publicado e editado aparece', async () => {
  const visitor = new Browser();
  const fields = eventFields();
  const id = await createEvent(a, fields);
  assert.match((await a.get(manage(id))).body, /Rascunho/);
  assert.ok(!(await visitor.get('/')).body.includes(fields.name));
  assert.equal((await visitor.get(`/eventos/${id}`)).statusCode, 404);

  await a.post(`${manage(id)}/publicar`);
  assert.ok((await visitor.get('/')).body.includes(fields.name));
  assert.equal((await visitor.get(`/eventos/${id}`)).statusCode, 200);

  const edited = eventFields({ venue: 'Outro Lugar', capacity: '7', price: '1.234,50' });
  assert.equal((await a.post(manage(id), edited)).statusCode, 302);
  const page = (await visitor.get(`/eventos/${id}`)).body;
  for (const text of [edited.name, 'Outro Lugar', 'R$ 1.234,50', 'Vagas disponíveis: 7']) assert.ok(page.includes(text), text);
});

test('CA-F02-4, XF-01: evento alheio não aparece nem se altera', async () => {
  const fields = eventFields({ venue: 'Local Secreto' });
  const id = await createEvent(a, fields);
  const before = await row(id);
  assert.ok((await a.get('/organizador')).body.includes(fields.name));
  assert.ok(!(await b.get('/organizador')).body.includes(fields.name));

  const participant = await login('participant');
  for (const [who, status] of [[b, 404], [participant, 403], [new Browser(), 302]] as const) {
    for (const res of [
      await who.get(manage(id)),
      await who.post(manage(id), eventFields()),
      await who.post(manage(id), eventFields({ name: '' })),
      await who.post(`${manage(id)}/publicar`),
    ]) {
      assert.equal(res.statusCode, status);
      assert.ok(!res.body.includes(fields.name) && !res.body.includes('Local Secreto'));
    }
  }
  assert.deepEqual(await row(id), before);
});

test('nome do evento é escapado e id malformado dá 404', async () => {
  const id = await createPublished(a, { name: '<script>x</script>' });
  for (const page of [await new Browser().get('/'), await a.get(manage(id))]) {
    assert.ok(!page.body.includes('<script>'));
    assert.ok(page.body.includes('&lt;script&gt;x'));
  }
  for (const path of ['/eventos/%00', '/eventos/nada', manage('%00'), manage("evt_'--")]) {
    assert.equal((await a.get(path)).statusCode, 404, path);
  }
});
