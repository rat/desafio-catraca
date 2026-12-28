import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Browser, login, pool, seed, signup } from './helpers.ts';

const countUsers = async () => (await pool.query('SELECT count(*)::int AS n FROM users')).rows[0].n as number;

test('CA-F01-1: cadastro, saída e nova entrada', async () => {
  const b = new Browser();
  const form = { name: 'Ana <b>', email: 'Ana@Example.com', password: 'senha-segura' };
  assert.equal((await b.post('/cadastro', form)).statusCode, 302);
  const home = (await b.get('/')).body;
  assert.match(home, /Ana &lt;b&gt;/);
  assert.match(home, /Meus ingressos/);

  await b.post('/sair');
  assert.match((await b.get('/')).body, /Entrar/);
  assert.equal((await b.post('/entrar', { email: 'ana@example.com', password: 'errada-123' })).statusCode, 401);
  assert.equal((await b.post('/entrar', { email: 'ANA@example.com', password: form.password })).statusCode, 302);
  assert.match((await b.get('/')).body, /Sair/);
});

test('CA-F01-1: cadastro inválido ou repetido não cria conta', async () => {
  await signup();
  const before = await countUsers();
  const ok = { name: 'X', email: 'x@example.com', password: 'senha-segura' };
  for (const bad of [
    { ...ok, name: '  ' },
    { ...ok, email: 'sem-arroba' },
    { ...ok, email: 'a@b' },
    { ...ok, password: 'curta' },
    { ...ok, email: 'PARTICIPANTE@catraca.test' },
  ]) {
    assert.equal((await new Browser().post('/cadastro', bad)).statusCode, 422, JSON.stringify(bad));
  }
  assert.equal(await countUsers(), before);
});

test('CA-F01-2: só organizador acessa a área de organizador', async () => {
  const visitor = await new Browser().get('/organizador');
  assert.equal(visitor.statusCode, 302);
  assert.equal(visitor.headers.location, '/entrar');
  assert.equal((await (await login('participant')).get('/organizador')).statusCode, 403);
  assert.equal((await (await login('A')).get('/organizador')).statusCode, 200);

  const sneaky = new Browser();
  await sneaky.post('/cadastro', { name: 'S', email: 's@example.com', password: 'senha-segura', role: 'organizer' });
  assert.equal((await sneaky.get('/organizador')).statusCode, 403);
});

test('CA-F01-3: a seed roda de novo sem duplicar', async () => {
  const before = await countUsers();
  await seed();
  await seed();
  assert.equal(await countUsers(), before);
  await login('A');
  await login('B');
  await login('participant');
});
