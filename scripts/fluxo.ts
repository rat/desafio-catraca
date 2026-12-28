// Fluxo do avaliador por HTTP, com o gateway em tempo real. Só usa o que o avaliador enxerga:
// páginas e API. Rode por scripts/fluxo.sh.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { SEED_USERS } from '../src/seed.ts';

const BASE = process.env.WEB ?? 'http://127.0.0.1:3000';
const KEY = process.env.PARTNER_API_KEY || 'catraca-parceiro-dev';
const run = Date.now().toString(36);
const [CARD_OK, CARD_SLOW_OK, CARD_SLOW_NO] = ['4000000000000001', '4000000000000003', '4000000000000004'];

const ok = (step: string, what: string) => console.log(`✔ passo ${step}: ${what}`);

class Browser {
  #cookie = '';

  async #send(path: string, init: RequestInit = {}) {
    const res = await fetch(new URL(path, BASE), { ...init, redirect: 'manual', headers: { ...init.headers, cookie: this.#cookie } });
    const set = res.headers.getSetCookie()[0];
    if (set) this.#cookie = set.split(';')[0]!;
    return { status: res.status, location: res.headers.get('location') ?? '', body: await res.text() };
  }

  get(path: string) {
    return this.#send(path);
  }

  post(path: string, form: Record<string, string> = {}) {
    return this.#send(path, { method: 'POST', body: new URLSearchParams(form) });
  }

  async login(index: 0 | 1 | 2) {
    const { email, password } = SEED_USERS[index];
    assert.equal((await this.post('/entrar', { email, password })).status, 302);
    return this;
  }
}

async function api(path: string, { body, key = KEY }: { body?: unknown; key?: string | null } = {}) {
  const res = await fetch(`${BASE}/api/partner${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(key !== null && { 'x-api-key': key }), ...(body !== undefined && { 'content-type': 'application/json' }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, json: (await res.json()) as any };
}

const purchase = (eventId: string, cardNumber: string) =>
  api(`/events/${eventId}/purchases`, { body: { buyerEmail: 'parceiro@example.com', cardNumber } });
const listed = async (id: string) => (await api('/events')).json.find((e: { id: string }) => e.id === id);
const ticketStatus = async (id: string) => (await api(`/tickets/${id}`)).json.status as string;

async function buyOk(eventId: string, card: string): Promise<{ ticketId: string; code: string }> {
  const res = await purchase(eventId, card);
  assert.equal(res.status, 202);
  assert.equal(res.json.status, 'pending');
  return res.json;
}

async function until(check: () => Promise<boolean>, seconds: number, what: string) {
  const deadline = Date.now() + seconds * 1000;
  while (!(await check())) {
    assert.ok(Date.now() < deadline, `${what} não ocorreu em ${seconds} s`);
    await sleep(200);
  }
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 16);
const form = (name: string, capacity: string, price: string, startsAt = day(30)) => ({ name, startsAt, venue: 'Porão', capacity, price });

async function create(organizer: Browser, fields: Record<string, string>) {
  const res = await organizer.post('/organizador/eventos', fields);
  assert.equal(res.status, 302);
  return { id: res.location.split('/').at(-1)!, url: res.location };
}

async function createPublished(organizer: Browser, name: string, capacity: string, price: string) {
  const event = await create(organizer, form(name, capacity, price));
  assert.equal((await organizer.post(`${event.url}/publicar`)).status, 302);
  return event;
}

/** Números do painel, na ordem: confirmados, pendentes, check-ins, vagas, receita, estornados. */
async function panel(organizer: Browser, url: string): Promise<string> {
  const { body } = await organizer.get(url);
  return ['Confirmados', 'Pendentes', 'Check-ins', 'Vagas disponíveis', 'Receita', 'Estornados']
    .map((label) => new RegExp(`<dt>${label}</dt>\\s*<dd>([^<]*)</dd>`).exec(body)?.[1] ?? `sem ${label}`)
    .join(' | ');
}

const MESSAGES = ['Entrada liberada', 'Ingresso já utilizado', 'Ingresso não confirmado', 'Ingresso inválido para este evento', 'Evento cancelado'];

async function checkin(organizer: Browser, url: string, code: string): Promise<string> {
  const res = await organizer.post(`${url}/checkin`, { code });
  assert.equal(res.status, 302);
  const { body } = await organizer.get(res.location);
  return MESSAGES.filter((m) => body.includes(m)).join(' + ');
}

async function firstEvent() {
  const [a, b, seeded, visitor, buyer] = [new Browser(), new Browser(), new Browser(), new Browser(), new Browser()];
  await Promise.all([a.login(0), b.login(1), seeded.login(2)]);
  const name = `E1 ${run}`;

  const e1 = await create(a, form(name, '2', '100,00'));
  assert.ok(!(await visitor.get('/')).body.includes(name));
  assert.equal(await listed(e1.id), undefined);
  ok('2', 'rascunho fora da vitrine e da API');

  assert.equal((await a.post('/organizador/eventos', form(`Ontem ${run}`, '2', '100,00', day(-1)))).status, 422);
  assert.ok(!(await a.get('/organizador')).body.includes(`Ontem ${run}`));
  ok('3', 'data de ontem rejeitada');

  await a.post(`${e1.url}/publicar`);
  assert.ok((await visitor.get('/')).body.includes(name));
  const shown = await listed(e1.id);
  assert.deepEqual([shown.availableSeats, shown.priceCents], [2, 10000]);
  ok('4', 'publicado na vitrine e na API');

  const signup = await buyer.post('/cadastro', { name: 'Ana', email: `ana-${run}@example.com`, password: 'senha-segura' });
  assert.equal(signup.status, 302);
  assert.equal((await buyer.post(`/eventos/${e1.id}/comprar`, { cardNumber: CARD_OK })).status, 302);
  const mine = (await buyer.get('/meus-ingressos')).body;
  assert.ok(mine.includes(name) && mine.includes('pendente'));
  const c1 = /<code>(\w+)<\/code>/.exec(mine)![1]!;
  await until(async () => (await buyer.get('/meus-ingressos')).body.includes('confirmado'), 5, 'confirmação de C1');
  ok('5', 'compra na vitrine pendente e depois confirmada');

  const t2 = await buyOk(e1.id, CARD_SLOW_NO);
  const t2At = Date.now();
  assert.equal((await listed(e1.id)).availableSeats, 0);
  ok('6', 'pendente da API ocupa a última vaga');

  const refused = await purchase(e1.id, CARD_OK);
  assert.deepEqual([refused.status, refused.json], [409, { error: 'sold_out' }]);
  assert.ok((await buyer.get(`/eventos/${e1.id}`)).body.includes('Ingressos esgotados'));
  assert.ok(Date.now() - t2At < 30_000);
  ok('7', 'esgotado na API e na vitrine');

  await until(async () => (await ticketStatus(t2.ticketId)) === 'declined', 45, 'recusa de T2');
  assert.ok(Date.now() - t2At >= 29_500, 'T2 recusado cedo demais');
  assert.equal((await listed(e1.id)).availableSeats, 1);
  const t3 = await buyOk(e1.id, CARD_OK);
  await until(async () => (await ticketStatus(t3.ticketId)) === 'confirmed', 5, 'confirmação de T3');
  ok('8', 'recusa libera a vaga e T3 confirma');

  assert.equal((await a.post(e1.url, form(name, '1', '100,00'))).status, 422);
  assert.equal((await a.post(e1.url, form(name, '3', '150,00'))).status, 302);
  const t4 = await buyOk(e1.id, CARD_OK);
  await until(async () => (await ticketStatus(t4.ticketId)) === 'confirmed', 5, 'confirmação de T4');
  assert.equal(await panel(a, e1.url), '3 | 0 | 0 | 0 | R$ 350,00 | 0');
  ok('9', 'lotação protegida e receita com o preço de cada compra');

  assert.equal(await checkin(a, e1.url, c1), 'Entrada liberada');
  assert.equal(await checkin(a, e1.url, c1), 'Ingresso já utilizado');
  assert.equal(await checkin(a, e1.url, t2.code), 'Ingresso não confirmado');
  assert.equal(await checkin(a, e1.url, 'ZZZZZZZZ'), 'Ingresso inválido para este evento');
  assert.equal(await panel(a, e1.url), '3 | 0 | 1 | 0 | R$ 350,00 | 0');
  ok('10', 'mensagens do check-in e painel');

  assert.ok(!(await b.get('/organizador')).body.includes(name));
  for (const other of [b, seeded, visitor]) {
    const { status, body } = await other.get(e1.url);
    assert.notEqual(status, 200);
    for (const secret of [name, 'Porão', '350,00', c1]) assert.ok(!body.includes(secret), secret);
  }
  const e2 = await createPublished(b, `E2 ${run}`, '1', '20,00');
  const c3 = (await buyOk(e2.id, CARD_OK)).code;
  assert.equal(await checkin(a, e1.url, c3), 'Ingresso inválido para este evento');
  ok('11', 'isolamento entre organizadores, participante e visitante');
}

async function cancelledEvent() {
  const a = await new Browser().login(0);
  const name = `E3 ${run}`;
  const e3 = await createPublished(a, name, '5', '50,00');
  const t5 = await buyOk(e3.id, CARD_SLOW_OK);
  const t5At = Date.now();
  const t6 = await buyOk(e3.id, CARD_OK);
  await until(async () => (await ticketStatus(t6.ticketId)) === 'confirmed', 5, 'confirmação de T6');
  assert.equal((await a.post(`${e3.url}/cancelar`)).status, 302);
  ok('12', 'E3 cancelado com um confirmado e um pendente');

  assert.ok(!(await new Browser().get('/')).body.includes(name));
  assert.equal(await listed(e3.id), undefined);
  const refused = await purchase(e3.id, CARD_OK);
  assert.deepEqual([refused.status, refused.json], [404, { error: 'event_not_available' }]);
  assert.deepEqual([await ticketStatus(t6.ticketId), await ticketStatus(t5.ticketId)], ['refunded', 'cancelled']);
  assert.ok(!(await a.get(e3.url)).body.includes('name="capacity"'));
  assert.equal((await a.post(e3.url, form(`${name} editado`, '9', '1,00'))).status, 409);
  assert.equal((await a.post(`${e3.url}/publicar`)).status, 409);
  ok('13', 'fora de venda, estornado e cancelado, sem edição');

  await sleep(Math.max(0, t5At + 45_000 - Date.now()));
  assert.equal(await ticketStatus(t5.ticketId), 'cancelled');
  assert.equal(await checkin(a, e3.url, t6.code), 'Evento cancelado');
  assert.equal(await panel(a, e3.url), '0 | 0 | 0 | 0 | R$ 0,00 | 1');
  ok('14', 'resposta tardia sem efeito, check-in barrado e painel');
}

async function burst() {
  const a = await new Browser().login(0);
  for (let round = 1; round <= 5; round++) {
    const event = await createPublished(a, `Rajada ${round} ${run}`, '5', '10,00');
    const results = await Promise.all(Array.from({ length: 30 }, () => purchase(event.id, CARD_OK)));
    assert.equal(results.filter((r) => r.status === 202).length, 5);
    assert.equal(results.filter((r) => r.status === 409 && r.json.error === 'sold_out').length, 25);
    await until(async () => (await panel(a, event.url)) === '5 | 0 | 0 | 0 | R$ 50,00 | 0', 10, 'painel da rajada');
  }
  ok('15', '5 × 202 e 25 × 409 em cinco eventos novos');
}

async function apiErrors() {
  const paths: [string, unknown?][] = [['/events'], ['/events/x/purchases', {}], ['/tickets/x']];
  for (const key of [null, 'errada']) {
    for (const [path, body] of paths) {
      const res = await api(path, { body, key });
      assert.deepEqual([res.status, res.json], [401, { error: 'unauthorized' }], path);
    }
  }
  const invalid = await purchase('x', '123');
  assert.deepEqual([invalid.status, invalid.json], [422, { error: 'invalid_request' }]);
  const missing = await api('/tickets/nao-existe');
  assert.deepEqual([missing.status, missing.json], [404, { error: 'ticket_not_found' }]);
  ok('16', '401, 422 e 404 da API');
}

const results = await Promise.allSettled([firstEvent(), cancelledEvent(), burst(), apiErrors()]);
const failures = results.filter((r) => r.status === 'rejected');
for (const f of failures) console.error('✘', f.reason);
console.log(failures.length ? 'FLUXO REPROVADO' : 'FLUXO APROVADO');
process.exit(failures.length ? 1 : 0);
