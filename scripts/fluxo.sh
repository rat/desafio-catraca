#!/usr/bin/env bash
# Percorre os passos 2 a 16 do Fluxo do avaliador contra o produto no ar (cerca de 1 minuto).
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose exec -T app node scripts/fluxo.ts
