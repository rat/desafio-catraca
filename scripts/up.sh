#!/usr/bin/env bash
# Sobe a Catraca (banco, migrações, seed e aplicação) e espera ficar saudável.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! docker compose up -d --build --wait --wait-timeout 180; then
  docker compose logs --tail 40 app db >&2 || true
  echo "Falha ao subir. Se a porta ${CATRACA_PORT:-3000} estiver ocupada, use CATRACA_PORT=<outra> ./scripts/up.sh" >&2
  exit 1
fi
echo "Catraca no ar: http://localhost:${CATRACA_PORT:-3000}"
