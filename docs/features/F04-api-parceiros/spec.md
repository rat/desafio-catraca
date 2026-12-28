# F04 — API de parceiros: spec

## Decisões

- Plugin Fastify com prefixo `/api/partner`, em `src/features/partner-api/`. Mesma porta do produto.
- **Chave**: `X-Api-Key` comparada em tempo constante com `config.partnerApiKey` (`PARTNER_API_KEY`, com padrão de desenvolvimento). Verificada em `onRequest`, antes de ler o corpo: chave errada com JSON quebrado é 401. Rota desconhecida ou URL malformada sob o prefixo também exige chave e, com ela, dá 404 `not_found`.
- **Erros da compra, em ordem**: corpo (422) → evento (404) → vaga (409). JSON malformado, corpo ausente, tipo de conteúdo não suportado e tipos errados (`cardNumber` numérico) são 422 `invalid_request`, tratados por um error handler do plugin.
- **Sem regra própria**: a compra chama `purchaseTicket` (F03) com `buyerUserId: null`; a listagem usa `ON_SALE` e a contagem de `seats.ts`. Nada de contar vagas aqui.
- Respostas têm só os campos do contrato. `startsAt` em ISO 8601 com `-03:00`.
