CREATE TABLE tickets (
  id            text PRIMARY KEY,
  event_id      text NOT NULL REFERENCES events (id),
  buyer_user_id text REFERENCES users (id), -- nulo: venda da API de parceiros
  buyer_email   text NOT NULL,
  code          text NOT NULL UNIQUE,
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  price_cents   integer NOT NULL CHECK (price_cents > 0), -- preço vigente na compra
  checked_in_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (checked_in_at IS NULL OR status IN ('confirmed', 'refunded'))
);
CREATE INDEX tickets_event ON tickets (event_id, status);
CREATE INDEX tickets_buyer ON tickets (buyer_user_id);

-- Cobranças em andamento no gateway simulado; sobrevivem a reinício da aplicação.
CREATE TABLE payment_charges (
  ticket_id    text PRIMARY KEY REFERENCES tickets (id),
  outcome      text NOT NULL CHECK (outcome IN ('confirmed', 'declined')),
  respond_at   timestamptz NOT NULL,
  responded_at timestamptz
);
CREATE INDEX payment_charges_due ON payment_charges (respond_at) WHERE responded_at IS NULL;
