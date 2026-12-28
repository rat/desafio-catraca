import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { newId, pool } from '../../db.ts';
import { html } from '../../http/html.ts';
import { endSession, startSession, type Role } from '../../http/session.ts';
import { errorList, field, isEmail, sendPage } from '../../http/web.ts';
import { hashPassword, verifyPassword } from './passwords.ts';

const home = (role: Role) => (role === 'organizer' ? '/organizador' : '/');

function signupPage(req: FastifyRequest, reply: FastifyReply, errors: string[] = []) {
  return sendPage(req, reply, 'Criar conta', html`${errorList(errors)}
<form method="post" action="/cadastro">
<label>Nome <input name="name" required maxlength="200" autocomplete="name" value="${field(req, 'name')}"></label>
<label>E-mail <input name="email" type="email" required autocomplete="email" value="${field(req, 'email')}"></label>
<label>Senha (mínimo 8 caracteres) <input name="password" type="password" required minlength="8" autocomplete="new-password"></label>
<button>Criar conta</button>
</form>`, errors.length ? 422 : 200);
}

function loginPage(req: FastifyRequest, reply: FastifyReply, errors: string[] = []) {
  return sendPage(req, reply, 'Entrar', html`${errorList(errors)}
<form method="post" action="/entrar">
<label>E-mail <input name="email" type="email" required autocomplete="email" value="${field(req, 'email')}"></label>
<label>Senha <input name="password" type="password" required autocomplete="current-password"></label>
<button>Entrar</button>
</form>
<p>Ainda não tem conta? <a href="/cadastro">Criar conta</a></p>`, errors.length ? 401 : 200);
}

export function accountRoutes(app: FastifyInstance) {
  app.get('/cadastro', (req, reply) => signupPage(req, reply));

  app.post('/cadastro', async (req, reply) => {
    const name = field(req, 'name').trim();
    const email = field(req, 'email').trim().toLowerCase();
    const password = field(req, 'password');
    const errors: string[] = [];
    if (!name || name.length > 200) errors.push('Informe o nome (até 200 caracteres).');
    if (!isEmail(email)) errors.push('Informe um e-mail válido.');
    if (password.length < 8 || password.length > 200) errors.push('A senha precisa ter de 8 a 200 caracteres.');
    if (errors.length) return signupPage(req, reply, errors);

    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, 'participant')
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [newId('usr'), name, email, await hashPassword(password)],
    );
    if (!rows[0]) return signupPage(req, reply, ['Já existe uma conta com este e-mail.']);
    await endSession(req, reply);
    await startSession(reply, rows[0].id);
    return reply.redirect('/');
  });

  app.get('/entrar', (req, reply) => loginPage(req, reply));

  app.post('/entrar', async (req, reply) => {
    const { rows } = await pool.query<{ id: string; password_hash: string; role: Role }>(
      'SELECT id, password_hash, role FROM users WHERE email = $1',
      [field(req, 'email').trim().toLowerCase()],
    );
    const user = rows[0];
    if (!user || !(await verifyPassword(field(req, 'password'), user.password_hash))) {
      return loginPage(req, reply, ['E-mail ou senha incorretos.']);
    }
    await endSession(req, reply);
    await startSession(reply, user.id);
    return reply.redirect(home(user.role));
  });

  app.post('/sair', async (req, reply) => {
    await endSession(req, reply);
    return reply.redirect('/');
  });
}
