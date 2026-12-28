-- A mensagem passa a ser guardada por página: {"/endereço": "mensagem"}.
ALTER TABLE sessions DROP COLUMN flash, ADD COLUMN flashes jsonb NOT NULL DEFAULT '{}';
