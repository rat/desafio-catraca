import type { FastifyReply, FastifyRequest } from 'fastify';
import { html, type Html } from './html.ts';

const STYLE = `
body{font:16px/1.5 system-ui,sans-serif;margin:0 auto;max-width:760px;padding:0 1rem 3rem;color:#222}
header{display:flex;flex-wrap:wrap;gap:1rem;align-items:center;border-bottom:1px solid #ccc;padding:1rem 0}
header form{display:inline;margin:0}
label{display:block;margin:.6rem 0}
input{display:block;font:inherit;padding:.3rem;width:100%;max-width:340px;box-sizing:border-box}
button{font:inherit;padding:.35rem .9rem;margin-top:.4rem}
section,article{border:1px solid #ddd;border-radius:6px;padding:.4rem 1rem 1rem;margin:1rem 0}
dl{display:grid;grid-template-columns:max-content auto;gap:.2rem 1rem}dd{margin:0;font-weight:600}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:.4rem;text-align:left}
.erro{color:#a00}.aviso{background:#eef;padding:.6rem;border-radius:6px}`;

export function sendPage(req: FastifyRequest, reply: FastifyReply, title: string, body: Html, status = 200) {
  const user = req.user;
  const doc = html`<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title} · Catraca</title><style>${STYLE}</style></head>
<body>
<header>
<strong><a href="/">Catraca</a></strong>
${user?.role === 'organizer' && html`<a href="/organizador">Área do organizador</a>`}
${user?.role === 'participant' && html`<a href="/meus-ingressos">Meus ingressos</a>`}
${user
    ? html`<span>${user.name}</span><form method="post" action="/sair"><button>Sair</button></form>`
    : html`<a href="/entrar">Entrar</a><a href="/cadastro">Criar conta</a>`}
</header>
<main>
<h1>${title}</h1>
${body}
</main>
</body>
</html>`;
  return reply.code(status).type('text/html; charset=utf-8').header('cache-control', 'no-store').send(doc.value);
}

export function sendNotFound(req: FastifyRequest, reply: FastifyReply) {
  return sendPage(req, reply, 'Página não encontrada', html`<p>O endereço não existe ou você não tem acesso a ele.</p>`, 404);
}

export function errorList(errors: string[]): Html | false {
  return errors.length > 0 && html`<ul class="erro" role="alert">${errors.map((e) => html`<li>${e}</li>`)}</ul>`;
}

/** Campo de formulário como texto; ausente, repetido ou de outro tipo vira ''. */
export function field(req: FastifyRequest, name: string): string {
  const value = (req.body as Record<string, unknown> | null | undefined)?.[name];
  return typeof value === 'string' ? value.replaceAll('\0', '') : '';
}

export function isEmail(value: string): boolean {
  return value.length <= 254 && value.isWellFormed() && /^[^\s@\0]+@[^\s@.\0]+(\.[^\s@.\0]+)+$/.test(value);
}
